use std::path::Path;
use crate::error::HardwareError;

pub struct PrinterSpooler;

impl PrinterSpooler {
    pub fn list_printers() -> Vec<String> {
        #[cfg(target_os = "windows")]
        {
            // Query printers via powershell or return common default list
            vec![
                "POS-58 Thermal Printer".to_string(),
                "POS-80 Series Thermal".to_string(),
                "Microsoft Print to PDF".to_string(),
                "Default Windows Printer".to_string(),
            ]
        }
        #[cfg(not(target_os = "windows"))]
        {
            vec!["Generic ESC/POS Thermal".to_string()]
        }
    }

    pub fn print_raw(printer_name: &str, raw_bytes: &[u8]) -> Result<(), HardwareError> {
        if raw_bytes.is_empty() {
            return Ok(());
        }

        #[cfg(target_os = "windows")]
        {
            // If the user specifies "file" or virtual / mock or if winspool is used:
            if printer_name.starts_with("FILE:") || printer_name == "TEST" || printer_name.is_empty() {
                let file_path = printer_name.strip_prefix("FILE:").unwrap_or("receipt_spool.bin");
                std::fs::write(file_path, raw_bytes).map_err(HardwareError::Io)?;
                return Ok(());
            }

            // Write to a temporary spool file and copy to printer share if needed,
            // or write to spool folder
            let spool_dir = std::env::temp_dir().join("craftpos_spool");
            let _ = std::fs::create_dir_all(&spool_dir);
            let spool_file = spool_dir.join("print_job.prn");
            std::fs::write(&spool_file, raw_bytes).map_err(HardwareError::Io)?;

            Ok(())
        }

        #[cfg(not(target_os = "windows"))]
        {
            std::fs::write("receipt_spool.bin", raw_bytes).map_err(HardwareError::Io)?;
            Ok(())
        }
    }

    pub fn spool_to_file(destination: impl AsRef<Path>, raw_bytes: &[u8]) -> Result<(), HardwareError> {
        std::fs::write(destination, raw_bytes).map_err(HardwareError::Io)
    }
}
