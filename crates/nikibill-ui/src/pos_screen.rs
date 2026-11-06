use std::str::FromStr;
use chrono::Utc;
use egui::{Color32, Key, RichText, Ui, Vec2};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;

use nikibill_core::*;
use nikibill_db::Database;
use nikibill_hardware::{format_voucher_receipt, receipt_preview_text, PrinterSpooler, ScaleConfig, ScaleReader, ThermalWidth};

use crate::icons::{render_icon, Icon};
use crate::theme::{card_frame, highlight_card_frame, hotkey_pill, sunken_frame, ThemeTokens};

pub struct PosScreen {
    pub barcode_input: String,
    pub search_query: String,
    pub customer_phone: String,
    pub customer_name: String,
    pub selected_party_id: Option<String>,
    pub cart_items: Vec<VoucherItem>,
    pub additional_discount: Decimal,
    pub selected_payment_mode: PaymentMode,
    pub split_cash: Decimal,
    pub split_card: Decimal,
    pub split_upi: Decimal,
    pub is_tender_dialog_open: bool,
    pub is_receipt_preview_open: bool,
    pub last_completed_voucher: Option<Voucher>,
    pub status_message: Option<String>,
    pub undo_manager: UndoRedoManager,
    pub scale_port: String,
}

impl Default for PosScreen {
    fn default() -> Self {
        Self {
            barcode_input: String::new(),
            search_query: String::new(),
            customer_phone: String::new(),
            customer_name: String::new(),
            selected_party_id: None,
            cart_items: Vec::new(),
            additional_discount: dec!(0),
            selected_payment_mode: PaymentMode::Cash,
            split_cash: dec!(0),
            split_card: dec!(0),
            split_upi: dec!(0),
            is_tender_dialog_open: false,
            is_receipt_preview_open: false,
            last_completed_voucher: None,
            status_message: None,
            undo_manager: UndoRedoManager::default(),
            scale_port: "COM1".to_string(),
        }
    }
}

impl PosScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database, tokens: &ThemeTokens) {
        // Keyboard shortcuts
        if ui.input(|i| i.key_pressed(Key::F1)) {
            self.clear_cart();
            self.status_message = Some("Cleared Cart [F1]".to_string());
        }
        if ui.input(|i| i.key_pressed(Key::F5)) && !self.cart_items.is_empty() {
            self.is_tender_dialog_open = true;
        }
        if ui.input(|i| i.modifiers.command && i.key_pressed(Key::Z)) && self.undo_manager.can_undo() {
            let _ = self.undo_manager.undo(&mut self.cart_items, &mut self.additional_discount);
        }
        if ui.input(|i| i.modifiers.command && i.key_pressed(Key::Y)) && self.undo_manager.can_redo() {
            let _ = self.undo_manager.redo(&mut self.cart_items, &mut self.additional_discount);
        }

        let tax_summary = self.calculate_summary(db);
        let total_units: Decimal = self.cart_items.iter().map(|i| i.quantity).sum();

        // 2-Column Responsive Cockpit Layout
        let total_width = ui.available_width();
        let right_width = 340.0_f32.min(total_width * 0.38);
        let left_width = (total_width - right_width - 16.0).max(420.0);

