use egui::{Color32, RichText, Ui};
use nikibill_core::*;
use nikibill_db::Database;
use nikibill_hardware::{format_voucher_receipt, receipt_preview_text, PrinterSpooler, ThermalWidth};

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
        ui.vertical(|ui| {
            ui.horizontal(|ui| {
                ui.heading("Invoices & Vouchers Directory");
                ui.separator();

                ui.label("Filter:");
                ui.selectable_value(&mut self.filter_type, None, "All");
                ui.selectable_value(&mut self.filter_type, Some(VoucherType::SalesTaxInvoice), "Sales Tax Invoices");
                ui.selectable_value(&mut self.filter_type, Some(VoucherType::Estimate), "Estimates / Quotations");
                ui.selectable_value(&mut self.filter_type, Some(VoucherType::CreditNote), "Credit Notes (Returns)");
                ui.selectable_value(&mut self.filter_type, Some(VoucherType::DebitNote), "Debit Notes");
                ui.selectable_value(&mut self.filter_type, Some(VoucherType::PurchaseBill), "Purchase Bills");
            });

            if let Some(msg) = &self.status_message {
                ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)));
            }

            ui.separator();

            let vouchers = db.list_vouchers(self.filter_type, 100).unwrap_or_default();

            egui::ScrollArea::vertical().max_height(480.0).show(ui, |ui| {
                egui::Grid::new("vouchers_grid")
                    .striped(true)
                    .min_col_width(80.0)
                    .spacing([12.0, 6.0])
                    .show(ui, |ui| {
                        ui.label(RichText::new("Voucher No").strong());
                        ui.label(RichText::new("Type").strong());
                        ui.label(RichText::new("Date").strong());
                        ui.label(RichText::new("Party").strong());
                        ui.label(RichText::new("Payment").strong());
                        ui.label(RichText::new("Grand Total").strong());
                        ui.label(RichText::new("Status").strong());
                        ui.label(RichText::new("Actions").strong());
                        ui.end_row();

                        let mut convert_id = None;
                        let mut view_id = None;

                        for v in &vouchers {
                            ui.label(RichText::new(&v.voucher_number).strong());
                            ui.label(v.voucher_type.to_string());
                            ui.label(v.voucher_date.format("%d-%m-%Y").to_string());

                            let party_display = if let Some(pid) = &v.party_id {
                                if let Ok(Some(p)) = db.get_party(pid) {
                                    p.name
                                } else {
                                    "Counter Customer".to_string()
                                }
                            } else {
                                "Walk-in Customer".to_string()
                            };
                            ui.label(party_display);

                            ui.label(v.payment_mode.to_string());
                            ui.label(RichText::new(format!("₹{:.2}", v.grand_total)).strong());

                            let status_color = match v.status {
                                VoucherStatus::Finalized | VoucherStatus::Paid => Color32::from_rgb(16, 185, 129),
                                VoucherStatus::Draft => Color32::from_rgb(245, 158, 11),
                                VoucherStatus::Converted => Color32::from_rgb(99, 102, 241),
                                VoucherStatus::Cancelled => Color32::from_rgb(244, 63, 94),
                                _ => Color32::GRAY,
                            };
                            ui.label(RichText::new(v.status.to_string()).color(status_color));

                            ui.horizontal(|ui| {
                                if ui.small_button("View / Print").clicked() {
                                    view_id = Some(v.id.clone());
                                }
                                if v.voucher_type == VoucherType::Estimate && v.status != VoucherStatus::Converted {
                                    if ui.small_button("Convert to Invoice").clicked() {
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

        // View/Print Modal
        let mut close_view = false;
        let mut dispatch_print = false;
        if let Some(v) = &self.view_receipt_voucher {
            let company = db.get_company_profile().unwrap_or_default();
            let preview = receipt_preview_text(v, &company, ThermalWidth::Mm80);

            egui::Window::new(format!("Voucher View: {}", v.voucher_number))
                .collapsible(false)
                .resizable(true)
                .default_size([440.0, 500.0])
                .show(ui.ctx(), |ui| {
                    egui::ScrollArea::vertical().show(ui, |ui| {
                        ui.label(RichText::new(&preview).monospace());
                    });

                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.button("Dispatch ESC/POS Print").clicked() {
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
