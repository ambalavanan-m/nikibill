use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Expense {
    pub id: String,
    pub expense_date: String,
    pub category: String, // 'rent', 'electricity', 'salary', 'transportation', 'packaging', 'maintenance', 'other'
    pub description: String,
    pub amount: f64,
    pub payment_mode: String,
    pub receipt_reference: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateExpenseRequest {
    pub expense_date: String,
    pub category: String,
    pub description: String,
    pub amount: f64,
    pub payment_mode: String,
    pub receipt_reference: Option<String>,
    pub notes: Option<String>,
}
