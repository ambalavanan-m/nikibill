//! billing-ledger: Double-entry bookkeeping engine with debit/credit balance invariants.
#![forbid(unsafe_code)]

use billing_money::{Currency, Money, MoneyError};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum LedgerError {
    #[error("Ledger unbalanced: debits={debits}, credits={credits}")]
    UnbalancedEntry { debits: String, credits: String },
    #[error("Money calculation error: {0}")]
    Money(#[from] MoneyError),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AccountType {
    Asset,
    Liability,
    Equity,
    Revenue,
    Expense,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct JournalPosting {
    pub account_id: String,
    pub account_type: AccountType,
    pub debit: Money,
    pub credit: Money,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct JournalEntry {
    pub id: String,
    pub transaction_id: String,
    pub date: String,
    pub description: String,
    pub postings: Vec<JournalPosting>,
}

impl JournalEntry {
    pub fn new(
        id: impl Into<String>,
        transaction_id: impl Into<String>,
        date: impl Into<String>,
        description: impl Into<String>,
        postings: Vec<JournalPosting>,
    ) -> Result<Self, LedgerError> {
        let currency = postings.first().map(|p| p.debit.currency()).unwrap_or(Currency::INR);
        let mut total_debit = Money::zero(currency);
        let mut total_credit = Money::zero(currency);

        for p in &postings {
            total_debit = total_debit.checked_add(p.debit)?;
            total_credit = total_credit.checked_add(p.credit)?;
        }

        if total_debit != total_credit {
            return Err(LedgerError::UnbalancedEntry {
                debits: total_debit.format_formatted(),
                credits: total_credit.format_formatted(),
            });
        }

        Ok(Self {
            id: id.into(),
            transaction_id: transaction_id.into(),
            date: date.into(),
            description: description.into(),
            postings,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_balanced_journal_entry() {
        let p1 = JournalPosting {
            account_id: "cash".into(),
            account_type: AccountType::Asset,
            debit: Money::inr(1050, 0).expect("valid"),
            credit: Money::zero(Currency::INR),
        };
        let p2 = JournalPosting {
            account_id: "sales".into(),
            account_type: AccountType::Revenue,
            debit: Money::zero(Currency::INR),
            credit: Money::inr(1000, 0).expect("valid"),
        };
        let p3 = JournalPosting {
            account_id: "gst_payable".into(),
            account_type: AccountType::Liability,
            debit: Money::zero(Currency::INR),
            credit: Money::inr(50, 0).expect("valid"),
        };

        let entry = JournalEntry::new("j1", "tx1", "2026-10-31", "Cash Sale", vec![p1, p2, p3]);
        assert!(entry.is_ok());
    }

    #[test]
    fn test_unbalanced_entry_rejected() {
        let p1 = JournalPosting {
            account_id: "cash".into(),
            account_type: AccountType::Asset,
            debit: Money::inr(1000, 0).expect("valid"),
            credit: Money::zero(Currency::INR),
        };
        let p2 = JournalPosting {
            account_id: "sales".into(),
            account_type: AccountType::Revenue,
            debit: Money::zero(Currency::INR),
            credit: Money::inr(800, 0).expect("valid"),
        };

        let entry = JournalEntry::new("j1", "tx1", "2026-10-31", "Bad Entry", vec![p1, p2]);
        assert!(entry.is_err());
    }
}
