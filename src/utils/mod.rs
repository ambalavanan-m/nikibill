use sha2::{Digest, Sha256};

pub fn hash_password(password: &str, salt: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(format!("{}:{}", salt, password).as_bytes());
    hex::encode(hasher.finalize())
}

pub fn verify_password(password: &str, salt: &str, hash: &str) -> bool {
    let computed = hash_password(password, salt);
    computed == hash
}

pub fn generate_salt() -> String {
    uuid::Uuid::new_v4().to_string().replace("-", "")
}

/// Convert rupees to integer paise (e.g. 12.50 -> 1250)
pub fn rupees_to_paise(rupees: f64) -> i64 {
    (rupees * 100.0).round() as i64
}

/// Convert paise to 2-decimal rounded rupee float
pub fn paise_to_rupees(paise: i64) -> f64 {
    (paise as f64) / 100.0
}

/// Indian Currency in Words (for A4 Tax Invoices)
pub fn amount_in_words(rupees: f64) -> String {
    let total_paise = (rupees * 100.0).round() as i64;
    let whole_rupees = total_paise / 100;
    let paise = total_paise % 100;

    let rupees_str = if whole_rupees == 0 {
        "Zero".to_string()
    } else {
        convert_number_to_indian_words(whole_rupees)
    };

    if paise > 0 {
        format!("INR {} and {} Paise Only", rupees_str, paise)
    } else {
        format!("INR {} Only", rupees_str)
    }
}

fn convert_number_to_indian_words(mut n: i64) -> String {
    if n == 0 {
        return "Zero".to_string();
    }

    let ones = [
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen",
    ];

    let tens = [
        "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
    ];

    let mut parts: Vec<String> = Vec::new();

    let crore = n / 10_000_000;
    if crore > 0 {
        parts.push(format!("{} Crore", convert_number_to_indian_words(crore)));
        n %= 10_000_000;
    }

    let lakh = n / 100_000;
    if lakh > 0 {
        parts.push(format!("{} Lakh", convert_number_to_indian_words(lakh)));
        n %= 100_000;
    }

    let thousand = n / 1_000;
    if thousand > 0 {
        parts.push(format!("{} Thousand", convert_number_to_indian_words(thousand)));
        n %= 1_000;
    }

    let hundred = n / 100;
    if hundred > 0 {
        parts.push(format!("{} Hundred", ones[hundred as usize]));
        n %= 100;
    }

    if n > 0 {
        if n < 20 {
            parts.push(ones[n as usize].to_string());
        } else {
            let ten_val = n / 10;
            let one_val = n % 10;
            if one_val > 0 {
                parts.push(format!("{} {}", tens[ten_val as usize], ones[one_val as usize]));
            } else {
                parts.push(tens[ten_val as usize].to_string());
            }
        }
    }

    parts.join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_paise_conversion() {
        assert_eq!(rupees_to_paise(12.50), 1250);
        assert_eq!(rupees_to_paise(199.99), 19999);
        assert_eq!(paise_to_rupees(1250), 12.50);
    }

    #[test]
    fn test_amount_in_words() {
        assert_eq!(amount_in_words(1250.00), "INR One Thousand Two Hundred Fifty Only");
        assert_eq!(amount_in_words(100050.75), "INR One Lakh Fifty and 75 Paise Only");
    }

    #[test]
    fn test_password_hash() {
        let salt = "mysalt123";
        let hash = hash_password("admin123", salt);
        assert!(verify_password("admin123", salt, &hash));
        assert!(!verify_password("wrong", salt, &hash));
    }
}
