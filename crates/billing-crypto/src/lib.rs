//! billing-crypto: Hash chaining and tamper-evident audit integrity.
#![forbid(unsafe_code)]

use sha2::{Digest, Sha256};
use thiserror::Error;

#[derive(Error, Debug, Clone, PartialEq, Eq)]
pub enum CryptoError {
    #[error("Hex encoding error")]
    HexError,
    #[error("Integrity check failed: expected {expected}, computed {computed}")]
    IntegrityMismatch { expected: String, computed: String },
}

pub struct HashChain;

impl HashChain {
    pub const GENESIS_HASH: &'static str = "0000000000000000000000000000000000000000000000000000000000000000";

    pub fn compute_block_hash(prev_hash: &str, payload: &[u8]) -> String {
        let mut hasher = Sha256::new();
        hasher.update(prev_hash.as_bytes());
        hasher.update(b":");
        hasher.update(payload);
        let result = hasher.finalize();
        let mut hex = String::with_capacity(64);
        for byte in result {
            use std::fmt::Write;
            let _ = write!(&mut hex, "{:02x}", byte);
        }
        hex
    }

    pub fn verify_chain(prev_hash: &str, payload: &[u8], expected_hash: &str) -> Result<(), CryptoError> {
        let computed = Self::compute_block_hash(prev_hash, payload);
        if computed == expected_hash {
            Ok(())
        } else {
            Err(CryptoError::IntegrityMismatch {
                expected: expected_hash.to_string(),
                computed,
            })
        }
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    pub fn test_hash_chain() {
        let h1 = HashChain::compute_block_hash(HashChain::GENESIS_HASH, b"invoice_1");
        assert_eq!(h1.len(), 64);

        let h2 = HashChain::compute_block_hash(&h1, b"invoice_2");
        assert_ne!(h1, h2);

        let verify_res = HashChain::verify_chain(&h1, b"invoice_2", &h2);
        assert!(verify_res.is_ok());
    }
}
