use chrono::{Datelike, Utc};
use egui::{Color32, RichText, Ui};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use std::str::FromStr;

use nikibill_core::*;
use nikibill_db::Database;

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
    pub fn ui(&mut self, ui: &mut Ui, db: &Database) {
        ui.vertical(|ui| {
            ui.horizontal(|ui| {
                ui.heading("Purchase Invoices, PO & Expense Management");
                ui.separator();

                if ui.button(RichText::new("+ Record Expense").strong().color(Color32::WHITE)).clicked() {
                    self.is_add_expense_open = true;
                }
            });

            if let Some(msg) = &self.status_message {
                ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)));
            }

            ui.separator();

            // Two-column layout: Left: Purchase Bills, Right: Operational Expenses
            ui.columns(2, |cols| {
                // Column 1: Purchases
                cols[0].vertical(|ui| {
                    ui.label(RichText::new("Supplier Purchase Bills").strong().size(16.0));
                    let purchases = db.list_vouchers(Some(VoucherType::PurchaseBill), 50).unwrap_or_default();

                    egui::ScrollArea::vertical().max_height(400.0).show(ui, |ui| {
                        egui::Grid::new("purchases_grid")
                            .striped(true)
                            .min_col_width(70.0)
                            .spacing([8.0, 6.0])
                            .show(ui, |ui| {
                                ui.label(RichText::new("Bill No").strong());
                                ui.label(RichText::new("Date").strong());
                                ui.label(RichText::new("Total").strong());
                                ui.label(RichText::new("Payment").strong());
                                ui.end_row();

                                for p in &purchases {
                                    ui.label(&p.voucher_number);
                                    ui.label(p.voucher_date.format("%d-%m-%Y").to_string());
                                    ui.label(format!("₹{:.2}", p.grand_total));
                                    ui.label(p.payment_mode.to_string());
                                    ui.end_row();
                                }
                            });
                    });
                });

                // Column 2: Expenses
                cols[1].vertical(|ui| {
                    ui.label(RichText::new("Operational Expenses").strong().size(16.0));
                    let today = Utc::now().date_naive();
                    let start_month = today.with_day(1).unwrap_or(today);
                    let expenses = db.list_expenses(start_month, today).unwrap_or_default();

                    egui::ScrollArea::vertical().max_height(400.0).show(ui, |ui| {
                        egui::Grid::new("expenses_grid")
                            .striped(true)
                            .min_col_width(70.0)
                            .spacing([8.0, 6.0])
                            .show(ui, |ui| {
                                ui.label(RichText::new("Voucher").strong());
                                ui.label(RichText::new("Category").strong());
                                ui.label(RichText::new("Amount").strong());
                                ui.label(RichText::new("Notes").strong());
                                ui.end_row();

                                for e in &expenses {
                                    ui.label(&e.voucher_number);
                                    ui.label(&e.category);
                                    ui.label(RichText::new(format!("₹{:.2}", e.amount)).color(Color32::from_rgb(244, 63, 94)).strong());
                                    ui.label(&e.notes);
                                    ui.end_row();
                                }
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
                .default_size([380.0, 300.0])
                .show(ui.ctx(), |ui| {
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

                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.button(RichText::new("Record Expense").strong().color(Color32::WHITE)).clicked() {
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
