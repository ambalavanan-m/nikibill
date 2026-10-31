use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Customer {
    pub id: String,
    pub name: String,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub state: String,
    pub state_code: String,
    pub gstin: Option<String>,
    pub opening_balance: f64,
    pub current_balance: f64,
    pub is_active: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateCustomerRequest {
    pub name: String,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub state: String,
    pub state_code: String,
    pub gstin: Option<String>,
    pub opening_balance: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct CustomerPayment {
    pub id: String,
    pub customer_id: String,
    pub payment_date: String,
    pub amount: f64,
    pub payment_mode: String,
    pub reference_no: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomerLedgerEntry {
    pub date: String,
    pub entry_type: String, // 'INVOICE', 'PAYMENT', 'RETURN'
    pub reference_no: String,
    pub debit: f64,
    pub credit: f64,
    pub balance: f64,
    pub notes: Option<String>,
}
