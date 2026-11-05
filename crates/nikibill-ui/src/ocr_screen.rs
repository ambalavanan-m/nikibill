use egui::{Color32, RichText, Ui, Vec2};
use nikibill_db::Database;
use nikibill_ocr::{ExtractedBill, InvoiceTextParser};

use crate::theme::{card_frame, highlight_card_frame, sunken_frame, ThemeTokens};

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
    pub fn ui(&mut self, ui: &mut Ui, _db: &Database) {
        let tokens = ThemeTokens::default();

        ui.vertical(|ui| {
            ui.horizontal(|ui| {
                ui.heading(RichText::new("📷 On-Device Offline OCR Bill Scanner").color(tokens.text_primary));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui.add(
                        egui::Button::new(RichText::new("⚡ Extract Bill Data").strong().color(Color32::WHITE))
                            .fill(tokens.primary),
                    ).clicked() {
                        let extracted = InvoiceTextParser::parse(&self.raw_text_input);
                        self.extracted_bill = Some(extracted);
                        self.status_message = Some("Parsed bill text successfully!".into());
                    }

                    if ui.button(RichText::new("Load Sample Receipt").color(tokens.accent_cyan)).clicked() {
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
            });

            if let Some(msg) = &self.status_message {
                ui.add_space(4.0);
                ui.label(RichText::new(msg).color(tokens.primary).strong());
            }

            ui.add_space(8.0);

            ui.columns(2, |cols| {
                // Column 1: Scanned bill text / raw OCR input
                cols[0].vertical(|ui| {
                    card_frame(&tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.label(RichText::new("Paper Bill Text / Scanned OCR Input:").strong().color(tokens.accent_cyan));
                        ui.separator();

                        egui::ScrollArea::vertical().max_height(ui.available_height() - 20.0).show(ui, |ui| {
                            ui.add_sized(
                                [ui.available_width(), 380.0],
                                egui::TextEdit::multiline(&mut self.raw_text_input)
                                    .font(egui::TextStyle::Monospace)
                                    .hint_text("Paste receipt text or OCR scanned text here..."),
                            );
                        });
                    });
                });

                // Column 2: Key-value extracted draft purchase bill
                cols[1].vertical(|ui| {
                    card_frame(&tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.label(RichText::new("Extracted Purchase Bill Fields:").strong().color(tokens.primary));
                        ui.separator();

                        if let Some(bill) = &self.extracted_bill {
                            sunken_frame(&tokens).show(ui, |ui| {
                                ui.label(RichText::new(format!("Vendor: {}", bill.vendor_name)).strong().size(16.0));
                                if let Some(gstin) = &bill.vendor_gstin {
                                    ui.label(RichText::new(format!("Vendor GSTIN: {}", gstin)).color(tokens.primary).strong());
                                }
                                ui.label(format!("Invoice No: {}", bill.invoice_number));
                                ui.label(format!("Date: {}", bill.invoice_date.format("%d-%m-%Y")));
                            });

                            ui.add_space(8.0);
                            ui.label(RichText::new("Extracted Line Items:").strong().color(tokens.text_primary));

                            egui::ScrollArea::vertical().max_height(160.0).show(ui, |ui| {
                                egui::Grid::new("ocr_items_grid")
                                    .striped(true)
                                    .min_col_width(70.0)
                                    .spacing(Vec2::new(10.0, 6.0))
                                    .show(ui, |ui| {
                                        ui.label(RichText::new("Item Name").strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Qty").strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Rate ₹").strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Total ₹").strong().color(tokens.text_muted));
                                        ui.end_row();

                                        for item in &bill.items {
                                            ui.label(RichText::new(&item.description).strong());
                                            ui.label(format!("{:.0}", item.quantity));
                                            ui.label(format!("₹{:.2}", item.unit_price));
                                            ui.label(RichText::new(format!("₹{:.2}", item.total_amount)).strong().color(tokens.primary));
                                            ui.end_row();
                                        }
                                    });
                            });

                            ui.add_space(8.0);
                            highlight_card_frame(&tokens, tokens.primary).show(ui, |ui| {
                                ui.horizontal(|ui| {
                                    ui.label(RichText::new("Grand Total:").strong().size(16.0));
                                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                        ui.label(RichText::new(format!("₹ {:.2}", bill.grand_total)).size(22.0).strong().color(tokens.primary));
                                    });
                                });
                            });
                        } else {
                            ui.label(RichText::new("Click 'Extract Bill Data' to automatically parse vendor, dates, line items, and totals.").color(tokens.text_muted));
                        }
                    });
                });
            });
        });
    }
}
