use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ShopProfile {
    pub id: String,
    pub shop_name: String,
    pub tagline: Option<String>,
    pub proprietor_name: Option<String>,
    pub phone: String,
    pub alternate_phone: Option<String>,
    pub email: Option<String>,
    pub address_line1: String,
    pub address_line2: Option<String>,
    pub city: String,
    pub state: String,
    pub state_code: String,
    pub pincode: String,
    pub gstin: Option<String>,
    pub pan: Option<String>,
    pub bank_name: Option<String>,
    pub bank_account_no: Option<String>,
    pub bank_ifsc: Option<String>,
    pub bank_branch: Option<String>,
    pub upi_id: Option<String>,
    pub invoice_footer_note: Option<String>,
    pub terms_conditions: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct PrinterSetting {
    pub id: String,
    pub printer_type: String, // 'thermal_80mm', 'a4_laser'
    pub selected_printer: Option<String>,
    pub auto_print: i64,
    pub paper_width: i64,
    pub print_copies: i64,
    pub show_preview: i64,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct BackupRecord {
    pub id: String,
    pub backup_path: String,
    pub file_size_bytes: i64,
    pub backup_type: String,
    pub status: String,
    pub notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSetting {
    pub key: String,
    pub value: String,
    pub updated_at: String,
}
