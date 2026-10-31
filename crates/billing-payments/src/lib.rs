//! billing-payments: Payment settlement, split tenders, and balance tracking.
#![forbid(unsafe_code)]

use billing_money::{Money, MoneyError};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum PaymentError {
    #[error("Money calculation error: {0}")]
    Money(#[from] MoneyError),
    #[error("Overpayment error: paid {paid} exceeds remaining balance {balance}")]
    Overpayment { paid: String, balance: String },
    #[error("Zero or negative payment amount")]
    InvalidAmount,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PaymentMethod {
    Cash,
    UPI,
    Card,
    StoreCredit,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PaymentRecord {
    pub id: String,
    pub invoice_id: String,
    pub amount: Money,
    pub method: PaymentMethod,
    pub reference_number: Option<String>,
    pub timestamp: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InvoicePaymentSummary {
    pub total_due: Money,
    pub total_paid: Money,
    pub remaining_balance: Money,
    pub is_settled: bool,
}

pub struct PaymentEngine;

impl PaymentEngine {
    pub fn calculate_summary(total_due: Money, payments: &[PaymentRecord]) -> Result<InvoicePaymentSummary, PaymentError> {
        let currency = total_due.currency();
        let mut total_paid = Money::zero(currency);

        for p in payments {
            total_paid = total_paid.checked_add(p.amount)?;
        }

        let is_settled = total_paid.amount() >= total_due.amount();
        let remaining_balance = if is_settled {
            Money::zero(currency)
        } else {
            total_due.checked_sub(total_paid)?
        };

        Ok(InvoicePaymentSummary {
            total_due,
            total_paid,
            remaining_balance,
            is_settled,
        })
    }

    pub fn record_payment(
        total_due: Money,
        existing_payments: &[PaymentRecord],
        new_payment: PaymentRecord,
    ) -> Result<PaymentRecord, PaymentError> {
        let summary = Self::calculate_summary(total_due, existing_payments)?;
        if new_payment.amount.amount().raw_units() <= 0 {
            return Err(PaymentError::InvalidAmount);
        }

        if new_payment.amount.amount() > summary.remaining_balance.amount() {
            return Err(PaymentError::Overpayment {
                paid: new_payment.amount.format_formatted(),
                balance: summary.remaining_balance.format_formatted(),
            });
        }

        Ok(new_payment)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_payment_settlement() {
        let total_due = Money::inr(1000, 0).expect("valid");
        let p1 = PaymentRecord {
            id: "pay_1".into(),
            invoice_id: "inv_1".into(),
            amount: Money::inr(600, 0).expect("valid"),
            method: PaymentMethod::Cash,
            reference_number: None,
            timestamp: "2026-10-31T20:00:00Z".into(),
        };

        let summary1 = PaymentEngine::calculate_summary(total_due, &[p1.clone()]).expect("summary ok");
        assert_eq!(summary1.remaining_balance.format_formatted(), "₹ 400.00");
        assert!(!summary1.is_settled);

        let p2 = PaymentRecord {
            id: "pay_2".into(),
            invoice_id: "inv_1".into(),
            amount: Money::inr(400, 0).expect("valid"),
            method: PaymentMethod::UPI,
            reference_number: Some("UPI-123456".into()),
            timestamp: "2026-10-31T20:05:00Z".into(),
        };

        let summary2 = PaymentEngine::calculate_summary(total_due, &[p1, p2]).expect("summary ok");
        assert_eq!(summary2.remaining_balance.format_formatted(), "₹ 0.00");
        assert!(summary2.is_settled);
    }
}
