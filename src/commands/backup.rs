use tauri::State;
use crate::database::{get_backup_dir, DbPool};
use crate::errors::AppResult;
use crate::models::settings::BackupRecord;
use crate::services::backup_service::BackupService;

#[tauri::command]
pub async fn create_backup(
    pool: State<'_, DbPool>,
    custom_dir: Option<String>,
) -> AppResult<BackupRecord> {
    BackupService::create_backup(&pool, custom_dir, "manual").await
}

#[tauri::command]
pub async fn get_backup_history(pool: State<'_, DbPool>) -> AppResult<Vec<BackupRecord>> {
    BackupService::get_backup_history(&pool).await
}

#[tauri::command]
pub async fn restore_backup(
    pool: State<'_, DbPool>,
    backup_file_path: String,
) -> AppResult<String> {
    BackupService::restore_backup(&pool, &backup_file_path).await
}

#[tauri::command]
pub fn get_default_backup_directory() -> String {
    get_backup_dir().to_string_lossy().to_string()
}
