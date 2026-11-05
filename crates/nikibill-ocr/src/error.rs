use thiserror::Error;

#[derive(Error, Debug)]
pub enum OcrError {
    #[error("Image decoding error: {0}")]
    Image(#[from] image::ImageError),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Invoice extraction failed: {0}")]
    Extraction(String),
}
