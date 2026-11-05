use chrono::Utc;
use egui::{Color32, RichText, Ui};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use std::str::FromStr;

use nikibill_db::Database;

pub struct CashBankScreen {
    pub opening_cash_input: String,
    pub closing_cash_input: String,
    pub status_message: Option<String>,
}

impl Default for CashBankScreen {
    fn default() -> Self {
        Self {
            opening_cash_input: "5000.00".to_string(),
            closing_cash_input: "0.00".to_string(),
            status_message: None,
        }
    }
}

impl CashBankScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database) {
        let today = Utc::now().date_naive();
        let session = db.get_or_open_daily_cash_drawer(today, dec!(5000.00)).ok();

        ui.vertical(|ui| {
            ui.heading("Cash-in-Hand & Counter Shift Reconciliation");
            ui.separator();

            if let Some(msg) = &self.status_message {
                ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)));
            }

            if let Some(s) = session {
                ui.group(|ui| {
                    let expected_cash = s.opening_cash + s.cash_sales - s.cash_expenses;

                    ui.horizontal(|ui| {
                        ui.label(RichText::new(format!("Shift Session Date: {}", s.session_date)).strong());
                        ui.separator();
                        let status_color = if s.status == "Open" {
                            Color32::from_rgb(16, 185, 129)
                        } else {
                            Color32::from_rgb(244, 63, 94)
                        };
                        ui.label(RichText::new(format!("Shift Status: {}", s.status)).color(status_color).strong());
                    });

                    ui.separator();

                    ui.columns(4, |cols| {
                        cols[0].label(RichText::new("Counter Opening Cash:").strong());
                        cols[0].label(RichText::new(format!("₹{:.2}", s.opening_cash)).size(20.0));

                        cols[1].label(RichText::new("Total Cash Sales:").strong());
                        cols[1].label(RichText::new(format!("₹{:.2}", s.cash_sales)).color(Color32::from_rgb(16, 185, 129)).size(20.0));

                        cols[2].label(RichText::new("Cash Expenses / Payouts:").strong());
                        cols[2].label(RichText::new(format!("₹{:.2}", s.cash_expenses)).color(Color32::from_rgb(244, 63, 94)).size(20.0));

                        cols[3].label(RichText::new("Expected Drawer Cash:").strong());
                        cols[3].label(RichText::new(format!("₹{:.2}", expected_cash)).color(Color32::from_rgb(99, 102, 241)).size(20.0).strong());
                    });

                    if s.status == "Open" {
                        ui.separator();
                        ui.horizontal(|ui| {
                            ui.label("Actual Counted Cash on Hand:");
                            ui.text_edit_singleline(&mut self.closing_cash_input);

                            if ui.button(RichText::new("Close Shift & Reconcile").strong().color(Color32::WHITE)).clicked() {
                                let counted = Decimal::from_str(&self.closing_cash_input).unwrap_or(expected_cash);
                                let _ = db.close_cash_drawer(&s.id, counted);
                                let diff = counted - expected_cash;
                                if diff == dec!(0) {
                                    self.status_message = Some("Shift closed with perfect match!".into());
                                } else {
                                    self.status_message = Some(format!("Shift closed. Cash discrepancy: ₹{:.2}", diff));
                                }
                            }
                        });
                    }
                });
            }

            ui.separator();

            // Bank Accounts Overview
            ui.heading("Bank & Digital Ledgers");
            if let Ok(tb) = db.get_trial_balance(today) {
                egui::Grid::new("bank_grid").striped(true).spacing([12.0, 6.0]).show(ui, |ui| {
                    ui.label(RichText::new("Account").strong());
                    ui.label(RichText::new("Current Net Balance").strong());
                    ui.end_row();

                    for acc in tb {
                        if acc.account_code == "1001" || acc.account_code == "1002" {
                            ui.label(&acc.account_name);
                            let color = if acc.net_balance >= dec!(0) {
                                Color32::from_rgb(16, 185, 129)
                            } else {
                                Color32::from_rgb(244, 63, 94)
                            };
                            ui.label(RichText::new(format!("₹{:.2}", acc.net_balance)).color(color).strong());
                            ui.end_row();
                        }
                    }
                });
            }
        });
    }
}
