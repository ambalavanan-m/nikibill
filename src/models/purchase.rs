use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Purchase {
    pub id: String,
    pub purchase_number: String,
    pub invoice_number: Option<String>,
    pub purchase_date: String,
    pub supplier_id: String,
    pub supplier_name: String,
    pub supplier_gstin: Option<String>,
    pub subtotal: f64,
    pub discount_amount: f64,
    pub taxable_amount: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub grand_total: f64,
    pub paid_amount: f64,
    pub balance_amount: f64,
    pub payment_status: String,
    pub notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct PurchaseItem {
    pub id: String,
    pub purchase_id: String,
    pub product_id: String,
    pub variant_id: Option<String>,
    pub item_name: String,
    pub hsn_code: String,
    pub quantity: f64,
    pub unit: String,
    pub unit_price: f64,
    pub taxable_amount: f64,
    pub gst_rate: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub total_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PurchaseWithDetails {
    pub purchase: Purchase,
    pub items: Vec<PurchaseItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePurchaseItemRequest {
    pub product_id: String,
    pub variant_id: Option<String>,
    pub item_name: String,
    pub hsn_code: String,
    pub quantity: f64,
    pub unit: String,
    pub unit_price: f64,
    pub gst_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePurchaseRequest {
    pub invoice_number: Option<String>,
    pub purchase_date: String,
    pub supplier_id: String,
    pub items: Vec<CreatePurchaseItemRequest>,
    pub discount_amount: f64,
    pub paid_amount: f64,
    pub payment_mode: String,
    pub notes: Option<String>,
}
