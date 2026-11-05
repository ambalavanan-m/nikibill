use thiserror::Error;

#[derive(Error, Debug)]
pub enum ReportError {
    #[error("Database error while compiling report: {0}")]
    Db(#[from] nikibill_db::DbError),

    #[error("Core domain error: {0}")]
    Core(#[from] nikibill_core::CoreError),

    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Invalid reporting period: {0}")]
    InvalidPeriod(String),

    #[error("Report generation error: {0}")]
    Generation(String),
}
