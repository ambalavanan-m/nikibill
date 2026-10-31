use std::path::{Path, PathBuf};
use std::fs;
use crate::database::{get_backup_dir, get_database_path, DbPool};
use crate::errors::{AppError, AppResult};
use crate::models::settings::BackupRecord;

pub struct BackupService;

impl BackupService {
    pub async fn create_backup(
        pool: &DbPool,
        custom_dir: Option<String>,
        backup_type: &str,
    ) -> AppResult<BackupRecord> {
        let db_path = get_database_path();
        if !db_path.exists() {
            return Err(AppError::NotFound("Database file not found".to_string()));
        }

        let target_dir = if let Some(dir) = custom_dir {
            PathBuf::from(dir)
        } else {
            get_backup_dir()
        };

        if !target_dir.exists() {
            fs::create_dir_all(&target_dir)?;
        }

        let now = chrono::Local::now();
        let timestamp = now.format("%Y%m%d_%H%M%S").to_string();
        let backup_filename = format!("nikibill_backup_{}.db", timestamp);
        let backup_path = target_dir.join(backup_filename);

        // SQLite VACUUM INTO provides an atomic, consistent copy even during WAL mode
        let backup_path_str = backup_path.to_string_lossy().replace("\\", "/");
        let query = format!("VACUUM INTO '{}';", backup_path_str);
        sqlx::query(&query)
            .execute(pool)
            .await
            .map_err(AppError::Database)?;

        let metadata = fs::metadata(&backup_path)?;
        let file_size = metadata.len() as i64;
        let id = uuid::Uuid::new_v4().to_string();
        let created_at = now.to_rfc3339();

        sqlx::query(
            "INSERT INTO backup_history (id, backup_path, file_size_bytes, backup_type, status, notes, created_at)
             VALUES (?, ?, ?, ?, 'success', 'Backup completed successfully', ?)"
        )
        .bind(&id)
        .bind(backup_path.to_string_lossy().to_string())
        .bind(file_size)
        .bind(backup_type)
        .bind(&created_at)
        .execute(pool)
        .await
        .map_err(AppError::Database)?;

        Ok(BackupRecord {
            id,
            backup_path: backup_path.to_string_lossy().to_string(),
            file_size_bytes: file_size,
            backup_type: backup_type.to_string(),
            status: "success".to_string(),
            notes: Some("Backup completed successfully".to_string()),
            created_at,
        })
    }

    pub async fn get_backup_history(pool: &DbPool) -> AppResult<Vec<BackupRecord>> {
        let records: Vec<BackupRecord> = sqlx::query_as(
            "SELECT id, backup_path, file_size_bytes, backup_type, status, notes, created_at 
             FROM backup_history ORDER BY created_at DESC"
        )
        .fetch_all(pool)
        .await
        .map_err(AppError::Database)?;

        Ok(records)
    }

    /// Restore database with mandatory pre-restore safety snapshot
    pub async fn restore_backup(
        pool: &DbPool,
        backup_file_path: &str,
    ) -> AppResult<String> {
        let src = Path::new(backup_file_path);
        if !src.exists() {
            return Err(AppError::NotFound("Specified backup file does not exist".to_string()));
        }

        // 1. Create a safety backup of current state first
        let _ = Self::create_backup(pool, None, "safety_pre_restore").await?;

        // 2. To safely replace database, we can use SQLite restore or copy to target after checkpointing
        sqlx::query("PRAGMA wal_checkpoint(TRUNCATE);")
            .execute(pool)
            .await
            .map_err(AppError::Database)?;

        let db_path = get_database_path();
        fs::copy(src, &db_path)?;

        Ok("Database restored successfully. Application will now refresh connection.".to_string())
    }
}
