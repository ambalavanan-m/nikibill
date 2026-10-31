use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GstItemInput {
    pub unit_price: f64,
    pub quantity: f64,
    pub discount_amount: f64,
    pub gst_rate: f64,
    pub is_tax_inclusive: bool,
    pub is_inter_state: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GstItemCalculation {
    pub gross_amount: f64,
    pub discount_amount: f64,
    pub taxable_amount: f64,
    pub gst_rate: f64,
    pub cgst_rate: f64,
    pub cgst_amount: f64,
    pub sgst_rate: f64,
    pub sgst_amount: f64,
    pub igst_rate: f64,
    pub igst_amount: f64,
    pub total_tax: f64,
    pub total_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct InvoiceTaxSummary {
    pub subtotal: f64,
    pub discount_amount: f64,
    pub taxable_amount: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub total_tax: f64,
    pub round_off: f64,
    pub grand_total: f64,
}

pub struct GstCalculator;

impl GstCalculator {
    /// Calculate GST for a single line item using deterministic integer paise arithmetic
    pub fn calculate_item(input: &GstItemInput) -> GstItemCalculation {
        // Line gross in paise: (unit_price * quantity * 100)
        let gross_paise = ((input.unit_price * input.quantity) * 100.0).round() as i64;
        let discount_paise = (input.discount_amount * 100.0).round() as i64;
        let net_paise = (gross_paise - discount_paise).max(0);

        let (taxable_paise, total_tax_paise) = if input.is_tax_inclusive {
            // Price includes GST: Taxable = Net * 100 / (100 + rate)
            // Using integer multiplication to avoid precision loss
            let factor = ((100.0 + input.gst_rate) * 1000.0).round() as i64; // e.g., 105000 for 5%
            let taxable = (net_paise * 100000 + factor / 2) / factor;
            let tax = net_paise - taxable;
            (taxable, tax)
        } else {
            // Price excludes GST: Tax = Net * rate / 100
            let rate_factor = (input.gst_rate * 1000.0).round() as i64; // e.g., 5000 for 5%
            let tax = (net_paise * rate_factor + 50000) / 100000;
            (net_paise, tax)
        };

        let (cgst_paise, sgst_paise, igst_paise, cgst_r, sgst_r, igst_r) = if input.is_inter_state {
            (0, 0, total_tax_paise, 0.0, 0.0, input.gst_rate)
        } else {
            let half_rate = input.gst_rate / 2.0;
            // Split tax equally in paise, putting odd paise in CGST
            let half_tax = total_tax_paise / 2;
            let remainder = total_tax_paise % 2;
            let cgst = half_tax + remainder;
            let sgst = half_tax;
            (cgst, sgst, 0, half_rate, half_rate, 0.0)
        };

        let total_paise = taxable_paise + total_tax_paise;

        GstItemCalculation {
            gross_amount: (gross_paise as f64) / 100.0,
            discount_amount: (discount_paise as f64) / 100.0,
            taxable_amount: (taxable_paise as f64) / 100.0,
            gst_rate: input.gst_rate,
            cgst_rate: cgst_r,
            cgst_amount: (cgst_paise as f64) / 100.0,
            sgst_rate: sgst_r,
            sgst_amount: (sgst_paise as f64) / 100.0,
            igst_rate: igst_r,
            igst_amount: (igst_paise as f64) / 100.0,
            total_tax: (total_tax_paise as f64) / 100.0,
            total_amount: (total_paise as f64) / 100.0,
        }
    }

    /// Calculate summary for an entire invoice given item calculations and overall bill discount
    pub fn calculate_invoice(
        items: &[GstItemCalculation],
        bill_discount: f64,
        apply_round_off: bool,
    ) -> InvoiceTaxSummary {
        let mut subtotal_paise: i64 = 0;
        let mut item_discount_paise: i64 = 0;
        let mut taxable_paise: i64 = 0;
        let mut cgst_paise: i64 = 0;
        let mut sgst_paise: i64 = 0;
        let mut igst_paise: i64 = 0;

        for item in items {
            subtotal_paise += (item.gross_amount * 100.0).round() as i64;
            item_discount_paise += (item.discount_amount * 100.0).round() as i64;
            taxable_paise += (item.taxable_amount * 100.0).round() as i64;
            cgst_paise += (item.cgst_amount * 100.0).round() as i64;
            sgst_paise += (item.sgst_amount * 100.0).round() as i64;
            igst_paise += (item.igst_amount * 100.0).round() as i64;
        }

        let total_discount_paise = item_discount_paise + (bill_discount * 100.0).round() as i64;
        let total_tax_paise = cgst_paise + sgst_paise + igst_paise;
        let raw_grand_total_paise = (taxable_paise + total_tax_paise - (bill_discount * 100.0).round() as i64).max(0);

        let (round_off_paise, final_grand_total_paise) = if apply_round_off {
            // Nearest rupee: 100 paise
            let rounded_rupees = ((raw_grand_total_paise as f64) / 100.0).round() as i64;
            let target_paise = rounded_rupees * 100;
            let diff = target_paise - raw_grand_total_paise;
            (diff, target_paise)
        } else {
            (0, raw_grand_total_paise)
        };

        InvoiceTaxSummary {
            subtotal: (subtotal_paise as f64) / 100.0,
            discount_amount: (total_discount_paise as f64) / 100.0,
            taxable_amount: (taxable_paise as f64) / 100.0,
            cgst_amount: (cgst_paise as f64) / 100.0,
            sgst_amount: (sgst_paise as f64) / 100.0,
            igst_amount: (igst_paise as f64) / 100.0,
            total_tax: (total_tax_paise as f64) / 100.0,
            round_off: (round_off_paise as f64) / 100.0,
            grand_total: (final_grand_total_paise as f64) / 100.0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tax_exclusive_intra_state_5_percent() {
        let input = GstItemInput {
            unit_price: 1000.0,
            quantity: 1.0,
            discount_amount: 0.0,
            gst_rate: 5.0,
            is_tax_inclusive: false,
            is_inter_state: false,
        };
        let res = GstCalculator::calculate_item(&input);
        assert_eq!(res.taxable_amount, 1000.0);
        assert_eq!(res.cgst_amount, 25.0);
        assert_eq!(res.sgst_amount, 25.0);
        assert_eq!(res.igst_amount, 0.0);
        assert_eq!(res.total_amount, 1050.0);
    }

    #[test]
    fn test_meter_fabric_decimal_quantity() {
        let input = GstItemInput {
            unit_price: 250.0,
            quantity: 2.5, // 2.5 meters
            discount_amount: 25.0,
            gst_rate: 5.0,
            is_tax_inclusive: false,
            is_inter_state: false,
        };
        let res = GstCalculator::calculate_item(&input);
        assert_eq!(res.gross_amount, 625.0);
        assert_eq!(res.discount_amount, 25.0);
        assert_eq!(res.taxable_amount, 600.0);
        assert_eq!(res.cgst_amount, 15.0);
        assert_eq!(res.sgst_amount, 15.0);
        assert_eq!(res.total_amount, 630.0);
    }

    #[test]
    fn test_tax_inclusive_12_percent() {
        let input = GstItemInput {
            unit_price: 1120.0,
            quantity: 1.0,
            discount_amount: 0.0,
            gst_rate: 12.0,
            is_tax_inclusive: true,
            is_inter_state: false,
        };
        let res = GstCalculator::calculate_item(&input);
        assert_eq!(res.taxable_amount, 1000.0);
        assert_eq!(res.total_tax, 120.0);
        assert_eq!(res.cgst_amount, 60.0);
        assert_eq!(res.sgst_amount, 60.0);
        assert_eq!(res.total_amount, 1120.0);
    }

    #[test]
    fn test_inter_state_igst_18_percent() {
        let input = GstItemInput {
            unit_price: 1000.0,
            quantity: 1.0,
            discount_amount: 0.0,
            gst_rate: 18.0,
            is_tax_inclusive: false,
            is_inter_state: true,
        };
        let res = GstCalculator::calculate_item(&input);
        assert_eq!(res.taxable_amount, 1000.0);
        assert_eq!(res.cgst_amount, 0.0);
        assert_eq!(res.sgst_amount, 0.0);
        assert_eq!(res.igst_amount, 180.0);
        assert_eq!(res.total_amount, 1180.0);
    }

    #[test]
    fn test_invoice_round_off() {
        let item = GstItemCalculation {
            gross_amount: 100.55,
            discount_amount: 0.0,
            taxable_amount: 100.55,
            gst_rate: 5.0,
            cgst_rate: 2.5,
            cgst_amount: 2.51,
            sgst_rate: 2.5,
            sgst_amount: 2.51,
            igst_rate: 0.0,
            igst_amount: 0.0,
            total_tax: 5.02,
            total_amount: 105.57,
        };

        let summary = GstCalculator::calculate_invoice(&[item], 0.0, true);
        assert_eq!(summary.grand_total, 106.00);
        assert_eq!(summary.round_off, 0.43);
    }
}
