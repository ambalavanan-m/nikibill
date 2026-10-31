//! billing-money: Fixed-point 128-bit currency math, ISO 4217, and rounding rules.
#![forbid(unsafe_code)]

use serde::{Deserialize, Serialize};
use std::fmt;
use thiserror::Error;

pub const DECIMAL_SCALE: u32 = 4;
pub const SCALE_FACTOR: i128 = 10_000;

#[derive(Error, Debug, Clone, PartialEq, Eq)]
pub enum MoneyError {
    #[error("Currency mismatch: cannot operate on {0:?} and {1:?}")]
    CurrencyMismatch(Currency, Currency),
    #[error("Numeric overflow during arithmetic operation")]
    Overflow,
    #[error("Division by zero")]
    DivisionByZero,
    #[error("Invalid decimal representation: {0}")]
    InvalidDecimal(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RoundingStrategy {
    HalfUp,
    Bankers, // Half-Even
    Floor,
    Ceiling,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Currency {
    INR,
    USD,
    EUR,
    GBP,
}

impl Currency {
    pub const fn code(&self) -> &'static str {
        match self {
            Self::INR => "INR",
            Self::USD => "USD",
            Self::EUR => "EUR",
            Self::GBP => "GBP",
        }
    }

    pub const fn symbol(&self) -> &'static str {
        match self {
            Self::INR => "₹",
            Self::USD => "$",
            Self::EUR => "€",
            Self::GBP => "£",
        }
    }

    pub const fn decimals(&self) -> u32 {
        2
    }
}

/// 128-bit fixed-point decimal with 4 fractional decimal places.
/// Value of 1.0000 is represented internally as 10_000.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Default, Serialize, Deserialize)]
pub struct Decimal {
    units: i128,
}

impl Decimal {
    pub const ZERO: Self = Self { units: 0 };
    pub const ONE: Self = Self { units: SCALE_FACTOR };

    pub const fn from_raw_units(units: i128) -> Self {
        Self { units }
    }

    pub const fn raw_units(&self) -> i128 {
        self.units
    }

    pub fn from_major(major: i64) -> Result<Self, MoneyError> {
        let units = (major as i128)
            .checked_mul(SCALE_FACTOR)
            .ok_or(MoneyError::Overflow)?;
        Ok(Self { units })
    }

    pub fn from_major_minor(major: i64, minor_cents: i64) -> Result<Self, MoneyError> {
        let m = (major as i128)
            .checked_mul(SCALE_FACTOR)
            .ok_or(MoneyError::Overflow)?;
        let c = (minor_cents as i128)
            .checked_mul(100)
            .ok_or(MoneyError::Overflow)?;
        let units = m.checked_add(c).ok_or(MoneyError::Overflow)?;
        Ok(Self { units })
    }

    pub fn parse(s: &str) -> Result<Self, MoneyError> {
        let s = s.trim();
        if s.is_empty() {
            return Err(MoneyError::InvalidDecimal("empty string".into()));
        }

        let is_negative = s.starts_with('-');
        let body = if is_negative || s.starts_with('+') {
            s.get(1..).unwrap_or("")
        } else {
            s
        };

        let parts: Vec<&str> = body.split('.').collect();
        let major_str = parts.first().copied().unwrap_or("0");
        let minor_str = parts.get(1).copied().unwrap_or("");

        if parts.len() > 2 {
            return Err(MoneyError::InvalidDecimal(format!("multiple decimal points: {}", s)));
        }

        let major: i128 = major_str.parse().map_err(|_| MoneyError::InvalidDecimal(s.into()))?;
        let scaled_major = major.checked_mul(SCALE_FACTOR).ok_or(MoneyError::Overflow)?;

        let mut fractional: i128 = 0;
        let mut multiplier = 1000;
        for ch in minor_str.chars().take(4) {
            let digit = ch.to_digit(10).ok_or_else(|| MoneyError::InvalidDecimal(s.into()))? as i128;
            fractional = fractional.checked_add(digit * multiplier).ok_or(MoneyError::Overflow)?;
            multiplier /= 10;
        }

        let mut units = scaled_major.checked_add(fractional).ok_or(MoneyError::Overflow)?;
        if is_negative {
            units = -units;
        }

        Ok(Self { units })
    }

