use tauri::State;
use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::invoice::{CreateInvoiceRequest, Invoice, InvoiceWithDetails};
use crate::services::invoice_service::InvoiceService;

#[tauri::command]
pub async fn get_next_invoice_number(pool: State<'_, DbPool>) -> AppResult<String> {
    InvoiceService::get_next_invoice_number(&pool).await
}

#[tauri::command]
pub async fn create_invoice(
    pool: State<'_, DbPool>,
    req: CreateInvoiceRequest,
    created_by: Option<String>,
) -> AppResult<InvoiceWithDetails> {
    InvoiceService::create_invoice(&pool, req, created_by).await
}

#[tauri::command]
pub async fn get_invoice_by_id(pool: State<'_, DbPool>, id: String) -> AppResult<InvoiceWithDetails> {
    InvoiceService::get_invoice_by_id(&pool, &id).await
}

#[tauri::command]
pub async fn get_invoice_by_number(pool: State<'_, DbPool>, number: String) -> AppResult<InvoiceWithDetails> {
    InvoiceService::get_invoice_by_number(&pool, &number).await
}

#[tauri::command]
pub async fn get_invoices(
    pool: State<'_, DbPool>,
    start_date: Option<String>,
    end_date: Option<String>,
    customer_id: Option<String>,
    payment_status: Option<String>,
) -> AppResult<Vec<Invoice>> {
    let mut query = "SELECT * FROM invoices WHERE 1=1".to_string();
    if start_date.is_some() {
        query.push_str(" AND date(invoice_date) >= date(?)");
    }
    if end_date.is_some() {
        query.push_str(" AND date(invoice_date) <= date(?)");
    }
    if customer_id.is_some() {
        query.push_str(" AND customer_id = ?");
    }
    if payment_status.is_some() {
        query.push_str(" AND payment_status = ?");
    }
    query.push_str(" ORDER BY invoice_date DESC LIMIT 500");

    let mut q = sqlx::query_as::<_, Invoice>(&query);
    if let Some(ref s) = start_date {
        q = q.bind(s);
    }
    if let Some(ref e) = end_date {
        q = q.bind(e);
    }
    if let Some(ref c) = customer_id {
        q = q.bind(c);
    }
    if let Some(ref p) = payment_status {
        q = q.bind(p);
    }

    let invoices = q.fetch_all(&*pool).await.map_err(AppError::Database)?;
    Ok(invoices)
}
