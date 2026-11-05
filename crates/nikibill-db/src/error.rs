use thiserror::Error;

#[derive(Error, Debug)]
pub enum DbError {
    #[error("SQLite database error: {0}")]
    Sqlite(#[from] rusqlite::Error),

    #[error("Core domain error: {0}")]
    Core(#[from] nikibill_core::CoreError),

    #[error("Entity not found: {entity} with id '{id}'")]
    NotFound { entity: &'static str, id: String },

    #[error("Unique constraint violation for {field}: '{value}' already exists")]
    DuplicateKey { field: &'static str, value: String },

    #[error("Invalid transaction state: {0}")]
    InvalidTransaction(String),

    #[error("Serialization / Deserialization error: {0}")]
    Serde(#[from] serde_json::Error),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Migration error: {0}")]
    Migration(String),

    #[error("Lock poisoned or unavailable: {0}")]
    Lock(String),
}