    pub fn checked_add(&self, other: Self) -> Result<Self, MoneyError> {
        let units = self.units.checked_add(other.units).ok_or(MoneyError::Overflow)?;
        Ok(Self { units })
    }

    pub fn checked_sub(&self, other: Self) -> Result<Self, MoneyError> {
        let units = self.units.checked_sub(other.units).ok_or(MoneyError::Overflow)?;
        Ok(Self { units })
    }

    pub fn checked_mul(&self, other: Self) -> Result<Self, MoneyError> {
        let product = self.units.checked_mul(other.units).ok_or(MoneyError::Overflow)?;
        // Scale down with Banker's rounding
        let units = round_div(product, SCALE_FACTOR, RoundingStrategy::Bankers)?;
        Ok(Self { units })
    }

    pub fn checked_div(&self, other: Self) -> Result<Self, MoneyError> {
        if other.units == 0 {
            return Err(MoneyError::DivisionByZero);
        }
        let numerator = self.units.checked_mul(SCALE_FACTOR).ok_or(MoneyError::Overflow)?;
        let units = round_div(numerator, other.units, RoundingStrategy::Bankers)?;
        Ok(Self { units })
    }

    pub fn round_to_scale(&self, scale: u32, strategy: RoundingStrategy) -> Result<Self, MoneyError> {
        if scale >= DECIMAL_SCALE {
            return Ok(*self);
        }
        let diff = DECIMAL_SCALE - scale;
        let mut divisor = 1i128;
        for _ in 0..diff {
            divisor = divisor.checked_mul(10).ok_or(MoneyError::Overflow)?;
        }

        let rounded = round_div(self.units, divisor, strategy)?;
        let units = rounded.checked_mul(divisor).ok_or(MoneyError::Overflow)?;
        Ok(Self { units })
    }

    pub fn to_display_string(&self, decimals: u32) -> String {
        let sign = if self.units < 0 { "-" } else { "" };
        let abs_units = self.units.abs();
        let major = abs_units / SCALE_FACTOR;
        let remainder = abs_units % SCALE_FACTOR;

        if decimals == 0 {
            format!("{}{}", sign, major)
        } else {
            let frac_str = format!("{:04}", remainder);
            let truncated_frac = frac_str.get(..decimals as usize).unwrap_or("00");
            format!("{}{}.{}", sign, major, truncated_frac)
        }
    }
}

fn round_div(n: i128, d: i128, strategy: RoundingStrategy) -> Result<i128, MoneyError> {
    if d == 0 {
        return Err(MoneyError::DivisionByZero);
    }
    let quotient = n / d;
    let remainder = n % d;

    if remainder == 0 {
        return Ok(quotient);
    }

    let is_pos = (n >= 0) == (d >= 0);
    let rem_doubled = remainder.abs().checked_mul(2).ok_or(MoneyError::Overflow)?;
    let d_abs = d.abs();

    match strategy {
        RoundingStrategy::HalfUp => {
            if rem_doubled >= d_abs {
                if is_pos {
                    quotient.checked_add(1).ok_or(MoneyError::Overflow)
                } else {
                    quotient.checked_sub(1).ok_or(MoneyError::Overflow)
                }
            } else {
                Ok(quotient)
            }
        }
        RoundingStrategy::Bankers => {
            if rem_doubled > d_abs {
                if is_pos {
                    quotient.checked_add(1).ok_or(MoneyError::Overflow)
                } else {
                    quotient.checked_sub(1).ok_or(MoneyError::Overflow)
                }
            } else if rem_doubled == d_abs {
                // Halfway: round to nearest even quotient
                if quotient % 2 != 0 {
                    if is_pos {
                        quotient.checked_add(1).ok_or(MoneyError::Overflow)
                    } else {
                        quotient.checked_sub(1).ok_or(MoneyError::Overflow)
                    }
                } else {
                    Ok(quotient)
                }
            } else {
                Ok(quotient)
            }
        }
        RoundingStrategy::Floor => {
            if !is_pos {
                quotient.checked_sub(1).ok_or(MoneyError::Overflow)
            } else {
                Ok(quotient)
            }
        }
        RoundingStrategy::Ceiling => {
            if is_pos {
                quotient.checked_add(1).ok_or(MoneyError::Overflow)
            } else {
                Ok(quotient)
            }
        }
    }
}

impl fmt::Display for Decimal {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.to_display_string(2))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Money {
    amount: Decimal,
    currency: Currency,
}

impl Money {
    pub const fn new(amount: Decimal, currency: Currency) -> Self {
        Self { amount, currency }
    }

