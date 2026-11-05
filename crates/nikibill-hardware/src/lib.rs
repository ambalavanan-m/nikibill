#![forbid(unsafe_code)]

pub mod barcode;
pub mod error;
pub mod spooler;
pub mod thermal;
pub mod weighing_scale;

pub use barcode::BarcodeGenerator;
pub use error::HardwareError;
pub use spooler::PrinterSpooler;
pub use thermal::{
    format_voucher_receipt, receipt_preview_text, ThermalBillBuilder, ThermalWidth,
};
pub use weighing_scale::{ScaleConfig, ScaleReader};
