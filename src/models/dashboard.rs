use serde::{Deserialize, Serialize};
use crate::models::invoice::Invoice;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardSummary {
    pub today_sales: f64,
    pub today_invoices_count: i64,
    pub monthly_revenue: f64,
    pub total_products: i64,
    pub total_stock_value: f64,
    pub low_stock_count: i64,
    pub out_of_stock_count: i64,
    pub total_customers: i64,
    pub outstanding_customer_balance: f64,
    pub total_monthly_expenses: f64,
    pub estimated_gross_profit: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailySalesPoint {
    pub date: String,
    pub amount: f64,
    pub invoice_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonthlySalesPoint {
    pub month: String,
    pub amount: f64,
    pub invoice_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopSellingProduct {
    pub product_id: String,
    pub product_name: String,
    pub total_quantity: f64,
    pub total_revenue: f64,
    pub unit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LowStockItem {
    pub product_id: String,
    pub product_name: String,
    pub product_code: String,
    pub current_stock: f64,
    pub min_stock: f64,
    pub unit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentMethodStat {
    pub method: String,
    pub total_amount: f64,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardData {
    pub summary: DashboardSummary,
    pub daily_sales: Vec<DailySalesPoint>,
    pub monthly_sales: Vec<MonthlySalesPoint>,
    pub top_products: Vec<TopSellingProduct>,
    pub recent_invoices: Vec<Invoice>,
    pub low_stock_alerts: Vec<LowStockItem>,
    pub payment_breakdown: Vec<PaymentMethodStat>,
}
