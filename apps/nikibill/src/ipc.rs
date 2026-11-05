#![forbid(unsafe_code)]

use std::fs::OpenOptions;
use std::io::{Read, Write};
use std::path::PathBuf;

pub struct SingleInstanceGuard {
    lock_file: PathBuf,
}

impl SingleInstanceGuard {
    pub fn acquire() -> Option<Self> {
        let temp = std::env::temp_dir();
        let lock_path = temp.join("nikibill_single_instance.lock");

        if lock_path.exists() {
            if let Ok(mut file) = OpenOptions::new().read(true).open(&lock_path) {
                let mut pid_str = String::new();
                if file.read_to_string(&mut pid_str).is_ok() {
                    let pid_trimmed = pid_str.trim();
                    if let Ok(pid) = pid_trimmed.parse::<u32>() {
                        if is_process_alive(pid) {
                            log::info!("NikiBill instance already active with PID {}", pid);
                            return None;
                        } else {
                            log::warn!("Found stale lock file from terminated PID {}. Cleaning up.", pid);
                            let _ = std::fs::remove_file(&lock_path);
                        }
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

fn is_process_alive(pid: u32) -> bool {
    if pid == std::process::id() {
        return false;
    }

    #[cfg(target_os = "windows")]
    {
        let output = std::process::Command::new("tasklist")
            .args(["/FI", &format!("PID eq {}", pid), "/NH"])
            .output();

        if let Ok(out) = output {
            let text = String::from_utf8_lossy(&out.stdout);
            return text.contains(&pid.to_string());
        }
        false
    }

    #[cfg(not(target_os = "windows"))]
    {
        false
    }
}

impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.lock_file);
    }
}
