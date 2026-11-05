use std::str::FromStr;
use chrono::{NaiveDate, Utc};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use serde::{Deserialize, Serialize};

use nikibill_core::*;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExtractedLineItem {
    pub description: String,
    pub quantity: Decimal,
    pub unit_price: Decimal,
    pub total_amount: Decimal,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExtractedBill {
    pub vendor_name: String,
    pub vendor_gstin: Option<String>,
    pub invoice_number: String,
    pub invoice_date: NaiveDate,
    pub items: Vec<ExtractedLineItem>,
    pub subtotal: Decimal,
    pub cgst: Decimal,
    pub sgst: Decimal,
    pub igst: Decimal,
    pub grand_total: Decimal,
    pub raw_text: String,
}

pub struct InvoiceTextParser;

impl InvoiceTextParser {
    pub fn parse(text: &str) -> ExtractedBill {
        let lines: Vec<&str> = text.lines().map(|l| l.trim()).filter(|l| !l.is_empty()).collect();

        let mut vendor_name = String::new();
        let mut vendor_gstin = None;
        let mut invoice_number = String::new();
        let mut invoice_date = Utc::now().date_naive();
        let mut subtotal = dec!(0);
        let mut cgst = dec!(0);
        let mut sgst = dec!(0);
        let mut igst = dec!(0);
        let mut grand_total = dec!(0);
        let mut items = Vec::new();

        for (i, line) in lines.iter().enumerate() {
            let lower = line.to_lowercase();

            // First non-empty header line is usually vendor name
            if vendor_name.is_empty()
                && !lower.contains("tax invoice")
                && !lower.contains("cash memo")
                && !lower.contains("bill of supply")
                && !lower.starts_with("gstin")
            {
                vendor_name = line.to_string();
            }

            // GSTIN check: 15 alphanumeric characters
            if let Some(pos) = lower.find("gstin") {
                let remainder = &line[pos..];
                for word in remainder.split_whitespace() {
                    let cleaned: String = word
                        .chars()
                        .filter(|c| c.is_ascii_alphanumeric())
                        .collect();
                    if cleaned.len() == 15 && is_valid_state_code(&cleaned[0..2]) {
                        vendor_gstin = Some(cleaned);
                        break;
                    }
                }
            }

            // Invoice Number check
            if invoice_number.is_empty()
                && (lower.contains("invoice no")
                    || lower.contains("inv no")
                    || lower.contains("bill no")
                    || lower.contains("inv #")
                    || lower.contains("bill #"))
            {
                if let Some(idx) = line.find(':') {
                    let val = line[idx + 1..].trim();
                    if let Some(first_word) = val.split_whitespace().next() {
                        invoice_number = first_word.trim().to_string();
                    }
                } else {
                    for word in line.split_whitespace().skip(2) {
                        let clean = word.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '-');
                        if clean.len() >= 3 {
                            invoice_number = clean.to_string();
                            break;
                        }
                    }
                }
            }

            // Date check
            if lower.contains("date") {
                for token in line.split_whitespace() {
                    let clean = token.trim_matches(|c: char| !c.is_ascii_digit() && c != '-' && c != '/');
                    if let Ok(d) = NaiveDate::parse_from_str(clean, "%d-%m-%Y") {
                        invoice_date = d;
                        break;
                    } else if let Ok(d) = NaiveDate::parse_from_str(clean, "%d/%m/%Y") {
                        invoice_date = d;
                        break;
                    } else if let Ok(d) = NaiveDate::parse_from_str(clean, "%Y-%m-%d") {
                        invoice_date = d;
                        break;
                    }
                }
            }

            // CGST / SGST / IGST totals
            if lower.contains("cgst") {
                if let Some(amt) = Self::extract_last_amount(line) {
                    cgst = amt;
                }
            } else if lower.contains("sgst") {
                if let Some(amt) = Self::extract_last_amount(line) {
                    sgst = amt;
                }
            } else if lower.contains("igst") {
                if let Some(amt) = Self::extract_last_amount(line) {
                    igst = amt;
                }
            } else if lower.contains("subtotal") || lower.contains("sub total") {
                if let Some(amt) = Self::extract_last_amount(line) {
                    subtotal = amt;
                }
            } else if lower.contains("grand total") || lower.contains("total amount") || (lower.starts_with("total") && grand_total.is_zero()) {
                if let Some(amt) = Self::extract_last_amount(line) {
                    grand_total = amt;
                }
            } else {
                // Potential line item row: e.g. "Oil 1L 2 155.00 310.00"
                if i > 2 && !lower.contains("thank") && !lower.contains("terms")
                    && let Some(item) = Self::parse_line_item(line)
                {
                    items.push(item);
                }
            }
        }

        if invoice_number.is_empty() {
            invoice_number = format!("PUR-OCR-{}", Utc::now().timestamp_millis());
        }
        if vendor_name.is_empty() {
            vendor_name = "Scanned Vendor".to_string();
        }
        if subtotal.is_zero() && !items.is_empty() {
            subtotal = items.iter().map(|it| it.total_amount).sum();
        }
        if grand_total.is_zero() {
            grand_total = subtotal + cgst + sgst + igst;
        }

        ExtractedBill {
            vendor_name,
            vendor_gstin,
            invoice_number,
            invoice_date,
            items,
            subtotal,
            cgst,
            sgst,
            igst,
            grand_total,
            raw_text: text.to_string(),
        }
    }

    fn extract_last_amount(line: &str) -> Option<Decimal> {
        let tokens: Vec<&str> = line.split_whitespace().collect();
        for &token in tokens.iter().rev() {
            let clean: String = token
                .chars()
                .filter(|c| c.is_ascii_digit() || *c == '.' || *c == ',')
                .collect();
            let norm = clean.replace(',', "");
            if let Ok(val) = Decimal::from_str(&norm)
                && val > dec!(0)
            {
                return Some(val);
            }
        }
        None
    }

    fn parse_line_item(line: &str) -> Option<ExtractedLineItem> {
        let tokens: Vec<&str> = line.split_whitespace().collect();
        if tokens.len() < 3 {
            return None;
        }

        // Try reading from right to left: last token is Total Amount, second last is Unit Price, third last is Qty
        let len = tokens.len();
        let total_str = tokens[len - 1].replace(',', "");
        let rate_str = tokens[len - 2].replace(',', "");
        let qty_str = tokens[len - 3].replace(',', "");

        let total = Decimal::from_str(&total_str).ok()?;
        let rate = Decimal::from_str(&rate_str).ok()?;
        let qty = Decimal::from_str(&qty_str).ok()?;

        if total > dec!(0) && rate > dec!(0) && qty > dec!(0) {
            let desc = tokens[..len - 3].join(" ");
            if desc.is_empty() {
                return None;
            }
            return Some(ExtractedLineItem {
                description: desc,
                quantity: qty,
                unit_price: rate,
                total_amount: total,
            });
        }

        None
    }

    pub fn to_draft_purchase_bill(extracted: &ExtractedBill) -> Voucher {
        let now = Utc::now().naive_utc();
        let mut voucher_items = Vec::new();

        for (idx, item) in extracted.items.iter().enumerate() {
            let tax_rate = dec!(18);
            let half_rate = tax_rate / dec!(2);
            let cgst_amt = (item.total_amount * (half_rate / dec!(100))).round_dp(2);
            let sgst_amt = (item.total_amount * (half_rate / dec!(100))).round_dp(2);
            let tot = item.total_amount + cgst_amt + sgst_amt;

            voucher_items.push(VoucherItem {
                id: format!("VI_OCR_{}_{}", extracted.invoice_number, idx),
                voucher_id: format!("V_OCR_{}", extracted.invoice_number),
                item_id: format!("ITEM_OCR_{}", idx),
                item_name: item.description.clone(),
                hsn_sac: "9983".to_string(),
                batch_id: None,
                serial_numbers: Vec::new(),
                quantity: item.quantity,
                uom: "PCS".to_string(),
                unit_price: item.unit_price,
                discount_pct: dec!(0),
                taxable_value: item.total_amount,
                tax_rate_pct: tax_rate,
                cgst_amount: cgst_amt,
                sgst_amount: sgst_amt,
                igst_amount: dec!(0),
                cess_amount: dec!(0),
                total: tot,
            });
        }

        Voucher {
            id: format!("V_OCR_{}", extracted.invoice_number),
            voucher_type: VoucherType::PurchaseBill,
            voucher_number: format!("PUR-{}", extracted.invoice_number),
            reference_number: Some(extracted.invoice_number.clone()),
            party_id: None,
            voucher_date: extracted.invoice_date,
            due_date: Some(extracted.invoice_date + chrono::Duration::days(30)),
            subtotal: extracted.subtotal,
            discount_amount: dec!(0),
            cgst_amount: extracted.cgst,
            sgst_amount: extracted.sgst,
            igst_amount: extracted.igst,
            cess_amount: dec!(0),
            round_off: dec!(0),
            grand_total: extracted.grand_total,
            paid_amount: dec!(0),
            payment_mode: PaymentMode::Credit,
            status: VoucherStatus::Draft,
            notes: format!("Auto-extracted via OCR from Vendor: {}", extracted.vendor_name),
            items: voucher_items,
            split_payment: None,
            created_at: now,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ocr_invoice_parsing() {
        let sample_bill = r#"
        Apex Traders Pvt Ltd
        Shop 12, MG Road, Pune - 411001
        GSTIN: 27AABCU9603R1ZM
        Tax Invoice
        Invoice No: INV-2026-991
        Date: 05-11-2026

        Description Qty Rate Total
        LED Desk Lamp 2 450.00 900.00
        HDMI Cable 2m 5 120.00 600.00

        Subtotal: 1500.00
        CGST: 135.00
        SGST: 135.00
        Grand Total: 1770.00
        "#;

        let extracted = InvoiceTextParser::parse(sample_bill);
        assert_eq!(extracted.vendor_name, "Apex Traders Pvt Ltd");
        assert_eq!(extracted.vendor_gstin, Some("27AABCU9603R1ZM".to_string()));
        assert_eq!(extracted.invoice_number, "INV-2026-991");
        assert_eq!(extracted.items.len(), 2);
        assert_eq!(extracted.items[0].description, "LED Desk Lamp");
        assert_eq!(extracted.items[0].quantity, dec!(2));
        assert_eq!(extracted.subtotal, dec!(1500.00));
        assert_eq!(extracted.grand_total, dec!(1770.00));

        let draft = InvoiceTextParser::to_draft_purchase_bill(&extracted);
        assert_eq!(draft.voucher_type, VoucherType::PurchaseBill);
        assert_eq!(draft.status, VoucherStatus::Draft);
    }
}
