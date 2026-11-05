use std::str::FromStr;
use chrono::Utc;
use egui::{Color32, Key, RichText, Ui, Vec2};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;

use nikibill_core::*;
use nikibill_db::Database;
use nikibill_hardware::{format_voucher_receipt, receipt_preview_text, PrinterSpooler, ScaleConfig, ScaleReader, ThermalWidth};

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
    pub fn ui(&mut self, ui: &mut Ui, db: &Database) {
        // Keyboard shortcuts
        if ui.input(|i| i.key_pressed(Key::F1)) {
            self.clear_cart();
            self.status_message = Some("Started New Bill [F1]".to_string());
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

        ui.vertical(|ui| {
            // Header Bar: Barcode scan input + Customer Phone + Weighing Scale
            ui.horizontal(|ui| {
                ui.label(RichText::new("Scan [F2]:").strong().color(Color32::from_rgb(99, 102, 241)));
                let text_edit = ui.add_sized([180.0, 26.0], egui::TextEdit::singleline(&mut self.barcode_input));
                if (text_edit.lost_focus() && ui.input(|i| i.key_pressed(Key::Enter))) || ui.button("Add").clicked() {
                    self.add_item_by_barcode(db);
                    text_edit.request_focus();
                }

                ui.separator();
                ui.label(RichText::new("Item Search:").strong());
                ui.add_sized([160.0, 26.0], egui::TextEdit::singleline(&mut self.search_query));
                if !self.search_query.trim().is_empty() {
                    if let Ok(matched_items) = db.list_items(&self.search_query) {
                        for item in matched_items.iter().take(2) {
                            if ui.button(format!("+ {}", item.name)).clicked() {
                                self.add_item_to_cart(item);
                                self.search_query.clear();
                            }
                        }
                    }
                }

                ui.separator();
                ui.label(RichText::new("Customer Phone:").strong());
                ui.add_sized([130.0, 26.0], egui::TextEdit::singleline(&mut self.customer_phone));

                ui.separator();
                if ui.button("Scale Weight").on_hover_text("Read from RS-232 COM weighing scale").clicked() {
                    self.read_scale_weight();
                }

                if ui.button("New Bill [F1]").clicked() {
                    self.clear_cart();
                }
            });

            if let Some(msg) = &self.status_message {
                ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)));
            }

            ui.separator();

            // Cart Table
            let tax_summary = self.calculate_summary(db);

            egui::ScrollArea::vertical().max_height(380.0).show(ui, |ui| {
                egui::Grid::new("pos_cart_grid")
                    .striped(true)
                    .min_col_width(70.0)
                    .spacing(Vec2::new(12.0, 6.0))
                    .show(ui, |ui| {
                        ui.label(RichText::new("#").strong());
                        ui.label(RichText::new("Item Name").strong());
                        ui.label(RichText::new("HSN").strong());
                        ui.label(RichText::new("Qty").strong());
                        ui.label(RichText::new("Rate").strong());
                        ui.label(RichText::new("Tax %").strong());
                        ui.label(RichText::new("Total").strong());
                        ui.label(RichText::new("Action").strong());
                        ui.end_row();

                        let mut remove_index = None;
                        for (idx, item) in self.cart_items.iter_mut().enumerate() {
                            ui.label(format!("{}", idx + 1));
                            ui.label(&item.item_name);
                            ui.label(&item.hsn_sac);

                            // Qty controls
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
                                ui.label(item.quantity.to_string());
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

                            ui.label(format!("₹{:.2}", item.unit_price));
                            ui.label(format!("{}%", item.tax_rate_pct));
                            ui.label(RichText::new(format!("₹{:.2}", item.total)).strong());

                            if ui.button("Del").clicked() {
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

            ui.separator();

            // Checkout Footer
            ui.horizontal(|ui| {
                ui.vertical(|ui| {
                    ui.label(format!("Subtotal: ₹{:.2}", tax_summary.subtotal));
                    ui.label(format!("CGST: ₹{:.2} | SGST: ₹{:.2} | IGST: ₹{:.2}", tax_summary.cgst_total, tax_summary.sgst_total, tax_summary.igst_total));
                    if tax_summary.round_off != dec!(0) {
                        ui.label(format!("Round Off: ₹{:.2}", tax_summary.round_off));
                    }
                    ui.label(
                        RichText::new(format!("Grand Total: ₹{:.2}", tax_summary.grand_total))
                            .size(26.0)
                            .color(Color32::from_rgb(16, 185, 129))
                            .strong(),
                    );
                });

                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui.add_sized(
                        [180.0, 48.0],
                        egui::Button::new(
                            RichText::new("PAY & PRINT [F5]")
                                .size(18.0)
                                .color(Color32::WHITE)
                                .strong(),
                        ).fill(Color32::from_rgb(16, 185, 129)),
                    )
                    .clicked()
                    {
                        if !self.cart_items.is_empty() {
                            self.is_tender_dialog_open = true;
                        }
                    }

                    if ui.button("Quick Cash Sale").clicked() && !self.cart_items.is_empty() {
                        self.selected_payment_mode = PaymentMode::Cash;
                        self.complete_sale(db);
                    }
                });
            });
        });

        // Tender Modal Dialog
        if self.is_tender_dialog_open {
            let summary = self.calculate_summary(db);
            egui::Window::new("Payment & Tender [F5]")
                .collapsible(false)
                .resizable(false)
                .default_size([400.0, 300.0])
                .show(ui.ctx(), |ui| {
                    ui.heading(format!("Total Due: ₹{:.2}", summary.grand_total));
                    ui.separator();

                    ui.label("Select Payment Mode:");
                    ui.horizontal(|ui| {
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::Cash, "Cash");
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::UPI, "UPI / QR");
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::Card, "Card");
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::Credit, "Credit (Khata)");
                        ui.selectable_value(&mut self.selected_payment_mode, PaymentMode::Split, "Split Tender");
                    });

                    if self.selected_payment_mode == PaymentMode::Split {
                        ui.separator();
                        ui.label("Split Amounts:");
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

                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.button(RichText::new("Confirm & Print Bill").strong().color(Color32::WHITE)).clicked() {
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

                egui::Window::new(format!("Thermal Receipt: {}", v.voucher_number))
                    .collapsible(false)
                    .resizable(true)
                    .default_size([440.0, 500.0])
                    .show(ui.ctx(), |ui| {
                        egui::ScrollArea::vertical().show(ui, |ui| {
                            ui.label(RichText::new(&preview).monospace());
                        });

                        ui.separator();
                        ui.horizontal(|ui| {
                            if ui.button("Print to Thermal Spooler").clicked() {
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
        // If already in cart, increment quantity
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

        // Try reading serial port, or fallback to simulated scale reading (1.250 kg)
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

                // Dispatch ESC/POS print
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
