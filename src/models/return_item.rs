use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct SaleReturn {
    pub id: String,
    pub return_number: String,
    pub invoice_id: String,
    pub return_date: String,
    pub customer_id: Option<String>,
    pub subtotal: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub grand_total: f64,
    pub refund_amount: f64,
    pub refund_mode: String,
    pub reason: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct SaleReturnItem {
    pub id: String,
    pub return_id: String,
    pub invoice_item_id: Option<String>,
    pub product_id: String,
    pub variant_id: Option<String>,
    pub item_name: String,
    pub quantity: f64,
    pub unit_price: f64,
    pub gst_rate: f64,
    pub total_amount: f64,
    pub condition: String,
    pub restock_status: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReturnWithDetails {
    pub return_record: SaleReturn,
    pub items: Vec<SaleReturnItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateReturnItemRequest {
    pub invoice_item_id: Option<String>,
    pub product_id: String,
    pub variant_id: Option<String>,
    pub item_name: String,
    pub quantity: f64,
    pub unit_price: f64,
    pub gst_rate: f64,
    pub restock: bool,
    pub condition: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateReturnRequest {
    pub invoice_id: String,
    pub return_date: String,
    pub reason: Option<String>,
    pub refund_amount: f64,
    pub refund_mode: String,
    pub items: Vec<CreateReturnItemRequest>,
}
