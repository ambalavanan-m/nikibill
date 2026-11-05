use rust_decimal::Decimal;
use nikibill_core::{CompanyProfile, Voucher};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ThermalWidth {
    Mm58, // 32 characters
    Mm80, // 48 characters
}

impl ThermalWidth {
    pub fn char_width(&self) -> usize {
        match self {
            ThermalWidth::Mm58 => 32,
            ThermalWidth::Mm80 => 48,
        }
    }
}

pub struct ThermalBillBuilder {
    width: ThermalWidth,
    data: Vec<u8>,
}

impl ThermalBillBuilder {
    pub fn new(width: ThermalWidth) -> Self {
        let mut b = Self {
            width,
            data: Vec::with_capacity(1024),
        };
        // ESC @ (Initialize printer)
        b.data.extend_from_slice(&[0x1B, 0x40]);
        b
    }

    pub fn align_left(&mut self) -> &mut Self {
        self.data.extend_from_slice(&[0x1B, 0x61, 0x00]);
        self
    }

    pub fn align_center(&mut self) -> &mut Self {
        self.data.extend_from_slice(&[0x1B, 0x61, 0x01]);
        self
    }

    pub fn align_right(&mut self) -> &mut Self {
        self.data.extend_from_slice(&[0x1B, 0x61, 0x02]);
        self
    }

    pub fn bold(&mut self, enable: bool) -> &mut Self {
        let n = if enable { 0x01 } else { 0x00 };
        self.data.extend_from_slice(&[0x1B, 0x45, n]);
        self
    }

    pub fn double_height(&mut self, enable: bool) -> &mut Self {
        let n = if enable { 0x10 } else { 0x00 };
        self.data.extend_from_slice(&[0x1B, 0x21, n]);
        self
    }

    pub fn double_width(&mut self, enable: bool) -> &mut Self {
        let n = if enable { 0x20 } else { 0x00 };
        self.data.extend_from_slice(&[0x1B, 0x21, n]);
        self
    }

    pub fn double_size(&mut self, enable: bool) -> &mut Self {
        let n = if enable { 0x30 } else { 0x00 };
        self.data.extend_from_slice(&[0x1B, 0x21, n]);
        self
    }

    pub fn print_line(&mut self, text: &str) -> &mut Self {
        self.data.extend_from_slice(text.as_bytes());
        self.data.push(b'\n');
        self
    }

    pub fn print_divider(&mut self, ch: char) -> &mut Self {
        let line = ch.to_string().repeat(self.width.char_width());
        self.print_line(&line);
        self
    }

    pub fn print_two_columns(&mut self, left: &str, right: &str) -> &mut Self {
        let w = self.width.char_width();
        let r_len = right.chars().count();
        if r_len >= w {
            self.print_line(right);
            return self;
        }
        let available_left = w.saturating_sub(r_len + 1);
        let left_trimmed: String = left.chars().take(available_left).collect();
        let spaces = w.saturating_sub(left_trimmed.chars().count() + r_len);
        let row = format!("{}{}{}", left_trimmed, " ".repeat(spaces), right);
        self.print_line(&row);
        self
    }

    pub fn print_four_columns(
        &mut self,
        col1: &str, // Item name
        col2: &str, // Qty
        col3: &str, // Rate
        col4: &str, // Total
    ) -> &mut Self {
        let w = self.width.char_width();
        if w == 32 {
            // 58mm layout: Item(12) Qty(4) Rate(7) Total(9)
            let c1: String = col1.chars().take(12).collect();
            let row = format!("{:<12}{:>4}{:>7}{:>9}", c1, col2, col3, col4);
            self.print_line(&row);
        } else {
            // 80mm layout: Item(22) Qty(6) Rate(9) Total(11)
            let c1: String = col1.chars().take(22).collect();
            let row = format!("{:<22}{:>6}{:>9}{:>11}", c1, col2, col3, col4);
            self.print_line(&row);
        }
        self
    }

    pub fn open_cash_drawer(&mut self) -> &mut Self {
        // ESC p 0 25 250 (Kick pin 2 of RJ11 connector)
        self.data.extend_from_slice(&[0x1B, 0x70, 0x00, 0x19, 0xFA]);
        self
    }

