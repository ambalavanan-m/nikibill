//! billing-reports: Financial statements, GST tax liability, and sales analytics.
#![forbid(unsafe_code)]

use billing_calc::InvoiceTaxBreakdown;
use billing_money::{Currency, Money, MoneyError};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum ReportError {
    #[error("Money calculation error: {0}")]
    Money(#[from] MoneyError),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TaxLiabilityReport {
    pub period: String,
    pub total_taxable: Money,
    pub total_cgst: Money,
    pub total_sgst: Money,
    pub total_igst: Money,
    pub total_tax: Money,
}

pub struct ReportGenerator;

impl ReportGenerator {
    pub fn generate_gst_summary(
        period: impl Into<String>,
        invoices: &[InvoiceTaxBreakdown],
    ) -> Result<TaxLiabilityReport, ReportError> {
        let currency = invoices.first().map(|i| i.currency).unwrap_or(Currency::INR);

        let mut total_taxable = Money::zero(currency);
        let mut total_cgst = Money::zero(currency);
        let mut total_sgst = Money::zero(currency);
        let mut total_igst = Money::zero(currency);

        for inv in invoices {
            total_taxable = total_taxable.checked_add(inv.taxable_value)?;
            total_cgst = total_cgst.checked_add(inv.total_cgst)?;
            total_sgst = total_sgst.checked_add(inv.total_sgst)?;
            total_igst = total_igst.checked_add(inv.total_igst)?;
        }

        let total_tax = total_cgst.checked_add(total_sgst)?.checked_add(total_igst)?;

        Ok(TaxLiabilityReport {
            period: period.into(),
            total_taxable,
            total_cgst,
            total_sgst,
            total_igst,
            total_tax,
        })
    }
}
