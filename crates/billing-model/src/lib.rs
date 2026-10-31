//! billing-model: Strongly-typed domain models with validation invariants.
#![forbid(unsafe_code)]

use billing_money::{Decimal, Money};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Error, Debug, Clone, PartialEq, Eq)]
pub enum ModelError {
    #[error("Validation failed: {0}")]
    Validation(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum InvoiceStatus {
    Draft,
    Finalized,
    PartiallyPaid,
    Paid,
    Void,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Customer {
    pub id: String,
    pub name: String,
    pub phone: Option<String>,
    pub gstin: Option<String>,
    pub address: Option<String>,
    pub state_code: String, // e.g. "33" for Tamil Nadu
}

impl Customer {
    pub fn new(id: impl Into<String>, name: impl Into<String>, state_code: impl Into<String>) -> Result<Self, ModelError> {
        let name_str = name.into();
        if name_str.trim().is_empty() {
            return Err(ModelError::Validation("Customer name cannot be empty".into()));
        }
        let state = state_code.into();
        if state.trim().is_empty() {
            return Err(ModelError::Validation("Customer state code cannot be empty".into()));
        }
        Ok(Self {
            id: id.into(),
            name: name_str,
            phone: None,
            gstin: None,
            address: None,
            state_code: state,
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ItemCatalog {
    pub id: String,
    pub sku: String,
    pub name: String,
    pub hsn: String,
    pub unit: String,
    pub selling_price: Money,
    pub gst_rate_percent: u32, // 0, 5, 12, 18, 28
}

impl ItemCatalog {
    pub fn new(
        id: impl Into<String>,
        sku: impl Into<String>,
        name: impl Into<String>,
        hsn: impl Into<String>,
        unit: impl Into<String>,
        selling_price: Money,
        gst_rate_percent: u32,
    ) -> Result<Self, ModelError> {
        let sku_str = sku.into();
        if sku_str.trim().is_empty() {
            return Err(ModelError::Validation("SKU cannot be empty".into()));
        }
        let name_str = name.into();
        if name_str.trim().is_empty() {
            return Err(ModelError::Validation("Item name cannot be empty".into()));
        }
        if ![0, 5, 12, 18, 28].contains(&gst_rate_percent) {
            return Err(ModelError::Validation(format!("Unsupported GST rate: {}%", gst_rate_percent)));
        }
        Ok(Self {
            id: id.into(),
            sku: sku_str,
            name: name_str,
            hsn: hsn.into(),
            unit: unit.into(),
            selling_price,
            gst_rate_percent,
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InvoiceLineItem {
    pub item_id: String,
    pub sku: String,
    pub name: String,
    pub hsn: String,
    pub quantity: Decimal,
    pub unit_rate: Money,
    pub discount_amount: Money,
    pub gst_rate_percent: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Invoice {
    pub id: String,
    pub invoice_number: String,
    pub customer_id: Option<String>,
    pub status: InvoiceStatus,
    pub date: String,
    pub items: Vec<InvoiceLineItem>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_customer() {
        let c = Customer::new("cust_1", "Sri Textiles", "33");
        assert!(c.is_ok());

        let invalid = Customer::new("cust_2", "  ", "33");
        assert!(invalid.is_err());
    }

    #[test]
    fn test_valid_item() {
        let price = Money::inr(799, 0).expect("valid");
        let item = ItemCatalog::new("item_1", "SHIRT-01", "Formal Shirt", "6205", "PCS", price, 5);
        assert!(item.is_ok());

        let bad_gst = ItemCatalog::new("item_2", "SHIRT-02", "Formal Shirt", "6205", "PCS", price, 9);
        assert!(bad_gst.is_err());
    }
}
