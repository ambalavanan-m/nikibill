//! billing-audit: Tamper-evident, hash-chained fiscal audit trail.
#![forbid(unsafe_code)]

use billing_crypto::{CryptoError, HashChain};
use billing_time::now_utc_rfc3339;
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum AuditError {
    #[error("Crypto verification error: {0}")]
    Crypto(#[from] CryptoError),
    #[error("Serialization error: {0}")]
    Json(#[from] serde_json::Error),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuditBlock {
    pub sequence: u64,
    pub prev_hash: String,
    pub block_hash: String,
    pub event_type: String,
    pub payload_json: String,
    pub timestamp: String,
}

#[derive(Debug, Clone)]
pub struct AuditLedger {
    blocks: Vec<AuditBlock>,
}

impl Default for AuditLedger {
    fn default() -> Self {
        Self::new()
    }
}

impl AuditLedger {
    pub fn new() -> Self {
        Self { blocks: Vec::new() }
    }

    pub fn last_hash(&self) -> &str {
        self.blocks
            .last()
            .map(|b| b.block_hash.as_str())
            .unwrap_or(HashChain::GENESIS_HASH)
    }

    pub fn record_event<T: Serialize>(&mut self, event_type: &str, payload: &T) -> Result<AuditBlock, AuditError> {
        let payload_json = serde_json::to_string(payload)?;
        let prev_hash = self.last_hash().to_string();
        let sequence = (self.blocks.len() as u64) + 1;
        let timestamp = now_utc_rfc3339();

        let block_payload = format!("{}:{}:{}:{}", sequence, event_type, payload_json, timestamp);
        let block_hash = HashChain::compute_block_hash(&prev_hash, block_payload.as_bytes());

        let block = AuditBlock {
            sequence,
            prev_hash,
            block_hash,
            event_type: event_type.to_string(),
            payload_json,
            timestamp,
        };

        self.blocks.push(block.clone());
        Ok(block)
    }

    pub fn verify_integrity(&self) -> Result<(), AuditError> {
        let mut expected_prev = HashChain::GENESIS_HASH;
        for block in &self.blocks {
            let block_payload = format!(
                "{}:{}:{}:{}",
                block.sequence, block.event_type, block.payload_json, block.timestamp
            );
            HashChain::verify_chain(expected_prev, block_payload.as_bytes(), &block.block_hash)?;
            expected_prev = &block.block_hash;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_audit_integrity() {
        let mut ledger = AuditLedger::new();
        ledger.record_event("INVOICE_CREATED", &"INV-2026-0001").expect("rec ok");
        ledger.record_event("PAYMENT_RECEIVED", &1050).expect("rec ok");

        assert_eq!(ledger.blocks.len(), 2);
        assert!(ledger.verify_integrity().is_ok());
    }
}