    pub fn print_barcode_128(&mut self, code: &str) -> &mut Self {
        self.align_center();
        // GS h (Height: 60 dots)
        self.data.extend_from_slice(&[0x1D, 0x68, 60]);
        // GS w (Width: 2 dots)
        self.data.extend_from_slice(&[0x1D, 0x77, 2]);
        // GS H (HRI characters below barcode)
        self.data.extend_from_slice(&[0x1D, 0x48, 2]);
        // GS k (Print Code 128)
        let clean = code.trim();
        let len = (clean.len() + 2) as u8;
        self.data.extend_from_slice(&[0x1D, 0x6B, 73, len, b'{', b'B']);
        self.data.extend_from_slice(clean.as_bytes());
        self.data.push(b'\n');
        self
    }

    pub fn feed_and_cut(&mut self) -> Vec<u8> {
        // Feed 4 lines
        self.data.extend_from_slice(&[0x1B, 0x64, 0x04]);
        // Full cut: GS V 65 0
        self.data.extend_from_slice(&[0x1D, 0x56, 0x41, 0x00]);
        std::mem::take(&mut self.data)
    }
}

pub fn format_voucher_receipt(
    voucher: &Voucher,
    company: &CompanyProfile,
    width: ThermalWidth,
) -> Vec<u8> {
    let mut b = ThermalBillBuilder::new(width);

    // Header
    b.align_center();
    b.double_size(true);
    b.print_line(&company.business_name);
    b.double_size(false);

    if !company.trade_name.is_empty() && company.trade_name != company.business_name {
        b.print_line(&company.trade_name);
    }
    b.print_line(&company.address);
    b.print_line(&format!("Phone: {}", company.phone));
    if !company.gstin.is_empty() {
        b.bold(true);
        b.print_line(&format!("GSTIN: {}", company.gstin));
        b.bold(false);
    }

    b.print_divider('=');

    // Voucher Info
    b.align_left();
    b.print_two_columns("Invoice No:", &voucher.voucher_number);
    b.print_two_columns("Date:", &voucher.voucher_date.format("%d-%m-%Y").to_string());
    b.print_two_columns("Payment:", &voucher.payment_mode.to_string());
    if let Some(ref_no) = &voucher.reference_number {
        b.print_two_columns("Ref Bill:", ref_no);
    }

    b.print_divider('-');

    // Line Items Header
    b.bold(true);
    b.print_four_columns("Item", "Qty", "Rate", "Total");
    b.bold(false);
    b.print_divider('-');

    // Items
    for item in &voucher.items {
        let qty_str = item.quantity.to_string();
        let rate_str = format!("{:.2}", item.unit_price);
        let tot_str = format!("{:.2}", item.total);
        b.print_four_columns(&item.item_name, &qty_str, &rate_str, &tot_str);
    }

    b.print_divider('-');

    // Totals
    b.align_right();
    b.print_two_columns("Subtotal:", &format!("INR {:.2}", voucher.subtotal));
    if voucher.discount_amount > Decimal::ZERO {
        b.print_two_columns("Discount:", &format!("-INR {:.2}", voucher.discount_amount));
    }
    if voucher.cgst_amount > Decimal::ZERO {
        b.print_two_columns("CGST:", &format!("INR {:.2}", voucher.cgst_amount));
    }
    if voucher.sgst_amount > Decimal::ZERO {
        b.print_two_columns("SGST:", &format!("INR {:.2}", voucher.sgst_amount));
    }
    if voucher.igst_amount > Decimal::ZERO {
        b.print_two_columns("IGST:", &format!("INR {:.2}", voucher.igst_amount));
    }
    if voucher.round_off != Decimal::ZERO {
        b.print_two_columns("Round Off:", &format!("INR {:.2}", voucher.round_off));
    }

    b.print_divider('=');
    b.bold(true);
    b.double_height(true);
    b.print_two_columns("GRAND TOTAL:", &format!("INR {:.2}", voucher.grand_total));
    b.double_height(false);
    b.bold(false);
    b.print_divider('=');

    // Footer
    b.align_center();
    if !company.thermal_footer.is_empty() {
        for line in company.thermal_footer.lines() {
            b.print_line(line);
        }
    }

    // Barcode on Receipt
    b.print_barcode_128(&voucher.voucher_number);

    // Feed and cut
    b.feed_and_cut()
}

