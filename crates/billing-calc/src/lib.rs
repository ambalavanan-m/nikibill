//! billing-calc: Tax calculation engine for GST, subtotals, and rounding.
#![forbid(unsafe_code)]

use billing_model::InvoiceLineItem;
use billing_money::{Currency, Decimal, Money, MoneyError, RoundingStrategy};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum CalcError {
    #[error("Money calculation error: {0}")]
    Money(#[from] MoneyError),
    #[error("Invalid line item data: {0}")]
    InvalidItem(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LineTaxBreakdown {
    pub gross_amount: Money,
    pub discount_amount: Money,
    pub taxable_amount: Money,
    pub cgst_amount: Money,
    pub sgst_amount: Money,
    pub igst_amount: Money,
    pub total_amount: Money,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InvoiceTaxBreakdown {
    pub currency: Currency,
    pub total_gross: Money,
    pub total_item_discount: Money,
    pub total_bill_discount: Money,
    pub taxable_value: Money,
    pub total_cgst: Money,
    pub total_sgst: Money,
    pub total_igst: Money,
    pub round_off: Money,
    pub net_payable: Money,
    pub line_breakdowns: Vec<LineTaxBreakdown>,
}

pub struct TaxEngine;

impl TaxEngine {
    pub fn calculate_invoice(
        items: &[InvoiceLineItem],
        bill_discount: Money,
        is_interstate: bool,
    ) -> Result<InvoiceTaxBreakdown, CalcError> {
        let currency = items.first().map(|i| i.unit_rate.currency()).unwrap_or(Currency::INR);

        let mut total_gross = Money::zero(currency);
        let mut total_item_discount = Money::zero(currency);
        let mut total_taxable = Money::zero(currency);
        let mut total_cgst = Money::zero(currency);
        let mut total_sgst = Money::zero(currency);
        let mut total_igst = Money::zero(currency);
        let mut line_breakdowns = Vec::with_capacity(items.len());

        for item in items {
            let gross = item.unit_rate.checked_mul_qty(item.quantity)?;
            let discount = item.discount_amount;
            let taxable = gross.checked_sub(discount)?;

            let gst_rate_dec = Decimal::from_major_minor(item.gst_rate_percent as i64, 0)?
                .checked_div(Decimal::parse("100.0000")?)?;

            let gst_amount_dec = taxable.amount().checked_mul(gst_rate_dec)?;
            let total_gst = Money::new(gst_amount_dec, currency);

            let (cgst, sgst, igst) = if is_interstate {
                (Money::zero(currency), Money::zero(currency), total_gst)
            } else {
                let half_rate_dec = Decimal::parse("2.0000")?;
                let half_gst_dec = gst_amount_dec.checked_div(half_rate_dec)?;
                let half_gst = Money::new(half_gst_dec, currency);
                (half_gst, half_gst, Money::zero(currency))
            };

            let line_total = taxable.checked_add(cgst)?.checked_add(sgst)?.checked_add(igst)?;

            total_gross = total_gross.checked_add(gross)?;
            total_item_discount = total_item_discount.checked_add(discount)?;
            total_taxable = total_taxable.checked_add(taxable)?;
            total_cgst = total_cgst.checked_add(cgst)?;
            total_sgst = total_sgst.checked_add(sgst)?;
            total_igst = total_igst.checked_add(igst)?;

            line_breakdowns.push(LineTaxBreakdown {
                gross_amount: gross,
                discount_amount: discount,
                taxable_amount: taxable,
                cgst_amount: cgst,
                sgst_amount: sgst,
                igst_amount: igst,
                total_amount: line_total,
            });
        }

        let raw_total = total_taxable
            .checked_sub(bill_discount)?
            .checked_add(total_cgst)?
            .checked_add(total_sgst)?
            .checked_add(total_igst)?;

        let rounded_dec = raw_total.amount().round_to_scale(0, RoundingStrategy::HalfUp)?;
        let net_payable = Money::new(rounded_dec, currency);
        let round_off = net_payable.checked_sub(raw_total)?;

        Ok(InvoiceTaxBreakdown {
            currency,
            total_gross,
            total_item_discount,
            total_bill_discount: bill_discount,
            taxable_value: total_taxable,
            total_cgst,
            total_sgst,
            total_igst,
            round_off,
            net_payable,
            line_breakdowns,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_calc_intra_state_5_percent() {
        let item = InvoiceLineItem {
            item_id: "i1".into(),
            sku: "SHIRT".into(),
            name: "Cotton Shirt".into(),
            hsn: "6205".into(),
            quantity: Decimal::parse("1.0000").expect("valid"),
            unit_rate: Money::inr(1000, 0).expect("valid"),
            discount_amount: Money::zero(Currency::INR),
            gst_rate_percent: 5,
        };

        let breakdown = TaxEngine::calculate_invoice(&[item], Money::zero(Currency::INR), false)
            .expect("calc ok");

        assert_eq!(breakdown.taxable_value.format_formatted(), "₹ 1000.00");
        assert_eq!(breakdown.total_cgst.format_formatted(), "₹ 25.00");
        assert_eq!(breakdown.total_sgst.format_formatted(), "₹ 25.00");
        assert_eq!(breakdown.net_payable.format_formatted(), "₹ 1050.00");
    }
}
