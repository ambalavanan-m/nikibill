use thiserror::Error;

#[derive(Error, Debug, Clone, PartialEq, Eq)]
pub enum CoreError {
    #[error("Invalid GSTIN: {0}")]
    InvalidGstin(String),

    #[error("Invalid PAN: {0}")]
    InvalidPan(String),

    #[error("Invalid state code: {0}")]
    InvalidStateCode(String),

    #[error("Zero or negative price not allowed for {0}")]
    InvalidPrice(String),

    #[error("Quantity must be positive, got {0}")]
    InvalidQuantity(String),

    #[error("Item not found: {0}")]
    ItemNotFound(String),

    #[error("Party not found: {0}")]
    PartyNotFound(String),

    #[error("Credit limit exceeded: limit={limit}, current_balance={current_balance}, attempted={attempted}")]
    CreditLimitExceeded {
        limit: String,
        current_balance: String,
        attempted: String,
    },

    #[error("Batch {batch} expired on {expiry}")]
    BatchExpired { batch: String, expiry: String },

    #[error("Insufficient stock for item {item}: available {available}, requested {requested}")]
    InsufficientStock {
        item: String,
        available: String,
        requested: String,
    },

    #[error("Transaction unbalanced: total debits {debits} != total credits {credits}")]
    UnbalancedLedger { debits: String, credits: String },

    #[error("Undo history is empty")]
    UndoEmpty,

    #[error("Redo history is empty")]
    RedoEmpty,

    #[error("Calculation error: {0}")]
    Calculation(String),

    #[error("General validation error: {0}")]
    Validation(String),
}