pub fn receipt_preview_text(
    voucher: &Voucher,
    company: &CompanyProfile,
    width: ThermalWidth,
) -> String {
    let w = width.char_width();
    let div_eq = "=".repeat(w);
    let div_dash = "-".repeat(w);

    let mut out = String::new();
    out.push_str(&format!("{:^width$}\n", company.business_name, width = w));
    out.push_str(&format!("{:^width$}\n", company.address, width = w));
    out.push_str(&format!("{:^width$}\n", format!("GSTIN: {}", company.gstin), width = w));
    out.push_str(&div_eq);
    out.push('\n');

    out.push_str(&format!("Invoice No: {:>width$}\n", voucher.voucher_number, width = w.saturating_sub(12)));
    out.push_str(&format!("Date:       {:>width$}\n", voucher.voucher_date.format("%d-%m-%Y"), width = w.saturating_sub(12)));
    out.push_str(&format!("Mode:       {:>width$}\n", voucher.payment_mode.to_string(), width = w.saturating_sub(12)));
    out.push_str(&div_dash);
    out.push('\n');

    if w == 32 {
        out.push_str(&format!("{:<12}{:>4}{:>7}{:>9}\n", "Item", "Qty", "Rate", "Total"));
    } else {
        out.push_str(&format!("{:<22}{:>6}{:>9}{:>11}\n", "Item", "Qty", "Rate", "Total"));
    }
    out.push_str(&div_dash);
    out.push('\n');

    for item in &voucher.items {
        if w == 32 {
            let name: String = item.item_name.chars().take(12).collect();
            out.push_str(&format!(
                "{:<12}{:>4}{:>7.2}{:>9.2}\n",
                name, item.quantity, item.unit_price, item.total
            ));
        } else {
            let name: String = item.item_name.chars().take(22).collect();
            out.push_str(&format!(
                "{:<22}{:>6}{:>9.2}{:>11.2}\n",
                name, item.quantity, item.unit_price, item.total
            ));
        }
    }

    out.push_str(&div_dash);
    out.push('\n');
    out.push_str(&format!("Subtotal:    {:>width$.2}\n", voucher.subtotal, width = w.saturating_sub(13)));
    if voucher.cgst_amount > Decimal::ZERO {
        out.push_str(&format!("CGST:        {:>width$.2}\n", voucher.cgst_amount, width = w.saturating_sub(13)));
        out.push_str(&format!("SGST:        {:>width$.2}\n", voucher.sgst_amount, width = w.saturating_sub(13)));
    }
    if voucher.igst_amount > Decimal::ZERO {
        out.push_str(&format!("IGST:        {:>width$.2}\n", voucher.igst_amount, width = w.saturating_sub(13)));
    }
    out.push_str(&div_eq);
    out.push('\n');
    out.push_str(&format!("TOTAL:       {:>width$.2}\n", voucher.grand_total, width = w.saturating_sub(13)));
    out.push_str(&div_eq);
    out.push('\n');
    out.push_str(&format!("{:^width$}\n", "Thank You! Visit Again.", width = w));

    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use rust_decimal_macros::dec;
    use nikibill_core::{PaymentMode, VoucherStatus, VoucherType};

    #[test]
    fn test_thermal_bill_generation() {
        let v = Voucher {
            id: "V1".into(),
            voucher_type: VoucherType::SalesTaxInvoice,
            voucher_number: "INV-001".into(),
            reference_number: None,
            party_id: None,
            voucher_date: Utc::now().date_naive(),
            due_date: None,
            subtotal: dec!(200.00),
            discount_amount: dec!(0.00),
            cgst_amount: dec!(18.00),
            sgst_amount: dec!(18.00),
            igst_amount: dec!(0.00),
            cess_amount: dec!(0.00),
            round_off: dec!(0.00),
            grand_total: dec!(236.00),
            paid_amount: dec!(236.00),
            payment_mode: PaymentMode::Cash,
            status: VoucherStatus::Finalized,
            notes: "".into(),
            items: Vec::new(),
            split_payment: None,
            created_at: Utc::now().naive_utc(),
        };

        let company = CompanyProfile::default();
        let bytes = format_voucher_receipt(&v, &company, ThermalWidth::Mm80);
        assert!(!bytes.is_empty());
        assert_eq!(bytes[0], 0x1B); // ESC
        assert_eq!(bytes[1], 0x40); // @
    }
}
