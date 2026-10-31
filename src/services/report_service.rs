use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::dashboard::*;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GstReportRow {
    pub period: String,
    pub invoice_number: String,
    pub invoice_date: String,
    pub customer_name: String,
    pub customer_gstin: Option<String>,
    pub place_of_supply: String,
    pub taxable_amount: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub total_tax: f64,
    pub grand_total: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HsnSummaryRow {
    pub hsn_code: String,
    pub total_quantity: f64,
    pub unit: String,
    pub taxable_amount: f64,
    pub gst_rate: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub total_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfitReport {
    pub period_start: String,
    pub period_end: String,
    pub total_sales_revenue: f64,
    pub cost_of_goods_sold: f64,
    pub gross_margin: f64,
    pub total_expenses: f64,
    pub net_profit: f64,
}

pub struct ReportService;

impl ReportService {
    pub async fn get_dashboard_data(pool: &DbPool) -> AppResult<DashboardData> {
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let current_month = chrono::Local::now().format("%Y-%m").to_string();

        // 1. Today's sales & invoice count
        let today_stats: (Option<f64>, i64) = sqlx::query_as(
            "SELECT COALESCE(SUM(grand_total), 0.0), COUNT(*) 
             FROM invoices 
             WHERE date(invoice_date) = date(?)"
        )
        .bind(&today)
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        // 2. Monthly revenue
        let month_revenue: (Option<f64>,) = sqlx::query_as(
            "SELECT COALESCE(SUM(grand_total), 0.0) 
             FROM invoices 
             WHERE strftime('%Y-%m', invoice_date) = ?"
        )
        .bind(&current_month)
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        // 3. Total products & stock value
        let product_stats: (i64, Option<f64>) = sqlx::query_as(
            "SELECT COUNT(*), COALESCE(SUM(current_stock * purchase_price), 0.0) 
             FROM products WHERE is_active = 1"
        )
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        // 4. Low stock & out of stock count
        let low_stock_count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM products WHERE current_stock > 0 AND current_stock <= min_stock AND is_active = 1"
        )
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        let out_of_stock_count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM products WHERE current_stock <= 0 AND is_active = 1"
        )
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        // 5. Total customers & outstanding customer balance
        let cust_stats: (i64, Option<f64>) = sqlx::query_as(
            "SELECT COUNT(*), COALESCE(SUM(current_balance), 0.0) FROM customers WHERE is_active = 1"
        )
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        // 6. Monthly expenses
        let monthly_expenses: (Option<f64>,) = sqlx::query_as(
            "SELECT COALESCE(SUM(amount), 0.0) FROM expenses WHERE strftime('%Y-%m', expense_date) = ?"
        )
        .bind(&current_month)
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        // 7. Estimated gross profit (Revenue - Est. COGS)
        let cogs: (Option<f64>,) = sqlx::query_as(
            "SELECT COALESCE(SUM(ii.quantity * p.purchase_price), 0.0)
             FROM invoice_items ii
             JOIN products p ON ii.product_id = p.id
             JOIN invoices i ON ii.invoice_id = i.id
             WHERE strftime('%Y-%m', i.invoice_date) = ?"
        )
        .bind(&current_month)
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        let rev = month_revenue.0.unwrap_or(0.0);
        let cost = cogs.0.unwrap_or(0.0);
        let gross_profit = (rev - cost).max(0.0);

        let summary = DashboardSummary {
            today_sales: today_stats.0.unwrap_or(0.0),
            today_invoices_count: today_stats.1,
            monthly_revenue: rev,
            total_products: product_stats.0,
            total_stock_value: product_stats.1.unwrap_or(0.0),
            low_stock_count: low_stock_count.0,
            out_of_stock_count: out_of_stock_count.0,
            total_customers: cust_stats.0,
            outstanding_customer_balance: cust_stats.1.unwrap_or(0.0),
            total_monthly_expenses: monthly_expenses.0.unwrap_or(0.0),
            estimated_gross_profit: gross_profit,
        };

        // 8. Daily sales chart (last 14 days)
        let daily_sales_rows: Vec<(String, f64, i64)> = sqlx::query_as(
            "SELECT strftime('%Y-%m-%d', invoice_date) as day, 
                    COALESCE(SUM(grand_total), 0.0), 
                    COUNT(*) 
             FROM invoices 
             WHERE date(invoice_date) >= date('now', '-14 days')
             GROUP BY day 
             ORDER BY day ASC"
        )
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        let daily_sales = daily_sales_rows.into_iter().map(|r| DailySalesPoint {
            date: r.0,
            amount: r.1,
            invoice_count: r.2,
        }).collect();

        // 9. Monthly sales chart (last 6 months)
        let monthly_sales_rows: Vec<(String, f64, i64)> = sqlx::query_as(
            "SELECT strftime('%Y-%m', invoice_date) as month, 
                    COALESCE(SUM(grand_total), 0.0), 
                    COUNT(*) 
             FROM invoices 
             GROUP BY month 
             ORDER BY month DESC 
             LIMIT 6"
        )
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        let mut monthly_sales: Vec<MonthlySalesPoint> = monthly_sales_rows.into_iter().map(|r| MonthlySalesPoint {
            month: r.0,
            amount: r.1,
            invoice_count: r.2,
        }).collect();
        monthly_sales.reverse();

        // 10. Top selling products
        let top_rows: Vec<(String, String, f64, f64, String)> = sqlx::query_as(
            "SELECT ii.product_id, ii.item_name, SUM(ii.quantity) as qty, SUM(ii.total_amount) as rev, ii.unit
             FROM invoice_items ii
             GROUP BY ii.product_id
             ORDER BY qty DESC
             LIMIT 5"
        )
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        let top_products = top_rows.into_iter().map(|r| TopSellingProduct {
            product_id: r.0,
            product_name: r.1,
            total_quantity: r.2,
            total_revenue: r.3,
            unit: r.4,
        }).collect();

        // 11. Recent 5 invoices
        let recent_invoices: Vec<crate::models::invoice::Invoice> = sqlx::query_as(
            "SELECT * FROM invoices ORDER BY invoice_date DESC LIMIT 5"
        )
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        // 12. Low stock alerts (top 5 urgent)
        let low_stock_rows: Vec<(String, String, String, f64, f64, String)> = sqlx::query_as(
            "SELECT id, name, code, current_stock, min_stock, unit 
             FROM products 
             WHERE current_stock <= min_stock AND is_active = 1
             ORDER BY current_stock ASC 
             LIMIT 6"
        )
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        let low_stock_alerts = low_stock_rows.into_iter().map(|r| LowStockItem {
            product_id: r.0,
            product_name: r.1,
            product_code: r.2,
            current_stock: r.3,
            min_stock: r.4,
            unit: r.5,
        }).collect();

        // 13. Payment method breakdown
        let payment_rows: Vec<(String, f64, i64)> = sqlx::query_as(
            "SELECT payment_mode, SUM(amount), COUNT(*) 
             FROM invoice_payments 
             GROUP BY payment_mode"
        )
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        let payment_breakdown = payment_rows.into_iter().map(|r| PaymentMethodStat {
            method: r.0,
            total_amount: r.1,
            count: r.2,
        }).collect();

        Ok(DashboardData {
            summary,
            daily_sales,
            monthly_sales,
            top_products,
            recent_invoices,
            low_stock_alerts,
            payment_breakdown,
        })
    }

    pub async fn get_gst_sales_report(
        pool: &DbPool,
        start_date: &str,
        end_date: &str,
    ) -> AppResult<Vec<GstReportRow>> {
        let rows = sqlx::query_as::<_, (String, String, String, Option<String>, String, f64, f64, f64, f64, f64)>(
            "SELECT invoice_number, invoice_date, customer_name, customer_gstin, place_of_supply,
                    taxable_amount, cgst_amount, sgst_amount, igst_amount, grand_total
             FROM invoices
             WHERE date(invoice_date) >= date(?) AND date(invoice_date) <= date(?)
             ORDER BY invoice_date ASC"
        )
        .bind(start_date)
        .bind(end_date)
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        let report = rows.into_iter().map(|r| {
            let total_tax = r.6 + r.7 + r.8;
            GstReportRow {
                period: format!("{} to {}", start_date, end_date),
                invoice_number: r.0,
                invoice_date: r.1,
                customer_name: r.2,
                customer_gstin: r.3,
                place_of_supply: r.4,
                taxable_amount: r.5,
                cgst_amount: r.6,
                sgst_amount: r.7,
                igst_amount: r.8,
                total_tax,
                grand_total: r.9,
            }
        }).collect();

        Ok(report)
    }

    pub async fn get_hsn_summary(
        pool: &DbPool,
        start_date: &str,
        end_date: &str,
    ) -> AppResult<Vec<HsnSummaryRow>> {
        let rows = sqlx::query_as::<_, (String, f64, String, f64, f64, f64, f64, f64, f64)>(
            "SELECT ii.hsn_code, SUM(ii.quantity), ii.unit, SUM(ii.taxable_amount), ii.gst_rate,
                    SUM(ii.cgst_amount), SUM(ii.sgst_amount), SUM(ii.igst_amount), SUM(ii.total_amount)
             FROM invoice_items ii
             JOIN invoices i ON ii.invoice_id = i.id
             WHERE date(i.invoice_date) >= date(?) AND date(i.invoice_date) <= date(?)
             GROUP BY ii.hsn_code, ii.gst_rate, ii.unit
             ORDER BY ii.hsn_code ASC"
        )
        .bind(start_date)
        .bind(end_date)
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        let report = rows.into_iter().map(|r| HsnSummaryRow {
            hsn_code: r.0,
            total_quantity: r.1,
            unit: r.2,
            taxable_amount: r.3,
            gst_rate: r.4,
            cgst_amount: r.5,
            sgst_amount: r.6,
            igst_amount: r.7,
            total_amount: r.8,
        }).collect();

        Ok(report)
    }

    pub async fn get_profit_report(
        pool: &DbPool,
        start_date: &str,
        end_date: &str,
    ) -> AppResult<ProfitReport> {
        let rev_row: (Option<f64>, Option<f64>) = sqlx::query_as(
            "SELECT COALESCE(SUM(i.taxable_amount), 0.0), 
                    COALESCE(SUM(ii.quantity * p.purchase_price), 0.0)
             FROM invoices i
             JOIN invoice_items ii ON ii.invoice_id = i.id
             JOIN products p ON ii.product_id = p.id
             WHERE date(i.invoice_date) >= date(?) AND date(i.invoice_date) <= date(?)"
        )
        .bind(start_date)
        .bind(end_date)
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        let exp_row: (Option<f64>,) = sqlx::query_as(
            "SELECT COALESCE(SUM(amount), 0.0) 
             FROM expenses 
             WHERE date(expense_date) >= date(?) AND date(expense_date) <= date(?)"
        )
        .bind(start_date)
        .bind(end_date)
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

        let total_sales = rev_row.0.unwrap_or(0.0);
        let cogs = rev_row.1.unwrap_or(0.0);
        let gross_margin = total_sales - cogs;
        let expenses = exp_row.0.unwrap_or(0.0);
        let net_profit = gross_margin - expenses;

        Ok(ProfitReport {
            period_start: start_date.to_string(),
            period_end: end_date.to_string(),
            total_sales_revenue: total_sales,
            cost_of_goods_sold: cogs,
            gross_margin,
            total_expenses: expenses,
            net_profit,
        })
    }
}
