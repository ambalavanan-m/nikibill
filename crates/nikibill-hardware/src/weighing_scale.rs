use std::str::FromStr;
use std::time::Duration;
use rust_decimal::Decimal;

use crate::error::HardwareError;

#[derive(Clone, Debug)]
pub struct ScaleConfig {
    pub port_name: String, // e.g. "COM1", "COM3"
    pub baud_rate: u32,
    pub timeout_ms: u64,
}

impl Default for ScaleConfig {
    fn default() -> Self {
        Self {
            port_name: "COM1".to_string(),
            baud_rate: 9600,
            timeout_ms: 500,
        }
    }
}

pub struct ScaleReader {
    config: ScaleConfig,
}

impl ScaleReader {
    pub fn new(config: ScaleConfig) -> Self {
        Self { config }
    }

    pub fn list_available_ports() -> Vec<String> {
        serialport::available_ports()
            .map(|ports| ports.into_iter().map(|p| p.port_name).collect())
            .unwrap_or_default()
    }

    pub fn parse_weight_frame(raw: &str) -> Result<Decimal, HardwareError> {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Err(HardwareError::InvalidWeightData {
                raw: raw.to_string(),
            });
        }

        // Standard weighing scale protocols (Essae, CAS, Toledo, Avery):
        // Strings like "ST,GS,+001.250kg", "WN002.500kg", "WT: 001.250 KG", "+001.250"
        let mut clean = String::new();
        let mut has_digit = false;
        let mut has_dot = false;

        for ch in trimmed.chars() {
            if ch.is_ascii_digit() {
                clean.push(ch);
                has_digit = true;
            } else if ch == '.' && !has_dot {
                clean.push(ch);
                has_dot = true;
            } else if ch == '-' && clean.is_empty() {
                clean.push(ch);
            }
        }

        if !has_digit {
            return Err(HardwareError::InvalidWeightData {
                raw: raw.to_string(),
            });
        }

        Decimal::from_str(&clean).map_err(|_| HardwareError::InvalidWeightData {
            raw: raw.to_string(),
        })
    }

    pub fn read_weight(&self) -> Result<Decimal, HardwareError> {
        let mut port = serialport::new(&self.config.port_name, self.config.baud_rate)
            .timeout(Duration::from_millis(self.config.timeout_ms))
            .open()
            .map_err(|e| HardwareError::SerialPort {
                port: self.config.port_name.clone(),
                message: e.to_string(),
            })?;

        let mut buffer = [0u8; 128];
        let bytes_read = port.read(&mut buffer).map_err(|e| HardwareError::SerialPort {
            port: self.config.port_name.clone(),
            message: e.to_string(),
        })?;

        let raw = String::from_utf8_lossy(&buffer[..bytes_read]);
        Self::parse_weight_frame(&raw)
    }

    /// Mock reader for demo or testing when no physical COM port is attached
    pub fn read_mock_weight(simulated_weight: Decimal) -> Decimal {
        simulated_weight
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal_macros::dec;

    #[test]
    fn test_parse_scale_frames() {
        assert_eq!(
            ScaleReader::parse_weight_frame("ST,GS,+001.250kg").unwrap(),
            dec!(1.25)
        );
        assert_eq!(
            ScaleReader::parse_weight_frame("WN002.500kg").unwrap(),
            dec!(2.5)
        );
        assert_eq!(
            ScaleReader::parse_weight_frame("WT: 005.000 KG").unwrap(),
            dec!(5.0)
        );
        assert_eq!(
            ScaleReader::parse_weight_frame("  0.750 \r\n").unwrap(),
            dec!(0.75)
        );
    }
}
