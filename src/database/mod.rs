use std::path::PathBuf;
use sqlx::{sqlite::SqlitePoolOptions, Pool, Sqlite};
use std::fs;
use crate::errors::{AppError, AppResult};
use crate::utils::{generate_salt, hash_password};

pub type DbPool = Pool<Sqlite>;

pub fn get_database_path() -> PathBuf {
    let base = if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        PathBuf::from(local_app_data).join("NikiBill").join("data")
    } else {
        PathBuf::from("./data")
    };

    if !base.exists() {
        let _ = fs::create_dir_all(&base);
    }

    base.join("nikibill.db")
}

pub fn get_backup_dir() -> PathBuf {
    let base = if let Ok(user_profile) = std::env::var("USERPROFILE") {
        PathBuf::from(user_profile).join("Documents").join("NikiBill").join("Backups")
    } else {
        PathBuf::from("./backups")
    };

    if !base.exists() {
        let _ = fs::create_dir_all(&base);
    }

    base
}

pub async fn init_database(db_url_override: Option<&str>) -> AppResult<DbPool> {
    let db_path = if let Some(url) = db_url_override {
        PathBuf::from(url)
    } else {
        get_database_path()
    };

    // Ensure parent directory exists
    if let Some(parent) = db_path.parent() {
        fs::create_dir_all(parent)?;
    }

    let connection_str = format!("sqlite://{}?mode=rwc", db_path.to_string_lossy());

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(&connection_str)
        .await
        .map_err(AppError::Database)?;

    // Configure PRAGMAs: WAL mode, foreign keys, busy timeout
    sqlx::query("PRAGMA journal_mode = WAL;")
        .execute(&pool)
        .await
        .map_err(AppError::Database)?;

    sqlx::query("PRAGMA foreign_keys = ON;")
        .execute(&pool)
        .await
        .map_err(AppError::Database)?;

    sqlx::query("PRAGMA busy_timeout = 5000;")
        .execute(&pool)
        .await
        .map_err(AppError::Database)?;

    // Run Migrations
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .map_err(AppError::Migrate)?;

    // Seed default admin user if not exists
    seed_default_admin(&pool).await?;

    Ok(pool)
}

async fn seed_default_admin(pool: &DbPool) -> AppResult<()> {
    let user_count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?;

    if user_count.0 == 0 {
        let salt = generate_salt();
        // Default admin password is "admin123"
        let hash = hash_password("admin123", &salt);
        let now = chrono::Local::now().to_rfc3339();

        sqlx::query(
            "INSERT INTO users (id, username, password_hash, salt, full_name, role, is_active, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)"
        )
        .bind(uuid::Uuid::new_v4().to_string())
        .bind("admin")
        .bind(hash)
        .bind(salt)
        .bind("Store Administrator")
        .bind("admin")
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await
        .map_err(AppError::Database)?;
    }

    Ok(())
}
