use chrono::{Datelike, Utc};
use egui::{Color32, RichText, Ui, Vec2};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use std::str::FromStr;

use nikibill_core::*;
use nikibill_db::Database;

use crate::theme::{card_frame, status_badge, ThemeTokens};

pub struct PurchasesScreen {
    pub is_add_expense_open: bool,
    pub status_message: Option<String>,

    pub exp_category: String,
    pub exp_amount: String,
    pub exp_notes: String,
    pub exp_payment_mode: PaymentMode,
}

impl Default for PurchasesScreen {
    fn default() -> Self {
        Self {
            is_add_expense_open: false,
            status_message: None,
            exp_category: "Utilities".to_string(),
            exp_amount: "500.00".to_string(),
            exp_notes: "Electricity / Water / Internet".to_string(),
            exp_payment_mode: PaymentMode::UPI,
        }
    }
}

impl PurchasesScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database, tokens: &ThemeTokens) {
        ui.vertical(|ui| {
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new("Purchase Invoices & Expense Operations")
                        .size(15.0)
                        .color(tokens.text_primary)
                        .strong(),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui.add(
                        egui::Button::new(RichText::new("+ Record Operational Expense").size(11.5).strong().color(Color32::WHITE))
                            .fill(tokens.primary),
                    ).clicked() {
                        self.is_add_expense_open = true;
                    }
                });
            });

            if let Some(msg) = &self.status_message {
                ui.add_space(4.0);
                ui.label(RichText::new(msg).color(tokens.primary).strong());
            }

            ui.add_space(8.0);

            // Two-column layout: Left: Purchase Bills, Right: Operational Expenses
            ui.columns(2, |cols| {
                // Column 1: Purchases
                cols[0].vertical(|ui| {
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Supplier Purchase Bills").strong().size(15.0).color(tokens.accent_cyan));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                status_badge(ui, "Inward Invoices", tokens.accent_cyan.linear_multiply(0.18), tokens.accent_cyan);
                            });
                        });
                        ui.separator();

                        let purchases = db.list_vouchers(Some(VoucherType::PurchaseBill), 50).unwrap_or_default();

                        egui::ScrollArea::vertical()
                            .id_salt("supplier_bills_scroll")
                            .max_height(ui.available_height() - 20.0)
                            .show(ui, |ui| {
                                egui::Grid::new("purchases_grid")
                                    .striped(true)
                                    .min_col_width(70.0)
                                    .spacing(Vec2::new(12.0, 9.0))
                                    .show(ui, |ui| {
                                        ui.label(RichText::new("Bill No").strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Date").strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Total ₹").strong().color(tokens.text_primary));
                                        ui.label(RichText::new("Payment").strong().color(tokens.text_muted));
                                        ui.end_row();

                                        for p in &purchases {
                                            ui.label(RichText::new(&p.voucher_number).monospace().strong().color(tokens.accent_cyan));
                                            ui.label(RichText::new(p.voucher_date.format("%d-%m-%Y").to_string()).color(tokens.text_secondary));
                                            ui.label(RichText::new(format!("₹ {:.2}", p.grand_total)).strong().color(tokens.primary));
                                            status_badge(ui, &p.payment_mode.to_string(), tokens.bg_card_secondary, tokens.text_secondary);
                                            ui.end_row();
                                        }
                                    });
                            });
                    });
                });

                // Column 2: Expenses
                cols[1].vertical(|ui| {
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Operational Expenses").strong().size(15.0).color(tokens.warning_amber));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                status_badge(ui, "Monthly Overheads", tokens.warning_amber.linear_multiply(0.18), tokens.warning_amber);
                            });
                        });
                        ui.separator();

                        let today = Utc::now().date_naive();
                        let start_month = today.with_day(1).unwrap_or(today);
                        let expenses = db.list_expenses(start_month, today).unwrap_or_default();

                        egui::ScrollArea::vertical()
                            .id_salt("operational_expenses_scroll")
                            .max_height(ui.available_height() - 20.0)
                            .show(ui, |ui| {
                                egui::Grid::new("expenses_grid")
                                    .striped(true)
                                    .min_col_width(70.0)
                                    .spacing(Vec2::new(12.0, 9.0))
                                    .show(ui, |ui| {
                                        ui.label(RichText::new("Voucher").strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Category").strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Amount ₹").strong().color(tokens.danger_rose));
                                        ui.label(RichText::new("Notes").strong().color(tokens.text_muted));
                                        ui.end_row();

                                        for e in &expenses {
                                            ui.label(RichText::new(&e.voucher_number).monospace().size(11.0).color(tokens.text_secondary));
                                            status_badge(ui, &e.category, tokens.warning_amber.linear_multiply(0.2), tokens.warning_amber);
                                            ui.label(RichText::new(format!("₹ {:.2}", e.amount)).color(tokens.danger_rose).strong());
                                            ui.label(RichText::new(&e.notes).color(tokens.text_secondary));
                                            ui.end_row();
                                        }
                                    });
                            });
                    });
                });
            });
        });

        // Add Expense Modal
        if self.is_add_expense_open {
            egui::Window::new("Record Operating Expense")
                .collapsible(false)
                .resizable(false)
                .default_size([420.0, 340.0])
                .show(ui.ctx(), |ui| {
                    ui.label(RichText::new("Expense Details").strong().color(tokens.primary));
                    ui.horizontal(|ui| {
                        ui.label("Category:");
                        egui::ComboBox::from_label("")
                            .selected_text(&self.exp_category)
                            .show_ui(ui, |ui| {
                                ui.selectable_value(&mut self.exp_category, "Rent".to_string(), "Rent");
                                ui.selectable_value(&mut self.exp_category, "Utilities".to_string(), "Utilities");
                                ui.selectable_value(&mut self.exp_category, "Wages".to_string(), "Wages");
                                ui.selectable_value(&mut self.exp_category, "Printing & Stationery".to_string(), "Printing & Stationery");
                                ui.selectable_value(&mut self.exp_category, "Freight & Transport".to_string(), "Freight & Transport");
                                ui.selectable_value(&mut self.exp_category, "Maintenance".to_string(), "Maintenance");
                            });
                    });

                    ui.horizontal(|ui| {
                        ui.label("Amount (₹):");
                        ui.text_edit_singleline(&mut self.exp_amount);
                    });

                    ui.horizontal(|ui| {
                        ui.label("Payment Mode:");
                        ui.selectable_value(&mut self.exp_payment_mode, PaymentMode::Cash, "Cash");
                        ui.selectable_value(&mut self.exp_payment_mode, PaymentMode::UPI, "UPI");
                        ui.selectable_value(&mut self.exp_payment_mode, PaymentMode::Card, "Bank/Card");
                    });

                    ui.horizontal(|ui| {
                        ui.label("Notes / Narration:");
                        ui.text_edit_singleline(&mut self.exp_notes);
                    });

                    ui.add_space(10.0);
                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.add(
                            egui::Button::new(RichText::new("Record Expense Voucher").size(11.5).strong().color(Color32::WHITE))
                                .fill(tokens.primary),
                        ).clicked() {
                            let amount = Decimal::from_str(&self.exp_amount).unwrap_or(dec!(0));
                            if amount > dec!(0) {
                                let exp = Expense {
                                    id: format!("EXP_{}", Utc::now().timestamp_nanos_opt().unwrap_or(0)),
                                    voucher_number: format!("EXP-{}", Utc::now().timestamp_millis()),
                                    category: self.exp_category.clone(),
                                    amount,
                                    tax_rate_pct: dec!(0),
                                    tax_amount: dec!(0),
                                    payment_mode: self.exp_payment_mode,
                                    notes: self.exp_notes.clone(),
                                    expense_date: Utc::now().date_naive(),
                                    created_at: Utc::now().naive_utc(),
                                };

                                match db.insert_expense(&exp) {
                                    Ok(_) => {
                                        self.status_message = Some(format!("Recorded expense: ₹{:.2}", amount));
                                        self.is_add_expense_open = false;
                                    }
                                    Err(e) => {
                                        self.status_message = Some(format!("Error: {}", e));
                                    }
                                }
                            }
                        }
                        if ui.button("Cancel").clicked() {
                            self.is_add_expense_open = false;
                        }
                    });
                });
        }
    }
}
