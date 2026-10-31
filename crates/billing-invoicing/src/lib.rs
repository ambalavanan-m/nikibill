//! billing-invoicing: Strict invoice state machine (Draft -> Finalized -> Paid / Void).
#![forbid(unsafe_code)]

use billing_calc::{CalcError, InvoiceTaxBreakdown, TaxEngine};
use billing_model::{Invoice, InvoiceStatus};
use billing_money::Money;
use billing_numbering::{InvoiceNumberSequencer, NumberingError};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum InvoicingError {
    #[error("Calculation error: {0}")]
    Calc(#[from] CalcError),
    #[error("Numbering error: {0}")]
    Numbering(#[from] NumberingError),
    #[error("Invalid state transition from {from:?} to {to:?}")]
    InvalidTransition { from: InvoiceStatus, to: InvoiceStatus },
    #[error("Cannot finalize invoice without items")]
    EmptyInvoice,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProcessedInvoice {
    pub invoice: Invoice,
    pub breakdown: InvoiceTaxBreakdown,
}

pub struct InvoiceStateMachine;

impl InvoiceStateMachine {
    pub fn create_draft(
        id: impl Into<String>,
        date: impl Into<String>,
        customer_id: Option<String>,
    ) -> Invoice {
        Invoice {
            id: id.into(),
            invoice_number: "DRAFT".into(),
            customer_id,
            status: InvoiceStatus::Draft,
            date: date.into(),
            items: Vec::new(),
        }
    }

    pub fn finalize(
        invoice: &mut Invoice,
        sequencer: &InvoiceNumberSequencer,
        bill_discount: Money,
        is_interstate: bool,
    ) -> Result<ProcessedInvoice, InvoicingError> {
        if invoice.status != InvoiceStatus::Draft {
            return Err(InvoicingError::InvalidTransition {
                from: invoice.status,
                to: InvoiceStatus::Finalized,
            });
        }
        if invoice.items.is_empty() {
            return Err(InvoicingError::EmptyInvoice);
        }

        let breakdown = TaxEngine::calculate_invoice(&invoice.items, bill_discount, is_interstate)?;
        invoice.invoice_number = sequencer.next_number()?;
        invoice.status = InvoiceStatus::Finalized;

        Ok(ProcessedInvoice {
            invoice: invoice.clone(),
            breakdown,
        })
    }

    pub fn void(invoice: &mut Invoice) -> Result<(), InvoicingError> {
        if invoice.status != InvoiceStatus::Finalized {
            return Err(InvoicingError::InvalidTransition {
                from: invoice.status,
                to: InvoiceStatus::Void,
            });
        }
        invoice.status = InvoiceStatus::Void;
        Ok(())
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use billing_model::InvoiceLineItem;
    use billing_money::{Currency, Decimal};

    #[test]
    pub fn test_invoice_lifecycle() {
        let sequencer = InvoiceNumberSequencer::new("INV", 2026, 0);
        let mut invoice = InvoiceStateMachine::create_draft("inv_1", "2026-10-31", None);
        assert_eq!(invoice.status, InvoiceStatus::Draft);

        invoice.items.push(InvoiceLineItem {
            item_id: "i1".into(),
            sku: "SHIRT".into(),
            name: "Men Shirt".into(),
            hsn: "6205".into(),
            quantity: Decimal::parse("2.0000").expect("valid"),
            unit_rate: Money::inr(500, 0).expect("valid"),
            discount_amount: Money::zero(Currency::INR),
            gst_rate_percent: 5,
        });

        let processed = InvoiceStateMachine::finalize(&mut invoice, &sequencer, Money::zero(Currency::INR), false)
            .expect("finalize ok");

        assert_eq!(processed.invoice.invoice_number, "INV-2026-0001");
        assert_eq!(processed.invoice.status, InvoiceStatus::Finalized);
        assert_eq!(processed.breakdown.net_payable.format_formatted(), "₹ 1050.00");

        let void_res = InvoiceStateMachine::void(&mut invoice);
        assert!(void_res.is_ok());
        assert_eq!(invoice.status, InvoiceStatus::Void);
    }
}
