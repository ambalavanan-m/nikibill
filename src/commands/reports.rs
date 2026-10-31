use tauri::State;
use crate::database::DbPool;
use crate::errors::AppResult;
use crate::services::report_service::{GstReportRow, HsnSummaryRow, ProfitReport, ReportService};

#[tauri::command]
pub async fn get_gst_sales_report(
    pool: State<'_, DbPool>,
    start_date: String,
    end_date: String,
) -> AppResult<Vec<GstReportRow>> {
    ReportService::get_gst_sales_report(&pool, &start_date, &end_date).await
}

#[tauri::command]
pub async fn get_hsn_summary(
    pool: State<'_, DbPool>,
    start_date: String,
    end_date: String,
) -> AppResult<Vec<HsnSummaryRow>> {
    ReportService::get_hsn_summary(&pool, &start_date, &end_date).await
}

#[tauri::command]
pub async fn get_profit_report(
    pool: State<'_, DbPool>,
    start_date: String,
    end_date: String,
) -> AppResult<ProfitReport> {
    ReportService::get_profit_report(&pool, &start_date, &end_date).await
}
