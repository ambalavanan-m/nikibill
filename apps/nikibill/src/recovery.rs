use std::path::PathBuf;
use nikibill_core::Voucher;

#[allow(dead_code)]
pub struct CrashRecovery;

#[allow(dead_code)]
impl CrashRecovery {
    pub fn recovery_dir() -> PathBuf {
        let base = std::env::var("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|_| std::env::temp_dir());
        base.join("CraftPOS").join("recovery")
    }

    pub fn save_draft(voucher: &Voucher) -> Result<(), std::io::Error> {
        let dir = Self::recovery_dir();
        std::fs::create_dir_all(&dir)?;
        let path = dir.join("draft_voucher.json");
        let data = serde_json::to_string_pretty(voucher)?;
        std::fs::write(path, data)?;
        Ok(())
    }

    pub fn load_draft() -> Option<Voucher> {
        let path = Self::recovery_dir().join("draft_voucher.json");
        if path.exists() {
            if let Ok(data) = std::fs::read_to_string(path) {
                return serde_json::from_str(&data).ok();
            }
        }
        None
    }

    pub fn clear_draft() {
        let path = Self::recovery_dir().join("draft_voucher.json");
        let _ = std::fs::remove_file(path);
    }
}
