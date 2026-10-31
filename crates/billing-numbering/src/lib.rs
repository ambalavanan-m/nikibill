//! billing-numbering: Gap-free, sequential, deterministic invoice number generation.
#![forbid(unsafe_code)]

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum NumberingError {
    #[error("Sequential numbering overflow")]
    Overflow,
    #[error("Sequence gap detected: expected {expected}, actual {actual}")]
    GapDetected { expected: u64, actual: u64 },
}

#[derive(Debug, Clone)]
pub struct InvoiceNumberSequencer {
    prefix: String,
    year: i32,
    current_seq: Arc<AtomicU64>,
}

impl InvoiceNumberSequencer {
    pub fn new(prefix: impl Into<String>, year: i32, initial_seq: u64) -> Self {
        Self {
            prefix: prefix.into(),
            year,
            current_seq: Arc::new(AtomicU64::new(initial_seq)),
        }
    }

    pub fn next_number(&self) -> Result<String, NumberingError> {
        let prev = self.current_seq.fetch_add(1, Ordering::SeqCst);
        let next = prev.checked_add(1).ok_or(NumberingError::Overflow)?;
        Ok(format!("{}-{}-{:04}", self.prefix, self.year, next))
    }

    pub fn current_sequence(&self) -> u64 {
        self.current_seq.load(Ordering::SeqCst)
    }

    pub fn verify_continuity(&self, actual_next: u64) -> Result<(), NumberingError> {
        let expected = self.current_sequence() + 1;
        if actual_next != expected {
            Err(NumberingError::GapDetected {
                expected,
                actual: actual_next,
            })
        } else {
            Ok(())
        }
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    pub fn test_sequential_numbering() {
        let seq = InvoiceNumberSequencer::new("INV", 2026, 0);
        let num1 = seq.next_number().expect("first num");
        assert_eq!(num1, "INV-2026-0001");

        let num2 = seq.next_number().expect("second num");
        assert_eq!(num2, "INV-2026-0002");

        assert_eq!(seq.current_sequence(), 2);
    }
}
