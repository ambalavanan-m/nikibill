use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Invoice {
    pub id: String,
    pub invoice_number: String,
    pub invoice_date: String,
    pub customer_id: Option<String>,
    pub customer_name: String,
    pub customer_phone: Option<String>,
    pub customer_gstin: Option<String>,
    pub customer_state: String,
    pub customer_state_code: String,
    pub place_of_supply: String,
    pub subtotal: f64,
    pub discount_amount: f64,
    pub taxable_amount: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub round_off: f64,
    pub grand_total: f64,
    pub paid_amount: f64,
    pub balance_amount: f64,
    pub payment_status: String,
    pub payment_mode: String,
    pub notes: Option<String>,
    pub is_returned: i64,
    pub created_by: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct InvoiceItem {
    pub id: String,
    pub invoice_id: String,
    pub product_id: String,
    pub variant_id: Option<String>,
    pub item_name: String,
    pub product_code: String,
    pub sku: Option<String>,
    pub hsn_code: String,
    pub quantity: f64,
    pub unit: String,
    pub unit_price: f64,
    pub discount_amount: f64,
    pub taxable_amount: f64,
    pub gst_rate: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub total_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct InvoicePayment {
    pub id: String,
    pub invoice_id: String,
    pub payment_mode: String,
    pub amount: f64,
    pub reference_no: Option<String>,
    pub payment_date: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvoiceWithDetails {
    pub invoice: Invoice,
    pub items: Vec<InvoiceItem>,
    pub payments: Vec<InvoicePayment>,
    pub amount_in_words: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateInvoiceItemRequest {
    pub product_id: String,
    pub variant_id: Option<String>,
    pub item_name: String,
    pub product_code: String,
    pub sku: Option<String>,
    pub hsn_code: String,
    pub quantity: f64,
    pub unit: String,
    pub unit_price: f64,
    pub discount_amount: f64,
    pub gst_rate: f64,
    pub is_tax_inclusive: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateInvoicePaymentRequest {
    pub payment_mode: String,
    pub amount: f64,
    pub reference_no: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateInvoiceRequest {
    pub customer_id: Option<String>,
    pub customer_name: String,
    pub customer_phone: Option<String>,
    pub customer_gstin: Option<String>,
    pub customer_state: Option<String>,
    pub customer_state_code: Option<String>,
    pub place_of_supply: Option<String>,
    pub items: Vec<CreateInvoiceItemRequest>,
    pub bill_discount: f64,
    pub apply_round_off: bool,
    pub payments: Vec<CreateInvoicePaymentRequest>,
    pub notes: Option<String>,
}
