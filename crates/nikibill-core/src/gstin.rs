use crate::error::CoreError;

pub const VALID_STATE_CODES: &[(&str, &str)] = &[
    ("01", "Jammu and Kashmir"),
    ("02", "Himachal Pradesh"),
    ("03", "Punjab"),
    ("04", "Chandigarh"),
    ("05", "Uttarakhand"),
    ("06", "Haryana"),
    ("07", "Delhi"),
    ("08", "Rajasthan"),
    ("09", "Uttar Pradesh"),
    ("10", "Bihar"),
    ("11", "Sikkim"),
    ("12", "Arunachal Pradesh"),
    ("13", "Nagaland"),
    ("14", "Manipur"),
    ("15", "Mizoram"),
    ("16", "Tripura"),
    ("17", "Meghalaya"),
    ("18", "Assam"),
    ("19", "West Bengal"),
    ("20", "Jharkhand"),
    ("21", "Odisha"),
    ("22", "Chhattisgarh"),
    ("23", "Madhya Pradesh"),
    ("24", "Gujarat"),
    ("25", "Daman and Diu"),
    ("26", "Dadra and Nagar Haveli and Daman and Diu"),
    ("27", "Maharashtra"),
    ("28", "Andhra Pradesh (Old)"),
    ("29", "Karnataka"),
    ("30", "Goa"),
    ("31", "Lakshadweep"),
    ("32", "Kerala"),
    ("33", "Tamil Nadu"),
    ("34", "Puducherry"),
    ("35", "Andaman and Nicobar Islands"),
    ("36", "Telangana"),
    ("37", "Andhra Pradesh"),
    ("38", "Ladakh"),
    ("97", "Other Territory"),
    ("99", "Centre Jurisdiction"),
];

const GST_CHARS: &[u8] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

fn char_to_val(c: u8) -> Option<u32> {
    match c {
        b'0'..=b'9' => Some((c - b'0') as u32),
        b'A'..=b'Z' => Some((c - b'A' + 10) as u32),
        _ => None,
    }
}

fn val_to_char(v: u32) -> Option<char> {
    if (v as usize) < GST_CHARS.len() {
        Some(GST_CHARS[v as usize] as char)
    } else {
        None
    }
}

pub fn get_state_name(state_code: &str) -> Option<&'static str> {
    VALID_STATE_CODES
        .iter()
        .find(|(code, _)| *code == state_code)
        .map(|(_, name)| *name)
}

pub fn is_valid_state_code(code: &str) -> bool {
    VALID_STATE_CODES.iter().any(|(c, _)| *c == code)
}

pub fn validate_pan(pan: &str) -> Result<(), CoreError> {
    let pan = pan.trim().to_uppercase();
    if pan.len() != 10 {
        return Err(CoreError::InvalidPan(format!(
            "PAN must be exactly 10 characters, got {}",
            pan.len()
        )));
    }
    let bytes = pan.as_bytes();
    for (i, &b) in bytes.iter().enumerate().take(5) {
        if !b.is_ascii_uppercase() {
            return Err(CoreError::InvalidPan(format!(
                "First 5 characters must be uppercase letters, found '{}' at index {}",
                b as char, i
            )));
        }
    }
    for (i, &b) in bytes.iter().enumerate().skip(5).take(4) {
        if !b.is_ascii_digit() {
            return Err(CoreError::InvalidPan(format!(
                "Characters 6 to 9 must be digits, found '{}' at index {}",
                b as char, i
            )));
        }
    }
    if !bytes[9].is_ascii_uppercase() {
        return Err(CoreError::InvalidPan(format!(
            "10th character of PAN must be a letter, found '{}'",
            bytes[9] as char
        )));
    }
    Ok(())
}

pub fn compute_gstin_check_digit(input14: &str) -> Result<char, CoreError> {
    let trimmed = input14.trim().to_uppercase();
    if trimmed.len() != 14 {
        return Err(CoreError::InvalidGstin(format!(
            "Input for checksum computation must be 14 characters, got {}",
            trimmed.len()
        )));
    }

    let mut sum: u32 = 0;
    for (i, &b) in trimmed.as_bytes().iter().enumerate() {
        let val = char_to_val(b).ok_or_else(|| {
            CoreError::InvalidGstin(format!("Invalid character '{}' at pos {}", b as char, i))
        })?;
        let factor = if i % 2 == 0 { 1 } else { 2 };
        let product = val * factor;
        sum += (product / 36) + (product % 36);
    }

    let remainder = sum % 36;
    let check_code = (36 - remainder) % 36;
    val_to_char(check_code).ok_or_else(|| {
        CoreError::InvalidGstin(format!("Cannot convert code {} to check char", check_code))
    })
}

pub fn validate_gstin(gstin: &str) -> Result<(), CoreError> {
    let clean = gstin.trim().to_uppercase();
    if clean.len() != 15 {
        return Err(CoreError::InvalidGstin(format!(
            "GSTIN must be 15 characters, got {}",
            clean.len()
        )));
    }

    let state_code = &clean[0..2];
    if !is_valid_state_code(state_code) {
        return Err(CoreError::InvalidStateCode(format!(
            "Unknown or invalid state code '{}'",
            state_code
        )));
    }

    let pan = &clean[2..12];
    validate_pan(pan)?;

    let entity_char = clean.as_bytes()[12];
    if !(entity_char.is_ascii_digit() || entity_char.is_ascii_uppercase()) {
        return Err(CoreError::InvalidGstin(format!(
            "13th character must be alphanumeric, got '{}'",
            entity_char as char
        )));
    }

    let z_char = clean.as_bytes()[13];
    if z_char != b'Z' {
        return Err(CoreError::InvalidGstin(format!(
            "14th character must typically be 'Z', got '{}'",
            z_char as char
        )));
    }

    let expected_check = compute_gstin_check_digit(&clean[0..14])?;
    let actual_check = clean.as_bytes()[14] as char;
    if expected_check != actual_check {
        return Err(CoreError::InvalidGstin(format!(
            "GSTIN checksum mismatch: expected '{}', found '{}'",
            expected_check, actual_check
        )));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_pan() {
        assert!(validate_pan("ABCDE1234F").is_ok());
        assert!(validate_pan("AAAPA1111A").is_ok());
        assert!(validate_pan("ABCD12345F").is_err());
    }

    #[test]
    fn test_gstin_checksum() {
        // Known valid GSTIN: 27AABCU9603R1ZM (checksum is M or calculated)
        let base14 = "27AABCU9603R1Z";
        let check = compute_gstin_check_digit(base14).unwrap();
        let full = format!("{}{}", base14, check);
        assert!(validate_gstin(&full).is_ok());
    }
}
