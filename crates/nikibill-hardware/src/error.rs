use thiserror::Error;

#[derive(Error, Debug)]
pub enum HardwareError {
    #[error("Serial port error on {port}: {message}")]
    SerialPort { port: String, message: String },

    #[error("Invalid weighing scale reading: '{raw}'")]
    InvalidWeightData { raw: String },

    #[error("Windows spooler printing failed for printer '{printer}': {message}")]
    PrinterError { printer: String, message: String },

    #[error("Printer not found or offline: '{0}'")]
    PrinterNotFound(String),

    #[error("Barcode encoding error: {0}")]
    BarcodeError(String),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
}
