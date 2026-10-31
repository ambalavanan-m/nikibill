//! billing-store: Atomic SQLite storage engine with WAL and commit guards.
#![forbid(unsafe_code)]

use sqlx::sqlite::{SqliteConnectOptions, SqlitePool, SqlitePoolOptions};
use std::str::FromStr;
use std::sync::Arc;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum StoreError {
    #[error("Database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("Migration error: {0}")]
    Migration(String),
    #[error("Transaction rolled back: {0}")]
    Rollback(String),
}

#[derive(Clone)]
pub struct DatabaseStore {
    pool: Arc<SqlitePool>,
}

impl DatabaseStore {
    pub async fn connect_in_memory() -> Result<Self, StoreError> {
        let options = SqliteConnectOptions::from_str("sqlite::memory:")?
            .foreign_keys(true);
        let pool = SqlitePoolOptions::new()
            .max_connections(5)
            .connect_with(options)
            .await?;
        
        let store = Self { pool: Arc::new(pool) };
        store.run_migrations().await?;
        Ok(store)
    }

    pub async fn connect_file(path: &str) -> Result<Self, StoreError> {
        let options = SqliteConnectOptions::from_str(path)?
            .create_if_missing(true)
            .journal_mode(sqlx::sqlite::SqliteJournalMode::Wal)
            .synchronous(sqlx::sqlite::SqliteSynchronous::Normal)
            .foreign_keys(true);

        let pool = SqlitePoolOptions::new()
            .max_connections(10)
            .connect_with(options)
            .await?;

        let store = Self { pool: Arc::new(pool) };
        store.run_migrations().await?;
        Ok(store)
    }

    pub fn pool(&self) -> &SqlitePool {
        &self.pool
    }

    pub async fn run_migrations(&self) -> Result<(), StoreError> {
        let ddl = r#"
        CREATE TABLE IF NOT EXISTS customers (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            phone TEXT,
            gstin TEXT,
            address TEXT,
            state_code TEXT NOT NULL DEFAULT '33',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS items (
            id TEXT PRIMARY KEY,
            sku TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            hsn TEXT NOT NULL,
            unit TEXT NOT NULL DEFAULT 'PCS',
            selling_rate_units INTEGER NOT NULL,
            gst_rate_percent INTEGER NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS invoices (
            id TEXT PRIMARY KEY,
            invoice_number TEXT UNIQUE NOT NULL,
            customer_id TEXT,
            status TEXT NOT NULL,
            invoice_date TEXT NOT NULL,
            taxable_amount_units INTEGER NOT NULL,
            cgst_units INTEGER NOT NULL,
            sgst_units INTEGER NOT NULL,
            igst_units INTEGER NOT NULL,
            round_off_units INTEGER NOT NULL,
            total_amount_units INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY(customer_id) REFERENCES customers(id)
        );

        CREATE TABLE IF NOT EXISTS invoice_items (
            id TEXT PRIMARY KEY,
            invoice_id TEXT NOT NULL,
            item_id TEXT NOT NULL,
            qty_units INTEGER NOT NULL,
            rate_units INTEGER NOT NULL,
            taxable_units INTEGER NOT NULL,
            gst_percent INTEGER NOT NULL,
            total_units INTEGER NOT NULL,
            FOREIGN KEY(invoice_id) REFERENCES invoices(id)
        );

        CREATE TABLE IF NOT EXISTS audit_chain (
            sequence INTEGER PRIMARY KEY AUTOINCREMENT,
            prev_hash TEXT NOT NULL,
            block_hash TEXT NOT NULL,
            event_type TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            timestamp TEXT NOT NULL
        );
        "#;

        sqlx::raw_sql(ddl)
            .execute(&*self.pool)
            .await
            .map_err(|e| StoreError::Migration(e.to_string()))?;

        Ok(())
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[tokio::test]
    pub async fn test_atomic_commit() {
        let store = DatabaseStore::connect_in_memory().await.expect("in memory db connected");
        let pool = store.pool();

        let mut tx = pool.begin().await.expect("tx start");
        sqlx::query("INSERT INTO customers (id, name, phone, state_code, created_at) VALUES ('c1', 'Anand', '9876543210', '33', '2026-10-31')")
            .execute(&mut *tx)
            .await
            .expect("insert ok");
        tx.commit().await.expect("commit ok");

        let row: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM customers")
            .fetch_one(pool)
            .await
            .expect("select count ok");
        assert_eq!(row.0, 1);
    }
}
