use egui::{Color32, RichText, Ui, Vec2};
use nikibill_core::*;
use nikibill_db::Database;
use nikibill_hardware::{format_voucher_receipt, receipt_preview_text, PrinterSpooler, ThermalWidth};

use crate::theme::{card_frame, status_badge, sunken_frame, ThemeTokens};

pub struct BillingScreen {
    pub filter_type: Option<VoucherType>,
    pub selected_voucher_id: Option<String>,
    pub status_message: Option<String>,
    pub view_receipt_voucher: Option<Voucher>,
}

impl Default for BillingScreen {
    fn default() -> Self {
        Self {
            filter_type: None,
            selected_voucher_id: None,
            status_message: None,
            view_receipt_voucher: None,
        }
    }
}

impl BillingScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database) {
        let tokens = ThemeTokens::default();

        ui.vertical(|ui| {
            // Header & Filter Card
            ui.horizontal(|ui| {
                ui.heading(RichText::new("📄 Tax Invoices & Vouchers Directory").color(tokens.text_primary));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if let Some(msg) = &self.status_message {
                        ui.label(RichText::new(msg).color(tokens.primary).strong());
                    }
                });
            });

            ui.add_space(6.0);

            // Filter Chips Card
            card_frame(&tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    ui.label(RichText::new("Filter Category:").strong().color(tokens.text_primary));
                    ui.selectable_value(&mut self.filter_type, None, "All Vouchers");
                    ui.selectable_value(&mut self.filter_type, Some(VoucherType::SalesTaxInvoice), "Sales Invoices");
                    ui.selectable_value(&mut self.filter_type, Some(VoucherType::Estimate), "Estimates / Quotes");
                    ui.selectable_value(&mut self.filter_type, Some(VoucherType::CreditNote), "Credit Notes (Returns)");
                    ui.selectable_value(&mut self.filter_type, Some(VoucherType::DebitNote), "Debit Notes");
                    ui.selectable_value(&mut self.filter_type, Some(VoucherType::PurchaseBill), "Purchase Bills");
                });
            });

            ui.add_space(8.0);

            let vouchers = db.list_vouchers(self.filter_type, 100).unwrap_or_default();

            // Vouchers Grid Card
            card_frame(&tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                egui::ScrollArea::vertical().max_height(ui.available_height() - 20.0).show(ui, |ui| {
                    egui::Grid::new("vouchers_grid")
                        .striped(true)
                        .min_col_width(80.0)
                        .spacing(Vec2::new(12.0, 8.0))
                        .show(ui, |ui| {
                            ui.label(RichText::new("Voucher No").strong().color(tokens.text_muted));
                            ui.label(RichText::new("Type").strong().color(tokens.text_muted));
                            ui.label(RichText::new("Date").strong().color(tokens.text_muted));
                            ui.label(RichText::new("Party / Client").strong().color(tokens.text_primary));
                            ui.label(RichText::new("Mode").strong().color(tokens.text_muted));
                            ui.label(RichText::new("Grand Total ₹").strong().color(tokens.text_primary));
                            ui.label(RichText::new("Status").strong().color(tokens.text_muted));
                            ui.label(RichText::new("Actions").strong().color(tokens.text_muted));
                            ui.end_row();

                            let mut convert_id = None;
                            let mut view_id = None;

                            for v in &vouchers {
                                ui.label(RichText::new(&v.voucher_number).monospace().strong().color(tokens.accent_cyan));
                                ui.label(RichText::new(v.voucher_type.to_string()).size(12.0));
                                ui.label(v.voucher_date.format("%d-%m-%Y").to_string());

                                let party_display = if let Some(pid) = &v.party_id {
                                    if let Ok(Some(p)) = db.get_party(pid) {
                                        p.name
                                    } else {
                                        "Counter Customer".to_string()
                                    }
                                } else {
                                    "Walk-in Cash Customer".to_string()
                                };
                                ui.label(RichText::new(party_display).strong());

                                ui.label(v.payment_mode.to_string());
                                ui.label(RichText::new(format!("₹ {:.2}", v.grand_total)).strong().color(tokens.primary));

                                let (bg, fg) = match v.status {
                                    VoucherStatus::Finalized | VoucherStatus::Paid => (tokens.primary.linear_multiply(0.2), tokens.primary),
                                    VoucherStatus::Draft => (tokens.warning_amber.linear_multiply(0.2), tokens.warning_amber),
                                    VoucherStatus::Converted => (tokens.accent_indigo.linear_multiply(0.2), tokens.accent_indigo),
                                    VoucherStatus::Cancelled => (tokens.danger_rose.linear_multiply(0.2), tokens.danger_rose),
                                    _ => (tokens.bg_card_secondary, tokens.text_muted),
                                };
                                status_badge(ui, &v.status.to_string(), bg, fg);

                                ui.horizontal(|ui| {
                                    if ui.button("🖨 View / Print").clicked() {
                                        view_id = Some(v.id.clone());
                                    }
                                    if v.voucher_type == VoucherType::Estimate && v.status != VoucherStatus::Converted {
                                        if ui.add(
                                            egui::Button::new(RichText::new("⚡ Convert to Bill").color(Color32::WHITE))
                                                .fill(tokens.primary),
                                        ).clicked() {
                                            convert_id = Some(v.id.clone());
                                        }
                                    }
                                });
                                ui.end_row();
                            }

                            if let Some(id) = convert_id {
                                match db.convert_estimate_to_invoice(&id) {
                                    Ok(inv) => {
                                        self.status_message = Some(format!("Converted Estimate to Invoice {}", inv.voucher_number));
                                    }
                                    Err(e) => {
                                        self.status_message = Some(format!("Failed to convert: {}", e));
                                    }
                                }
                            }

                            if let Some(id) = view_id {
                                if let Ok(Some(v)) = db.get_voucher(&id) {
                                    self.view_receipt_voucher = Some(v);
                                }
                            }
                        });
                });
            });
        });

        // View/Print Modal
        let mut close_view = false;
        let mut dispatch_print = false;
        if let Some(v) = &self.view_receipt_voucher {
            let company = db.get_company_profile().unwrap_or_default();
            let preview = receipt_preview_text(v, &company, ThermalWidth::Mm80);

            egui::Window::new(format!("Voucher View: {}", v.voucher_number))
                .collapsible(false)
                .resizable(true)
                .default_size([460.0, 520.0])
                .show(ui.ctx(), |ui| {
                    sunken_frame(&tokens).show(ui, |ui| {
                        egui::ScrollArea::vertical().max_height(400.0).show(ui, |ui| {
                            ui.label(RichText::new(&preview).monospace().size(11.5).color(tokens.text_primary));
                        });
                    });

                    ui.add_space(8.0);
                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.add(
                            egui::Button::new(
                                RichText::new("🖨 Dispatch ESC/POS Print")
                                    .strong()
                                    .color(Color32::WHITE),
                            )
                            .fill(tokens.primary),
                        ).clicked() {
                            dispatch_print = true;
                        }
                        if ui.button("Close").clicked() {
                            close_view = true;
                        }
                    });
                });

            if dispatch_print {
                let raw = format_voucher_receipt(v, &company, ThermalWidth::Mm80);
                let _ = PrinterSpooler::print_raw("TEST", &raw);
                self.status_message = Some(format!("Dispatched {} to printer spooler", v.voucher_number));
            }
        }
        if close_view {
            self.view_receipt_voucher = None;
        }
    }
}
