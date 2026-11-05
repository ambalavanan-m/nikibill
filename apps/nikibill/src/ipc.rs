use std::fs::OpenOptions;
use std::io::{Read, Write};
use std::path::PathBuf;

pub struct SingleInstanceGuard {
    lock_file: PathBuf,
}

impl SingleInstanceGuard {
    pub fn acquire() -> Option<Self> {
        let temp = std::env::temp_dir();
        let lock_path = temp.join("craftpos_single_instance.lock");

        if lock_path.exists() {
            if let Ok(mut file) = OpenOptions::new().read(true).open(&lock_path) {
                let mut pid_str = String::new();
                if file.read_to_string(&mut pid_str).is_ok() {
                    let pid_trimmed = pid_str.trim();
                    if !pid_trimmed.is_empty() {
                        log::info!("CraftPOS instance already active with PID {}", pid_trimmed);
                        return None;
                    }
                }
            }
        }

        let pid = std::process::id();
        if let Ok(mut f) = OpenOptions::new().write(true).create(true).truncate(true).open(&lock_path) {
            let _ = write!(f, "{}", pid);
        }

        Some(Self { lock_file: lock_path })
    }
}

impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.lock_file);
    }
}