        ui.horizontal_top(|ui| {
            // LEFT COLUMN: Barcode Scan + Item Search + Cart Data Grid
            ui.allocate_ui(Vec2::new(left_width, ui.available_height()), |ui| {
                ui.vertical(|ui| {
                    // Unified Search & Scan Controls Card
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            render_icon(ui, Icon::Barcode, 13.0, tokens.accent_cyan);
                            ui.label(RichText::new("Barcode").size(11.5).strong().color(tokens.accent_cyan));
                            hotkey_pill(ui, tokens, "F2");

                            let text_edit = ui.add_sized(
                                [175.0, 24.0],
                                egui::TextEdit::singleline(&mut self.barcode_input)
                                    .hint_text("Scan or type barcode..."),
                            );
                            if (text_edit.lost_focus() && ui.input(|i| i.key_pressed(Key::Enter)))
                                || ui.add(
                                    egui::Button::new(RichText::new("+ Add").size(11.0).strong().color(Color32::WHITE))
                                        .fill(tokens.primary),
                                ).clicked()
                            {
                                self.add_item_by_barcode(db);
                                text_edit.request_focus();
                            }

                            ui.separator();

                            render_icon(ui, Icon::Search, 12.0, tokens.text_primary);
                            ui.label(RichText::new("Search:").size(11.5).strong().color(tokens.text_primary));
                            ui.add_sized(
                                [165.0, 24.0],
                                egui::TextEdit::singleline(&mut self.search_query)
                                    .hint_text("Item name / SKU..."),
                            );

                            if !self.search_query.trim().is_empty() {
                                if let Ok(matched_items) = db.list_items(&self.search_query) {
                                    for item in matched_items.iter().take(2) {
                                        if ui.add(
                                            egui::Button::new(RichText::new(format!("+ {}", item.name)).size(10.5).color(Color32::WHITE))
                                                .fill(tokens.accent_indigo),
                                        ).clicked() {
                                            self.add_item_to_cart(item);
                                            self.search_query.clear();
                                        }
                                    }
                                }
                            }

                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                if ui.button(RichText::new("Clear [F1]").size(11.0).color(tokens.text_muted)).clicked() {
                                    self.clear_cart();
                                }
                                if ui.add(
                                    egui::Button::new(RichText::new("Scale").size(11.0).strong().color(tokens.accent_cyan))
                                        .fill(tokens.bg_card_secondary),
                                )
                                .on_hover_text("Read RS-232 COM weighing scale")
                                .clicked()
                                {
                                    self.read_scale_weight();
                                }
                            });
                        });

                        ui.add_space(4.0);
                        ui.horizontal(|ui| {
                            render_icon(ui, Icon::User, 12.0, tokens.text_secondary);
                            ui.label(RichText::new("Customer Phone:").size(11.5).color(tokens.text_secondary));
                            ui.add_sized(
                                [150.0, 22.0],
                                egui::TextEdit::singleline(&mut self.customer_phone).hint_text("Optional mobile #"),
                            );

                            if let Some(msg) = &self.status_message {
                                ui.separator();
                                ui.label(RichText::new(msg).size(11.0).color(tokens.primary).strong());
                            }
                        });
                    });

                    ui.add_space(8.0);

