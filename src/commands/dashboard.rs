use tauri::State;
use crate::database::DbPool;
use crate::errors::AppResult;
use crate::models::dashboard::DashboardData;
use crate::services::report_service::ReportService;

#[tauri::command]
pub async fn get_dashboard_data(pool: State<'_, DbPool>) -> AppResult<DashboardData> {
    ReportService::get_dashboard_data(&pool).await
}
