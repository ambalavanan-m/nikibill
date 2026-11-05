use crate::error::HardwareError;

// Code 128 symbol patterns (widths of bars and spaces, 6 digits each, total 11 units)
const CODE128_PATTERNS: &[&str] = &[
    "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", // 0-9
    "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", // 10-19
    "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", // 20-29
    "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", // 30-39
    "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", // 40-49
    "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", // 50-59
    "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", // 60-69
    "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", // 70-79
    "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", // 80-89
    "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", // 90-99
    "114131", "311141", "411131", "211412", "211214", "211232", "2331112", // 100-106 (106 is Stop with 7 units)
];

const START_CODE_B: usize = 104;
const STOP_CODE: usize = 106;

pub struct BarcodeGenerator;

impl BarcodeGenerator {
    /// Encodes an ASCII string into Code 128 Subset B bar/space pattern
    pub fn encode_code128_b(data: &str) -> Result<String, HardwareError> {
        let trimmed = data.trim();
        if trimmed.is_empty() {
            return Err(HardwareError::BarcodeError("Data is empty".into()));
        }

        let mut values = Vec::with_capacity(trimmed.len() + 3);
        values.push(START_CODE_B);

        for (i, c) in trimmed.chars().enumerate() {
            if c.is_ascii() && c as u32 >= 32 && (c as u32) <= 126 {
                values.push((c as usize) - 32);
            } else {
                return Err(HardwareError::BarcodeError(format!(
                    "Unsupported character '{}' at pos {}",
                    c, i
                )));
            }
        }

        // Calculate checksum: (START_B + sum(val * index)) % 103
        let mut checksum = START_CODE_B;
        for (i, &val) in values.iter().skip(1).enumerate() {
            checksum += val * (i + 1);
        }
        checksum %= 103;
        values.push(checksum);
        values.push(STOP_CODE);

        // Convert values to widths string
        let mut widths = String::new();
        for &v in &values {
            if v < CODE128_PATTERNS.len() {
                widths.push_str(CODE128_PATTERNS[v]);
            }
        }

        // Convert widths to 1s (black) and 0s (white)
        let mut bits = String::new();
        let mut is_bar = true;
        for ch in widths.chars() {
            if let Some(digit) = ch.to_digit(10) {
                let bit_char = if is_bar { '1' } else { '0' };
                for _ in 0..digit {
                    bits.push(bit_char);
                }
                is_bar = !is_bar;
            }
        }

        Ok(bits)
    }

    /// Generates clean SVG markup for a Code 128 barcode
    pub fn generate_svg(data: &str, bar_height: u32, module_width: u32) -> Result<String, HardwareError> {
        let bits = Self::encode_code128_b(data)?;
        let total_modules = bits.len() as u32;
        let quiet_zone = module_width * 10;
        let width = (total_modules * module_width) + (quiet_zone * 2);
        let height = bar_height + 30; // space for text

        let mut svg = format!(
            r##"<svg xmlns="http://www.w3.org/2000/svg" width="{}" height="{}" viewBox="0 0 {} {}" fill="#FFFFFF">"##,
            width, height, width, height
        );
        svg.push_str(&format!(
            r##"<rect width="{}" height="{}" fill="#FFFFFF"/>"##,
            width, height
        ));

        let mut x = quiet_zone;
        for bit in bits.chars() {
            if bit == '1' {
                svg.push_str(&format!(
                    r##"<rect x="{}" y="10" width="{}" height="{}" fill="#000000"/>"##,
                    x, module_width, bar_height
                ));
            }
            x += module_width;
        }

        // Add human-readable text centered
        let text_y = bar_height + 24;
        let text_x = width / 2;
        svg.push_str(&format!(
            r##"<text x="{}" y="{}" text-anchor="middle" font-family="monospace" font-size="14" fill="#000000">{}</text>"##,
            text_x, text_y, data
        ));
        svg.push_str("</svg>");

        Ok(svg)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_code128_encoding() {
        let bits = BarcodeGenerator::encode_code128_b("INV-1001").unwrap();
        assert!(!bits.is_empty());
        assert!(bits.contains('1'));
        assert!(bits.contains('0'));

        let svg = BarcodeGenerator::generate_svg("890103000001", 50, 2).unwrap();
        assert!(svg.contains("<svg"));
        assert!(svg.contains("890103000001"));
    }
}
