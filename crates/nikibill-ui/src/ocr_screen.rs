use egui::{Color32, RichText, Ui};
use nikibill_db::Database;
use nikibill_ocr::{ExtractedBill, InvoiceTextParser};

pub struct OcrScreen {
    pub raw_text_input: String,
    pub extracted_bill: Option<ExtractedBill>,
    pub status_message: Option<String>,
}

impl Default for OcrScreen {
    fn default() -> Self {
        Self {
            raw_text_input: r#"Apex Electricals & Hardware Ltd
Shop 105, Industrial Estate, Pune, MH - 411019
GSTIN: 27AABCU9603R1ZM
Tax Invoice
Invoice No: INV-2026-8812
Date: 05-11-2026

Item Description Qty Rate Total
Copper Wire Roll 90m 4 1250.00 5000.00
Modular Switch 6A 50 45.00 2250.00
PVC Conduit Pipe 25mm 20 85.00 1700.00

Subtotal: 8950.00
CGST: 805.50
SGST: 805.50
Grand Total: 10561.00
"#
            .to_string(),
            extracted_bill: None,
            status_message: None,
        }
    }
}

impl OcrScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database) {
        ui.vertical(|ui| {
            ui.horizontal(|ui| {
                ui.heading("On-Device Offline OCR Bill Scanner");
                ui.separator();

                if ui.button(RichText::new("Extract Bill Data").strong().color(Color32::WHITE)).clicked() {
                    let extracted = InvoiceTextParser::parse(&self.raw_text_input);
                    self.extracted_bill = Some(extracted);
                    self.status_message = Some("Parsed bill text successfully!".into());
                }

                if ui.button("Load Sample Receipt").clicked() {
                    self.raw_text_input = r#"Modern Stationary & Office Mart
Fort, Mumbai, MH - 400001
GSTIN: 27AABCU9603R1ZM
Bill No: BILL-5542
Date: 05-11-2026

Description Qty Rate Total
A4 Paper Ream 75gsm 10 240.00 2400.00
Ballpoint Pen Blue 50 10.00 500.00

Subtotal: 2900.00
CGST: 261.00
SGST: 261.00
Total Amount: 3422.00
"#.to_string();
                }
            });

            if let Some(msg) = &self.status_message {
                ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)));
            }

            ui.separator();

            ui.columns(2, |cols| {
                // Column 1: Scanned bill text / raw OCR input
                cols[0].vertical(|ui| {
                    ui.label(RichText::new("Paper Bill Text / Scanned OCR Input:").strong());
                    ui.add_sized(
                        [ui.available_width(), 400.0],
                        egui::TextEdit::multiline(&mut self.raw_text_input).font(egui::TextStyle::Monospace),
                    );
                });

                // Column 2: Key-value extracted draft purchase bill
                cols[1].vertical(|ui| {
                    ui.label(RichText::new("Extracted Purchase Bill Fields:").strong());

                    if let Some(bill) = &self.extracted_bill {
                        ui.group(|ui| {
                            ui.label(RichText::new(format!("Vendor: {}", bill.vendor_name)).strong().size(16.0));
                            if let Some(gstin) = &bill.vendor_gstin {
                                ui.label(RichText::new(format!("Vendor GSTIN: {}", gstin)).color(Color32::from_rgb(16, 185, 129)));
                            }
                            ui.label(format!("Invoice No: {}", bill.invoice_number));
                            ui.label(format!("Date: {}", bill.invoice_date.format("%d-%m-%Y")));
                        });

                        ui.separator();
                        ui.label(RichText::new(format!("Extracted Line Items ({}):", bill.items.len())).strong());
                        egui::ScrollArea::vertical().max_height(200.0).show(ui, |ui| {
                            egui::Grid::new("ocr_items_grid").striped(true).spacing([12.0, 4.0]).show(ui, |ui| {
                                ui.label("Item");
                                ui.label("Qty");
                                ui.label("Rate");
                                ui.label("Total");
                                ui.end_row();

                                for itm in &bill.items {
                                    ui.label(&itm.description);
                                    ui.label(itm.quantity.to_string());
                                    ui.label(format!("₹{:.2}", itm.unit_price));
                                    ui.label(format!("₹{:.2}", itm.total_amount));
                                    ui.end_row();
                                }
                            });
                        });

                        ui.separator();
                        ui.label(format!("Subtotal: ₹{:.2}", bill.subtotal));
                        ui.label(format!("CGST: ₹{:.2} | SGST: ₹{:.2} | IGST: ₹{:.2}", bill.cgst, bill.sgst, bill.igst));
                        ui.label(
                            RichText::new(format!("Grand Total: ₹{:.2}", bill.grand_total))
                                .size(22.0)
                                .color(Color32::from_rgb(16, 185, 129))
                                .strong(),
                        );

                        ui.separator();
                        if ui.button(RichText::new("Save as Draft Purchase Bill").strong().color(Color32::WHITE)).clicked() {
                            let draft_voucher = InvoiceTextParser::to_draft_purchase_bill(bill);
                            match db.create_voucher_atomic(&draft_voucher) {
                                Ok(_) => {
                                    self.status_message = Some(format!("Saved draft purchase bill: {}", draft_voucher.voucher_number));
                                }
                                Err(e) => {
                                    self.status_message = Some(format!("Error saving draft bill: {}", e));
                                }
                            }
                        }
                    } else {
                        ui.label("Paste bill text or load a receipt and click 'Extract Bill Data' to inspect structured key-value extractions.");
                    }
                });
            });
        });
    }
}