    pub fn zero(currency: Currency) -> Self {
        Self {
            amount: Decimal::ZERO,
            currency,
        }
    }

    pub fn inr(major: i64, paise: i64) -> Result<Self, MoneyError> {
        let amount = Decimal::from_major_minor(major, paise)?;
        Ok(Self {
            amount,
            currency: Currency::INR,
        })
    }

    pub fn amount(&self) -> Decimal {
        self.amount
    }

    pub fn currency(&self) -> Currency {
        self.currency
    }

    pub fn checked_add(&self, other: Self) -> Result<Self, MoneyError> {
        if self.currency != other.currency {
            return Err(MoneyError::CurrencyMismatch(self.currency, other.currency));
        }
        let amount = self.amount.checked_add(other.amount)?;
        Ok(Self {
            amount,
            currency: self.currency,
        })
    }

    pub fn checked_sub(&self, other: Self) -> Result<Self, MoneyError> {
        if self.currency != other.currency {
            return Err(MoneyError::CurrencyMismatch(self.currency, other.currency));
        }
        let amount = self.amount.checked_sub(other.amount)?;
        Ok(Self {
            amount,
            currency: self.currency,
        })
    }

    pub fn checked_mul_qty(&self, qty: Decimal) -> Result<Self, MoneyError> {
        let amount = self.amount.checked_mul(qty)?;
        Ok(Self {
            amount,
            currency: self.currency,
        })
    }

    pub fn format_formatted(&self) -> String {
        format!("{} {}", self.currency.symbol(), self.amount.to_display_string(self.currency.decimals()))
    }
}

impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.format_formatted())
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    pub fn test_fixed_point_arithmetic() {
        let a = Decimal::parse("100.5000").expect("valid parse");
        let b = Decimal::parse("50.2500").expect("valid parse");
        let sum = a.checked_add(b).expect("addition ok");
        assert_eq!(sum.to_display_string(2), "150.75");

        let product = a.checked_mul(Decimal::parse("2.0000").expect("valid")).expect("mul ok");
        assert_eq!(product.to_display_string(2), "201.00");
    }

    #[test]
    pub fn test_bankers_rounding() {
        // 2.5 rounds to 2 (even)
        let two_half = Decimal::parse("2.5000").expect("valid");
        let rounded = two_half.round_to_scale(0, RoundingStrategy::Bankers).expect("round ok");
        assert_eq!(rounded.to_display_string(0), "2");

        // 3.5 rounds to 4 (even)
        let three_half = Decimal::parse("3.5000").expect("valid");
        let rounded3 = three_half.round_to_scale(0, RoundingStrategy::Bankers).expect("round ok");
        assert_eq!(rounded3.to_display_string(0), "4");
    }

    #[test]
    pub fn test_inr_money_math() {
        let m1 = Money::inr(1500, 50).expect("valid");
        let m2 = Money::inr(250, 25).expect("valid");
        let total = m1.checked_add(m2).expect("add ok");
        assert_eq!(total.format_formatted(), "₹ 1750.75");
    }
}