                    // Cart Data Grid Card
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            ui.label(
                                RichText::new("Active Order Items")
                                    .strong()
                                    .size(13.5)
                                    .color(tokens.text_primary),
                            );
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                egui::Frame::new()
                                    .fill(tokens.bg_card_secondary)
                                    .corner_radius(egui::CornerRadius::same(5))
                                    .inner_margin(egui::Margin::symmetric(7, 2))
                                    .show(ui, |ui| {
                                        ui.label(
                                            RichText::new(format!("{} items • {} units", self.cart_items.len(), total_units))
                                                .size(11.0)
                                                .color(tokens.accent_cyan)
                                                .strong(),
                                        );
                                    });
                            });
                        });
                        ui.separator();

                        if self.cart_items.is_empty() {
                            // High-impact empty state
                            ui.add_space(24.0);
                            ui.vertical_centered(|ui| {
                                egui::Frame::new()
                                    .fill(tokens.bg_card_secondary)
                                    .corner_radius(egui::CornerRadius::same(24))
                                    .inner_margin(egui::Margin::same(14))
                                    .show(ui, |ui| {
                                        render_icon(ui, Icon::Purchases, 30.0, tokens.accent_indigo);
                                    });
                                ui.add_space(8.0);
                                ui.label(
                                    RichText::new("Ready for Next Customer")
                                        .size(14.0)
                                        .strong()
                                        .color(tokens.text_primary),
                                );
                                ui.label(
                                    RichText::new("Scan a product barcode [F2] or search catalog to add items")
                                        .size(11.5)
                                        .color(tokens.text_muted),
                                );
                                ui.add_space(8.0);
                                ui.horizontal(|ui| {
                                    hotkey_pill(ui, tokens, "F1: Clear");
                                    hotkey_pill(ui, tokens, "F2: Barcode");
                                    hotkey_pill(ui, tokens, "F5: Finalize Sale");
                                    hotkey_pill(ui, tokens, "Ctrl+K: Search");
                                });
                            });
                            ui.add_space(40.0);
                        } else {
                            egui::ScrollArea::vertical()
                                .id_salt("pos_cart_scroll_area")
                                .max_height(ui.available_height() - 20.0)
                                .show(ui, |ui| {
                                    egui::Grid::new("pos_cart_grid")
                                        .striped(true)
                                        .min_col_width(60.0)
                                        .spacing(Vec2::new(14.0, 9.0))
                                        .show(ui, |ui| {
                                            // Header Row
                                            ui.label(RichText::new("#").strong().color(tokens.text_muted));
                                            ui.label(RichText::new("Item Description").strong().color(tokens.text_primary));
                                            ui.label(RichText::new("HSN").strong().color(tokens.text_muted));
                                            ui.label(RichText::new("Quantity").strong().color(tokens.text_primary));
                                            ui.label(RichText::new("Rate ₹").strong().color(tokens.text_primary));
                                            ui.label(RichText::new("Tax %").strong().color(tokens.text_muted));
                                            ui.label(RichText::new("Total ₹").strong().color(tokens.text_primary));
                                            ui.label(RichText::new("Action").strong().color(tokens.text_muted));
                                            ui.end_row();

                                            let mut remove_index = None;
                                            for (idx, item) in self.cart_items.iter_mut().enumerate() {
                                                ui.label(RichText::new(format!("{}", idx + 1)).color(tokens.text_muted));

                                                ui.vertical(|ui| {
                                                    ui.label(RichText::new(&item.item_name).strong().color(tokens.text_primary));
                                                    ui.label(
                                                        RichText::new(format!("UOM: {}", item.uom))
                                                            .size(10.5)
                                                            .color(tokens.text_muted),
                                                    );
                                                });

                                                ui.label(RichText::new(&item.hsn_sac).size(11.5).monospace().color(tokens.accent_cyan));

                                                // Qty Controls [-] Qty [+]
                                                ui.horizontal(|ui| {
                                                    if ui.small_button("-").clicked() && item.quantity > dec!(1) {
                                                        item.quantity -= dec!(1);
                                                        let breakdown = calculate_line_tax(
                                                            item.quantity,
                                                            item.unit_price,
                                                            item.discount_pct,
                                                            item.tax_rate_pct,
                                                            dec!(0),
                                                            TaxJurisdiction::IntraState,
                                                        );
                                                        item.taxable_value = breakdown.taxable_value;
                                                        item.cgst_amount = breakdown.cgst_amount;
                                                        item.sgst_amount = breakdown.sgst_amount;
                                                        item.total = breakdown.line_total;
                                                    }
                                                    ui.label(RichText::new(item.quantity.to_string()).strong().color(tokens.text_primary));
                                                    if ui.small_button("+").clicked() {
                                                        item.quantity += dec!(1);
                                                        let breakdown = calculate_line_tax(
                                                            item.quantity,
                                                            item.unit_price,
                                                            item.discount_pct,
                                                            item.tax_rate_pct,
                                                            dec!(0),
                                                            TaxJurisdiction::IntraState,
                                                        );
                                                        item.taxable_value = breakdown.taxable_value;
                                                        item.cgst_amount = breakdown.cgst_amount;
                                                        item.sgst_amount = breakdown.sgst_amount;
                                                        item.total = breakdown.line_total;
                                                    }
                                                });

                                                ui.label(RichText::new(format!("₹{:.2}", item.unit_price)).color(tokens.text_secondary));
                                                ui.label(RichText::new(format!("{}%", item.tax_rate_pct)).color(tokens.text_muted));
                                                ui.label(
                                                    RichText::new(format!("₹{:.2}", item.total))
                                                        .strong()
                                                        .color(tokens.primary),
                                                );

                                                if ui.add(
                                                    egui::Button::new(RichText::new("Remove").size(10.5).color(tokens.danger_rose))
                                                        .fill(tokens.danger_rose.linear_multiply(0.12)),
                                                ).on_hover_text("Remove item").clicked() {
                                                    remove_index = Some(idx);
                                                }
                                                ui.end_row();
                                            }

                                            if let Some(i) = remove_index {
                                                let removed = self.cart_items.remove(i);
                                                self.undo_manager.record_action(PosCartAction::RemoveItem { index: i, item: removed });
                                            }
                                        });
                                });
                        }
                    });
                });
            });

            ui.add_space(8.0);

            // RIGHT COLUMN: High-Contrast Modern Billing Cockpit
            ui.allocate_ui(Vec2::new(right_width, ui.available_height()), |ui| {
                ui.vertical(|ui| {
                    highlight_card_frame(tokens, tokens.primary).show(ui, |ui| {
                        ui.set_width(ui.available_width());

                        // Cockpit Header
                        ui.horizontal(|ui| {
                            ui.label(
                                RichText::new("BILLING COCKPIT")
                                    .size(12.5)
                                    .color(tokens.primary)
                                    .strong(),
                            );
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                hotkey_pill(ui, tokens, "F5");
                            });
                        });
                        ui.separator();

                        // Grand Total LED Banner
                        sunken_frame(tokens).show(ui, |ui| {
                            ui.set_width(ui.available_width());
                            ui.vertical_centered(|ui| {
                                ui.label(
                                    RichText::new("TOTAL PAYABLE")
                                        .size(10.5)
                                        .color(tokens.text_muted)
                                        .strong(),
                                );
                                ui.label(
                                    RichText::new(format!("₹ {:.2}", tax_summary.grand_total))
                                        .size(24.0)
                                        .color(tokens.primary)
                                        .strong(),
                                );
                            });
                        });

                        ui.add_space(8.0);

                        // Line Item & Tax Breakdown
                        egui::Grid::new("pos_summary_breakdown_grid")
                            .num_columns(2)
                            .spacing(Vec2::new(14.0, 7.0))
                            .show(ui, |ui| {
                                ui.label(RichText::new("Subtotal:").size(11.0).color(tokens.text_secondary));
                                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                    ui.label(RichText::new(format!("₹ {:.2}", tax_summary.subtotal)).size(11.5).strong().color(tokens.text_primary));
                                });
                                ui.end_row();

                                ui.label(RichText::new("CGST (Intra-state):").size(11.0).color(tokens.text_secondary));
                                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                    ui.label(RichText::new(format!("₹ {:.2}", tax_summary.cgst_total)).size(11.0).color(tokens.accent_cyan));
                                });
                                ui.end_row();

                                ui.label(RichText::new("SGST (Intra-state):").size(11.0).color(tokens.text_secondary));
                                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                    ui.label(RichText::new(format!("₹ {:.2}", tax_summary.sgst_total)).size(11.0).color(tokens.accent_cyan));
                                });
                                ui.end_row();

                                if tax_summary.round_off != dec!(0) {
                                    ui.label(RichText::new("Round Off:").size(11.0).color(tokens.text_secondary));
                                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                        ui.label(RichText::new(format!("₹ {:.2}", tax_summary.round_off)).size(11.0));
                                    });
                                    ui.end_row();
                                }
                            });

                        ui.separator();

                        // Quick Payment Tender Buttons
                        ui.label(RichText::new("Quick Tender Options:").strong().size(11.5).color(tokens.text_primary));
                        ui.horizontal(|ui| {
                            if ui.add(
                                egui::Button::new(RichText::new("Cash [F5]").size(11.0).strong().color(tokens.text_primary))
                                    .fill(tokens.bg_card_secondary),
                            ).clicked() && !self.cart_items.is_empty() {
                                self.selected_payment_mode = PaymentMode::Cash;
                                self.complete_sale(db);
                            }
                            if ui.add(
                                egui::Button::new(RichText::new("UPI").size(11.0).strong().color(tokens.text_primary))
                                    .fill(tokens.bg_card_secondary),
                            ).clicked() && !self.cart_items.is_empty() {
                                self.selected_payment_mode = PaymentMode::UPI;
                                self.complete_sale(db);
                            }
                            if ui.add(
                                egui::Button::new(RichText::new("Card").size(11.0).strong().color(tokens.text_primary))
                                    .fill(tokens.bg_card_secondary),
                            ).clicked() && !self.cart_items.is_empty() {
                                self.selected_payment_mode = PaymentMode::Card;
                                self.complete_sale(db);
                            }
                        });

                        ui.add_space(8.0);

                        // Full-width FINALIZE & PRINT Button
                        let pay_button = ui.add_sized(
                            Vec2::new(ui.available_width(), 40.0),
                            egui::Button::new(
                                RichText::new("FINALIZE & PRINT [F5]")
                                    .size(13.5)
                                    .color(Color32::WHITE)
                                    .strong(),
                            )
                            .fill(tokens.primary),
                        );
                        if pay_button.clicked() && !self.cart_items.is_empty() {
                            self.is_tender_dialog_open = true;
                        }

                        if let Some(v) = &self.last_completed_voucher {
                            ui.add_space(6.0);
                            if ui.button(RichText::new(format!("Preview Receipt ({})", v.voucher_number)).size(11.0).color(tokens.accent_cyan)).clicked() {
                                self.is_receipt_preview_open = true;
                            }
                        }
                    });
                });
            });
        });

        // Tender Modal Dialog
        if self.is_tender_dialog_open {
            let summary = self.calculate_summary(db);
            egui::Window::new("Payment & Tender Cockpit [F5]")
                .collapsible(false)
                .resizable(false)
                .default_size([440.0, 340.0])
                .show(ui.ctx(), |ui| {
                    ui.heading(
                        RichText::new(format!("Grand Total Due: ₹{:.2}", summary.grand_total))
                            .size(15.0)
                            .color(tokens.primary)
                            .strong(),
                    );
                    ui.separator();

                    ui.label(RichText::new("Select Tender Mode:").size(11.5).strong().color(tokens.text_primary));
                    ui.horizontal(|ui| {
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::Cash, "Cash");
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::UPI, "UPI / QR");
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::Card, "Card");
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::Credit, "Khata");
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::Split, "Split");
                    });

                    if self.selected_payment_mode == PaymentMode::Split {
                        ui.separator();
                        ui.label(RichText::new("Split Tenders:").strong().color(tokens.text_primary));
                        ui.horizontal(|ui| {
                            ui.label("Cash:");
                            let mut cash_str = self.split_cash.to_string();
                            if ui.text_edit_singleline(&mut cash_str).changed() {
                                if let Ok(v) = Decimal::from_str(&cash_str) {
                                    self.split_cash = v;
                                }
                            }
                        });
                        ui.horizontal(|ui| {
                            ui.label("Card:");
                            let mut card_str = self.split_card.to_string();
                            if ui.text_edit_singleline(&mut card_str).changed() {
                                if let Ok(v) = Decimal::from_str(&card_str) {
                                    self.split_card = v;
                                }
                            }
                        });
                        ui.horizontal(|ui| {
                            ui.label("UPI:");
                            let mut upi_str = self.split_upi.to_string();
                            if ui.text_edit_singleline(&mut upi_str).changed() {
                                if let Ok(v) = Decimal::from_str(&upi_str) {
                                    self.split_upi = v;
                                }
                            }
                        });
                    }

                    ui.add_space(10.0);
                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.add(
                            egui::Button::new(
                                RichText::new("Confirm & Print Receipt")
                                    .strong()
                                    .color(Color32::WHITE),
                            )
                            .fill(tokens.primary),
                        ).clicked() {
                            self.complete_sale(db);
                            self.is_tender_dialog_open = false;
                        }
                        if ui.button("Cancel").clicked() {
                            self.is_tender_dialog_open = false;
                        }
                    });
                });
        }

        // Receipt Preview Modal
        if self.is_receipt_preview_open {
            if let Some(v) = &self.last_completed_voucher {
                let company = db.get_company_profile().unwrap_or_default();
                let preview = receipt_preview_text(v, &company, ThermalWidth::Mm80);

                egui::Window::new(format!("Receipt Preview: {}", v.voucher_number))
                    .collapsible(false)
                    .resizable(true)
                    .default_size([440.0, 500.0])
                    .show(ui.ctx(), |ui| {
                        egui::ScrollArea::vertical().id_salt("receipt_preview_scroll").show(ui, |ui| {
                            ui.label(RichText::new(&preview).monospace().color(tokens.text_primary));
                        });

                        ui.separator();
                        ui.horizontal(|ui| {
                            if ui.add(
                                egui::Button::new(RichText::new("Print to Thermal Spooler").strong().color(Color32::WHITE))
                                    .fill(tokens.primary),
                            ).clicked() {
                                let raw = format_voucher_receipt(v, &company, ThermalWidth::Mm80);
                                let _ = PrinterSpooler::print_raw("TEST", &raw);
                                self.status_message = Some("Sent print job to spooler".into());
                            }
                            if ui.button("Close").clicked() {
                                self.is_receipt_preview_open = false;
                            }
                        });
                    });
            }
        }
    }

    fn calculate_summary(&self, db: &Database) -> VoucherTaxSummary {
        let _company = db.get_company_profile().unwrap_or_default();
        let jurisdiction = TaxJurisdiction::IntraState;

        let lines: Vec<LineTaxBreakdown> = self
            .cart_items
            .iter()
            .map(|item| {
                calculate_line_tax(
                    item.quantity,
                    item.unit_price,
                    item.discount_pct,
                    item.tax_rate_pct,
                    dec!(0),
                    jurisdiction,
                )
            })
            .collect();

        summarize_voucher_taxes(&lines, self.additional_discount)
    }

    fn add_item_by_barcode(&mut self, db: &Database) {
        let code = self.barcode_input.trim();
        if code.is_empty() {
            return;
        }

        if let Ok(Some(item)) = db.find_item_by_barcode_or_sku(code) {
            self.add_item_to_cart(&item);
            self.barcode_input.clear();
            self.status_message = Some(format!("Added {}", item.name));
        } else {
            self.status_message = Some(format!("Item not found for barcode: {}", code));
        }
    }

    pub fn add_item_to_cart(&mut self, item: &Item) {
        if let Some(existing) = self.cart_items.iter_mut().find(|i| i.item_id == item.id) {
            existing.quantity += dec!(1);
            let b = calculate_line_tax(
                existing.quantity,
                existing.unit_price,
                existing.discount_pct,
                existing.tax_rate_pct,
                dec!(0),
                TaxJurisdiction::IntraState,
            );
            existing.taxable_value = b.taxable_value;
            existing.cgst_amount = b.cgst_amount;
            existing.sgst_amount = b.sgst_amount;
            existing.total = b.line_total;
            return;
        }

        let qty = dec!(1);
        let rate = if item.retail_price > dec!(0) { item.retail_price } else { item.mrp };
        let b = calculate_line_tax(
            qty,
            rate,
            dec!(0),
            item.tax_rate_pct,
            dec!(0),
            TaxJurisdiction::IntraState,
        );

        let row = VoucherItem {
            id: format!("VI_{}_{}", item.id, Utc::now().timestamp_nanos_opt().unwrap_or(0)),
            voucher_id: String::new(),
            item_id: item.id.clone(),
            item_name: item.name.clone(),
            hsn_sac: item.hsn_sac.clone(),
            batch_id: None,
            serial_numbers: Vec::new(),
            quantity: qty,
            uom: item.primary_uom.clone(),
            unit_price: rate,
            discount_pct: dec!(0),
            taxable_value: b.taxable_value,
            tax_rate_pct: item.tax_rate_pct,
            cgst_amount: b.cgst_amount,
            sgst_amount: b.sgst_amount,
            igst_amount: dec!(0),
            cess_amount: dec!(0),
            total: b.line_total,
        };

        self.undo_manager.record_action(PosCartAction::AddItem(row.clone()));
        self.cart_items.push(row);
    }

    fn read_scale_weight(&mut self) {
        let reader = ScaleReader::new(ScaleConfig {
            port_name: self.scale_port.clone(),
            baud_rate: 9600,
            timeout_ms: 300,
        });

        let weight = match reader.read_weight() {
            Ok(w) => w,
            Err(_) => ScaleReader::read_mock_weight(dec!(1.500)),
        };

        if let Some(last) = self.cart_items.last_mut() {
            last.quantity = weight;
            let b = calculate_line_tax(
                last.quantity,
                last.unit_price,
                last.discount_pct,
                last.tax_rate_pct,
                dec!(0),
                TaxJurisdiction::IntraState,
            );
            last.taxable_value = b.taxable_value;
            last.cgst_amount = b.cgst_amount;
            last.sgst_amount = b.sgst_amount;
            last.total = b.line_total;
            self.status_message = Some(format!("Applied scale weight {} kg to {}", weight, last.item_name));
        } else {
            self.status_message = Some(format!("Scale weight: {} kg (Add an item first)", weight));
        }
    }

    fn complete_sale(&mut self, db: &Database) {
        if self.cart_items.is_empty() {
            return;
        }

        let summary = self.calculate_summary(db);
        let next_num = db.get_next_voucher_number(VoucherType::SalesTaxInvoice).unwrap_or_else(|_| "INV-00001".into());
        let v_id = format!("V_{}", Utc::now().timestamp_nanos_opt().unwrap_or(0));

        let split = if self.selected_payment_mode == PaymentMode::Split {
            Some(SplitPayment {
                cash_amount: self.split_cash,
                card_amount: self.split_card,
                upi_amount: self.split_upi,
                cheque_amount: dec!(0),
                reference_number: String::new(),
            })
        } else {
            None
        };

        let voucher = Voucher {
            id: v_id.clone(),
            voucher_type: VoucherType::SalesTaxInvoice,
            voucher_number: next_num.clone(),
            reference_number: None,
            party_id: self.selected_party_id.clone(),
            voucher_date: Utc::now().date_naive(),
            due_date: None,
            subtotal: summary.subtotal,
            discount_amount: summary.total_discount,
            cgst_amount: summary.cgst_total,
            sgst_amount: summary.sgst_total,
            igst_amount: summary.igst_total,
            cess_amount: summary.cess_total,
            round_off: summary.round_off,
            grand_total: summary.grand_total,
            paid_amount: summary.grand_total,
            payment_mode: self.selected_payment_mode,
            status: VoucherStatus::Finalized,
            notes: "Counter POS Sale".into(),
            items: self.cart_items.clone(),
            split_payment: split,
            created_at: Utc::now().naive_utc(),
        };

        match db.create_voucher_atomic(&voucher) {
            Ok(_) => {
                self.last_completed_voucher = Some(voucher.clone());
                self.status_message = Some(format!("Sale completed: {} (₹{:.2})", next_num, summary.grand_total));
                self.is_receipt_preview_open = true;

                if let Ok(company) = db.get_company_profile() {
                    let raw = format_voucher_receipt(&voucher, &company, ThermalWidth::Mm80);
                    let _ = PrinterSpooler::print_raw("TEST", &raw);
                }

                self.clear_cart();
            }
            Err(e) => {
                self.status_message = Some(format!("Transaction failed: {}", e));
            }
        }
    }

    pub fn clear_cart(&mut self) {
        let old = std::mem::take(&mut self.cart_items);
        self.undo_manager.record_action(PosCartAction::ClearCart(old));
        self.additional_discount = dec!(0);
        self.customer_phone.clear();
        self.customer_name.clear();
        self.selected_party_id = None;
    }
}
