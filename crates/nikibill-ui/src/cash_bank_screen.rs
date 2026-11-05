use chrono::Utc;
use egui::{Color32, RichText, Ui, Vec2};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use std::str::FromStr;

use nikibill_db::Database;

use crate::theme::{card_frame, highlight_card_frame, status_badge, sunken_frame, ThemeTokens};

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
        let tokens = ThemeTokens::default();
        let today = Utc::now().date_naive();
        let session = db.get_or_open_daily_cash_drawer(today, dec!(5000.00)).ok();

        ui.vertical(|ui| {
            ui.horizontal(|ui| {
                ui.heading(RichText::new("💳 Cash-in-Hand & Counter Shift Reconciliation").color(tokens.text_primary));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if let Some(msg) = &self.status_message {
                        ui.label(RichText::new(msg).color(tokens.primary).strong());
                    }
                });
            });

            ui.add_space(8.0);

            if let Some(s) = session {
                let expected_cash = s.opening_cash + s.cash_sales - s.cash_expenses;

                card_frame(&tokens).show(ui, |ui| {
                    ui.set_width(ui.available_width());
                    ui.horizontal(|ui| {
                        ui.label(RichText::new(format!("Shift Session Date: {}", s.session_date)).strong().size(15.0).color(tokens.accent_cyan));
                        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                            let (bg, fg) = if s.status == "Open" {
                                (tokens.primary.linear_multiply(0.2), tokens.primary)
                            } else {
                                (tokens.danger_rose.linear_multiply(0.2), tokens.danger_rose)
                            };
                            status_badge(ui, &format!("Shift: {}", s.status), bg, fg);
                        });
                    });

                    ui.add_space(8.0);

                    ui.columns(4, |cols| {
                        cols[0].vertical(|ui| {
                            sunken_frame(&tokens).show(ui, |ui| {
                                ui.set_width(ui.available_width());
                                ui.label(RichText::new("Opening Counter Cash").size(11.0).color(tokens.text_muted));
                                ui.label(RichText::new(format!("₹ {:.2}", s.opening_cash)).size(20.0).strong().color(tokens.text_primary));
                            });
                        });

                        cols[1].vertical(|ui| {
                            sunken_frame(&tokens).show(ui, |ui| {
                                ui.set_width(ui.available_width());
                                ui.label(RichText::new("Total Cash Inflow").size(11.0).color(tokens.text_muted));
                                ui.label(RichText::new(format!("₹ {:.2}", s.cash_sales)).size(20.0).strong().color(tokens.primary));
                            });
                        });

                        cols[2].vertical(|ui| {
                            sunken_frame(&tokens).show(ui, |ui| {
                                ui.set_width(ui.available_width());
                                ui.label(RichText::new("Cash Expenses / Payouts").size(11.0).color(tokens.text_muted));
                                ui.label(RichText::new(format!("₹ {:.2}", s.cash_expenses)).size(20.0).strong().color(tokens.danger_rose));
                            });
                        });

                        cols[3].vertical(|ui| {
                            highlight_card_frame(&tokens, tokens.accent_indigo).show(ui, |ui| {
                                ui.set_width(ui.available_width());
                                ui.label(RichText::new("Expected Drawer Cash").size(11.0).color(tokens.text_muted));
                                ui.label(RichText::new(format!("₹ {:.2}", expected_cash)).size(20.0).strong().color(tokens.accent_indigo));
                            });
                        });
                    });

                    if s.status == "Open" {
                        ui.add_space(10.0);
                        ui.separator();
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Counted Physical Cash on Hand (₹):").strong());
                            ui.add_sized([140.0, 24.0], egui::TextEdit::singleline(&mut self.closing_cash_input));

                            if ui.add(
                                egui::Button::new(
                                    RichText::new("🔒 Close Shift & Reconcile Cash")
                                        .strong()
                                        .color(Color32::WHITE),
                                )
                                .fill(tokens.primary),
                            ).clicked() {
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

            ui.add_space(8.0);

            // Bank Accounts Overview
            card_frame(&tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.label(RichText::new("🏦 Bank & Digital Ledgers Summary").strong().size(15.0).color(tokens.accent_cyan));
                ui.separator();

                if let Ok(tb) = db.get_trial_balance(today) {
                    egui::ScrollArea::vertical().max_height(ui.available_height() - 20.0).show(ui, |ui| {
                        egui::Grid::new("bank_grid")
                            .striped(true)
                            .min_col_width(120.0)
                            .spacing(Vec2::new(16.0, 8.0))
                            .show(ui, |ui| {
                                ui.label(RichText::new("Account Name / Code").strong().color(tokens.text_muted));
                                ui.label(RichText::new("Current Net Balance ₹").strong().color(tokens.text_primary));
                                ui.end_row();

                                for acc in tb {
                                    if acc.account_name.contains("Cash") || acc.account_name.contains("Bank") || acc.account_name.contains("UPI") {
                                        ui.label(RichText::new(&acc.account_name).strong());
                                        let net = acc.debit - acc.credit;
                                        let color = if net >= dec!(0) { tokens.primary } else { tokens.danger_rose };
                                        ui.label(RichText::new(format!("₹ {:.2}", net)).color(color).strong());
                                        ui.end_row();
                                    }
                                }
                            });
                    });
                }
            });
        });
    }
}
