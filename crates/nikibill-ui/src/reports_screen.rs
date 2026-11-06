use chrono::{Datelike, Utc};
use egui::{Color32, RichText, Ui, Vec2};
use rust_decimal_macros::dec;

use nikibill_db::Database;
use nikibill_reports::{compile_gstr1, compile_gstr3b, export_stock_valuation_csv, TallyXmlExporter};

use crate::theme::{card_frame, highlight_card_frame, sunken_frame, ThemeTokens};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ReportTab {
    ProfitAndLoss,
    BalanceSheet,
    TrialBalance,
    DayBook,
    StockValuation,
    Gstr1Json,
    Gstr3b,
    TallyXml,
}

pub struct ReportsScreen {
    pub selected_tab: ReportTab,
    pub status_message: Option<String>,
    pub gstr1_json_output: Option<String>,
    pub tally_xml_output: Option<String>,
}

impl Default for ReportsScreen {
    fn default() -> Self {
        Self {
            selected_tab: ReportTab::ProfitAndLoss,
            status_message: None,
            gstr1_json_output: None,
            tally_xml_output: None,
        }
    }
}

impl ReportsScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database, tokens: &ThemeTokens) {
        let today = Utc::now().date_naive();
        let start_of_month = today.with_day(1).unwrap_or(today);

        ui.vertical(|ui| {
            // Header
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new("Financial Reports & Statutory Tax Filing")
                        .size(15.0)
                        .color(tokens.text_primary)
                        .strong(),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if let Some(msg) = &self.status_message {
                        ui.label(RichText::new(msg).size(11.0).color(tokens.primary).strong());
                    }
                });
            });

            ui.add_space(6.0);

            // Modern High-Contrast Report Navigation Tabs Bar
            card_frame(tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal_wrapped(|ui| {
                    render_report_tab(ui, &mut self.selected_tab, ReportTab::ProfitAndLoss, "P&L Statement", tokens);
                    render_report_tab(ui, &mut self.selected_tab, ReportTab::BalanceSheet, "Balance Sheet", tokens);
                    render_report_tab(ui, &mut self.selected_tab, ReportTab::TrialBalance, "Trial Balance", tokens);
                    render_report_tab(ui, &mut self.selected_tab, ReportTab::DayBook, "Day Book", tokens);
                    render_report_tab(ui, &mut self.selected_tab, ReportTab::StockValuation, "Stock Valuation", tokens);
                    render_report_tab(ui, &mut self.selected_tab, ReportTab::Gstr1Json, "GSTR-1 JSON", tokens);
                    render_report_tab(ui, &mut self.selected_tab, ReportTab::Gstr3b, "GSTR-3B", tokens);
                    render_report_tab(ui, &mut self.selected_tab, ReportTab::TallyXml, "Tally XML", tokens);
                });
            });

            ui.add_space(8.0);

            match self.selected_tab {
                ReportTab::ProfitAndLoss => {
                    if let Ok(pl) = db.get_profit_and_loss(start_of_month, today) {
                        card_frame(tokens).show(ui, |ui| {
                            ui.set_width(ui.available_width());
                            ui.label(
                                RichText::new(format!("Profit & Loss Statement (Period: {} to {})", start_of_month, today))
                                    .strong()
                                    .size(13.5)
                                    .color(tokens.accent_cyan),
                            );
                            ui.separator();

                            egui::Grid::new("pl_grid").striped(true).spacing(Vec2::new(24.0, 8.0)).show(ui, |ui| {
                                ui.label(RichText::new("Revenue from Sales:").size(11.0).color(tokens.text_secondary));
                                ui.label(RichText::new(format!("₹ {:.2}", pl.revenue_from_sales)).size(11.5).strong().color(tokens.text_primary));
                                ui.end_row();

                                ui.label(RichText::new("Other Operating Income:").size(11.0).color(tokens.text_secondary));
                                ui.label(RichText::new(format!("₹ {:.2}", pl.other_operating_income)).size(11.5).strong().color(tokens.text_primary));
                                ui.end_row();

                                ui.label(RichText::new("TOTAL OPERATING REVENUE:").size(11.0).strong().color(tokens.primary));
                                ui.label(RichText::new(format!("₹ {:.2}", pl.total_income)).color(tokens.primary).strong().size(13.0));
                                ui.end_row();

                                ui.label(RichText::new("Cost of Goods Sold (Purchases):").size(11.0).color(tokens.text_secondary));
                                ui.label(RichText::new(format!("₹ {:.2}", pl.cost_of_goods_sold)).size(11.5).color(tokens.text_primary));
                                ui.end_row();

                                ui.label(RichText::new("Operating Expenses:").size(11.0).color(tokens.text_secondary));
                                ui.label(RichText::new(format!("₹ {:.2}", pl.operating_expenses)).size(11.5).color(tokens.text_primary));
                                ui.end_row();

                                ui.label(RichText::new("TOTAL EXPENSES:").size(11.0).strong().color(tokens.danger_rose));
                                ui.label(RichText::new(format!("₹ {:.2}", pl.total_expenses)).color(tokens.danger_rose).strong().size(13.0));
                                ui.end_row();
                            });

                            ui.add_space(8.0);
                            sunken_frame(tokens).show(ui, |ui| {
                                ui.set_width(ui.available_width());
                                let profit_color = if pl.net_profit >= dec!(0) { tokens.primary } else { tokens.danger_rose };
                                ui.horizontal(|ui| {
                                    ui.label(RichText::new("NET OPERATING PROFIT / (LOSS):").size(12.5).strong().color(tokens.text_primary));
                                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                        ui.label(RichText::new(format!("₹ {:.2}", pl.net_profit)).size(18.0).color(profit_color).strong());
                                    });
                                });
                            });
                        });
                    }
                }
                ReportTab::BalanceSheet => {
                    if let Ok(bs) = db.get_balance_sheet(today) {
                        card_frame(tokens).show(ui, |ui| {
                            ui.set_width(ui.available_width());
                            ui.label(
                                RichText::new(format!("Balance Sheet as of {}", today))
                                    .strong()
                                    .size(13.5)
                                    .color(tokens.accent_cyan),
                            );
                            ui.separator();

                            ui.columns(2, |cols| {
                                cols[0].vertical(|ui| {
                                    highlight_card_frame(tokens, tokens.primary).show(ui, |ui| {
                                        ui.set_width(ui.available_width());
                                        ui.label(RichText::new("TOTAL ASSETS").strong().size(11.0).color(tokens.text_muted));
                                        ui.label(RichText::new(format!("₹ {:.2}", bs.total_assets)).color(tokens.primary).size(18.0).strong());
                                    });
                                });

                                cols[1].vertical(|ui| {
                                    highlight_card_frame(tokens, tokens.accent_indigo).show(ui, |ui| {
                                        ui.set_width(ui.available_width());
                                        ui.label(RichText::new("TOTAL LIABILITIES & EQUITY").strong().size(11.0).color(tokens.text_muted));
                                        let total_liab_eq = bs.total_liabilities + bs.total_equity;
                                        ui.label(RichText::new(format!("₹ {:.2}", total_liab_eq)).size(18.0).color(tokens.accent_indigo).strong());
                                        ui.label(
                                            RichText::new(format!("Liabilities: ₹{:.2}  |  Equity: ₹{:.2}", bs.total_liabilities, bs.total_equity))
                                                .size(10.5)
                                                .color(tokens.text_secondary),
                                        );
                                    });
                                });
                            });

                            ui.add_space(6.0);
                            let bal_text = if bs.is_balanced {
                                "Accounting Balance: Assets == Liabilities + Equity"
                            } else {
                                "Imbalance Detected in Ledgers"
                            };
                            let bal_color = if bs.is_balanced { tokens.primary } else { tokens.danger_rose };
                            ui.label(RichText::new(bal_text).size(11.5).color(bal_color).strong());
                        });
                    }
                }
                ReportTab::TrialBalance => {
                    if let Ok(tb) = db.get_trial_balance(today) {
                        card_frame(tokens).show(ui, |ui| {
                            ui.set_width(ui.available_width());
                            ui.label(
                                RichText::new(format!("Trial Balance as of {}", today))
                                    .strong()
                                    .size(13.5)
                                    .color(tokens.accent_cyan),
                            );
                            ui.separator();

                            egui::ScrollArea::vertical()
                                .id_salt("tb_scroll")
                                .max_height(ui.available_height() - 30.0)
                                .show(ui, |ui| {
                                    egui::Grid::new("tb_grid").striped(true).spacing(Vec2::new(16.0, 8.0)).show(ui, |ui| {
                                        ui.label(RichText::new("Account Code").strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Account Name").strong().color(tokens.text_primary));
                                        ui.label(RichText::new("Debit ₹").strong().color(tokens.text_primary));
                                        ui.label(RichText::new("Credit ₹").strong().color(tokens.text_primary));
                                        ui.end_row();

                                        let mut total_dr = dec!(0);
                                        let mut total_cr = dec!(0);

                                        for acc in tb {
                                            ui.label(RichText::new(&acc.account_code).monospace().color(tokens.text_muted));
                                            ui.label(RichText::new(&acc.account_name).strong().color(tokens.text_primary));
                                            ui.label(RichText::new(format!("{:.2}", acc.debit)).color(tokens.text_secondary));
                                            ui.label(RichText::new(format!("{:.2}", acc.credit)).color(tokens.text_secondary));
                                            ui.end_row();

                                            total_dr += acc.debit;
                                            total_cr += acc.credit;
                                        }

                                        ui.label(RichText::new("TOTAL BALANCES").strong().color(tokens.primary));
                                        ui.label("");
                                        ui.label(RichText::new(format!("₹ {:.2}", total_dr)).strong().color(tokens.primary));
                                        ui.label(RichText::new(format!("₹ {:.2}", total_cr)).strong().color(tokens.primary));
                                        ui.end_row();
                                    });
                                });
                        });
                    }
                }
                ReportTab::DayBook => {
                    if let Ok(book) = db.get_day_book(today) {
                        card_frame(tokens).show(ui, |ui| {
                            ui.set_width(ui.available_width());
                            ui.label(
                                RichText::new(format!("Day Book Operations: {}", today))
                                    .strong()
                                    .size(13.5)
                                    .color(tokens.accent_cyan),
                            );
                            ui.separator();

                            sunken_frame(tokens).show(ui, |ui| {
                                ui.horizontal(|ui| {
                                    ui.label(RichText::new(format!("Sales: ₹{:.2}", book.total_sales)).size(11.0).strong().color(tokens.text_primary));
                                    ui.separator();
                                    ui.label(RichText::new(format!("Purchases: ₹{:.2}", book.total_purchases)).size(11.0).strong().color(tokens.text_primary));
                                    ui.separator();
                                    ui.label(RichText::new(format!("Expenses: ₹{:.2}", book.total_expenses)).size(11.0).strong().color(tokens.text_primary));
                                    ui.separator();
                                    ui.label(RichText::new(format!("Cash In: ₹{:.2}", book.total_cash_in)).size(11.0).color(tokens.primary).strong());
                                    ui.separator();
                                    ui.label(RichText::new(format!("Cash Out: ₹{:.2}", book.total_cash_out)).size(11.0).color(tokens.danger_rose).strong());
                                });
                            });

                            ui.add_space(8.0);
                            egui::ScrollArea::vertical()
                                .id_salt("day_book_scroll")
                                .max_height(ui.available_height() - 40.0)
                                .show(ui, |ui| {
                                    egui::Grid::new("day_book_grid").striped(true).spacing(Vec2::new(14.0, 8.0)).show(ui, |ui| {
                                        ui.label(RichText::new("Voucher No").size(11.0).strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Type").size(11.0).strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Mode").size(11.0).strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Amount ₹").size(11.0).strong().color(tokens.text_primary));
                                        ui.end_row();

                                        for v in book.vouchers {
                                            ui.label(RichText::new(&v.voucher_number).monospace().size(11.0).color(tokens.accent_cyan));
                                            ui.label(RichText::new(v.voucher_type.to_string()).size(11.0).color(tokens.text_secondary));
                                            ui.label(RichText::new(v.payment_mode.to_string()).size(11.0).color(tokens.text_secondary));
                                            ui.label(RichText::new(format!("₹ {:.2}", v.grand_total)).size(11.0).strong().color(tokens.primary));
                                            ui.end_row();
                                        }
                                    });
                                });
                        });
                    }
                }
                ReportTab::StockValuation => {
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Stock Valuation Summary").strong().size(13.5).color(tokens.accent_cyan));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                if ui.add(
                                    egui::Button::new(RichText::new("Export Valuation CSV").size(11.0).strong().color(Color32::WHITE))
                                        .fill(tokens.primary),
                                ).clicked() {
                                    if let Ok(csv) = export_stock_valuation_csv(db) {
                                        let _ = std::fs::write("stock_valuation.csv", csv);
                                        self.status_message = Some("Exported stock_valuation.csv".into());
                                    }
                                }
                            });
                        });
                        ui.separator();

                        if let Ok(rows) = db.get_stock_valuation() {
                            egui::ScrollArea::vertical()
                                .id_salt("valuation_scroll")
                                .max_height(ui.available_height() - 30.0)
                                .show(ui, |ui| {
                                    egui::Grid::new("valuation_grid").striped(true).spacing(Vec2::new(14.0, 8.0)).show(ui, |ui| {
                                        ui.label(RichText::new("SKU").size(11.0).strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Item Name").size(11.0).strong().color(tokens.text_primary));
                                        ui.label(RichText::new("Stock Qty").size(11.0).strong().color(tokens.text_primary));
                                        ui.label(RichText::new("Cost Rate ₹").size(11.0).strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Retail Rate ₹").size(11.0).strong().color(tokens.text_muted));
                                        ui.label(RichText::new("Cost Value ₹").size(11.0).strong().color(tokens.text_primary));
                                        ui.label(RichText::new("Retail Value ₹").size(11.0).strong().color(tokens.primary));
                                        ui.end_row();

                                        let mut total_cost = dec!(0);
                                        let mut total_retail = dec!(0);

                                        for r in rows {
                                            ui.label(RichText::new(&r.sku).monospace().size(10.5).color(tokens.text_secondary));
                                            ui.label(RichText::new(&r.name).size(11.0).strong().color(tokens.text_primary));
                                            ui.label(RichText::new(format!("{:.3}", r.current_stock)).size(10.5).color(tokens.text_secondary));
                                            ui.label(RichText::new(format!("₹{:.2}", r.purchase_rate)).size(10.5).color(tokens.text_secondary));
                                            ui.label(RichText::new(format!("₹{:.2}", r.retail_rate)).size(10.5).color(tokens.text_secondary));
                                            ui.label(RichText::new(format!("₹{:.2}", r.valuation_cost)).size(10.5).color(tokens.text_primary));
                                            ui.label(RichText::new(format!("₹{:.2}", r.valuation_retail)).size(11.0).strong().color(tokens.primary));
                                            ui.end_row();

                                            total_cost += r.valuation_cost;
                                            total_retail += r.valuation_retail;
                                        }

                                        ui.label(RichText::new("TOTAL VALUATION").size(11.0).strong().color(tokens.primary));
                                        ui.label("");
                                        ui.label("");
                                        ui.label("");
                                        ui.label("");
                                        ui.label(RichText::new(format!("₹ {:.2}", total_cost)).size(11.5).strong().color(tokens.text_primary));
                                        ui.label(RichText::new(format!("₹ {:.2}", total_retail)).size(11.5).strong().color(tokens.primary));
                                        ui.end_row();
                                    });
                                });
                        }
                    });
                }
                ReportTab::Gstr1Json => {
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Official GSTR-1 JSON Generator").strong().size(13.5).color(tokens.accent_cyan));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                if ui.add(
                                    egui::Button::new(RichText::new("Compile & Export Official GSTR-1").size(11.0).strong().color(Color32::WHITE))
                                        .fill(tokens.primary),
                                ).clicked() {
                                    let y = today.year();
                                    let m = today.month();
                                    if let Ok(payload) = compile_gstr1(db, y, m) {
                                        if let Ok(json_str) = serde_json::to_string_pretty(&payload) {
                                            let filename = format!("GSTR1_{}_{:02}.json", y, m);
                                            let _ = std::fs::write(&filename, &json_str);
                                            self.gstr1_json_output = Some(json_str);
                                            self.status_message = Some(format!("Exported {}", filename));
                                        }
                                    }
                                }
                            });
                        });
                        ui.separator();

                        if let Some(json) = &self.gstr1_json_output {
                            sunken_frame(tokens).show(ui, |ui| {
                                egui::ScrollArea::vertical()
                                    .id_salt("gstr1_scroll")
                                    .max_height(ui.available_height() - 40.0)
                                    .show(ui, |ui| {
                                        ui.label(RichText::new(json).monospace().size(11.0).color(tokens.accent_cyan));
                                    });
                            });
                        } else {
                            ui.label(RichText::new("Click 'Compile & Export Official GSTR-1' to generate the compliant GSTR-1 JSON directly from database sales vouchers.").size(11.0).color(tokens.text_secondary));
                        }
                    });
                }
                ReportTab::Gstr3b => {
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.label(RichText::new("GSTR-3B Monthly Return Summary").strong().size(13.5).color(tokens.accent_cyan));
                        ui.separator();

                        if let Ok(g3b) = compile_gstr3b(db, today.year(), today.month()) {
                            sunken_frame(tokens).show(ui, |ui| {
                                ui.label(RichText::new("Table 3.1: Outward Taxable Supplies").size(11.5).strong().color(tokens.text_primary));
                                ui.label(RichText::new(format!("Taxable Value: ₹{:.2}", g3b.outward_supplies.taxable_value)).size(11.0).color(tokens.text_secondary));
                                ui.label(RichText::new(format!("CGST: ₹{:.2} | SGST: ₹{:.2} | IGST: ₹{:.2}", g3b.outward_supplies.cgst, g3b.outward_supplies.sgst, g3b.outward_supplies.igst)).size(11.0).color(tokens.text_secondary));
                            });

                            ui.add_space(8.0);
                            sunken_frame(tokens).show(ui, |ui| {
                                ui.label(RichText::new("Table 4: Eligible Input Tax Credit (ITC)").size(11.5).strong().color(tokens.text_primary));
                                ui.label(RichText::new(format!("Taxable Value: ₹{:.2}", g3b.eligible_itc.all_other_itc_taxable)).size(11.0).color(tokens.text_secondary));
                                ui.label(RichText::new(format!("Input CGST: ₹{:.2} | Input SGST: ₹{:.2} | Input IGST: ₹{:.2}", g3b.eligible_itc.cgst, g3b.eligible_itc.sgst, g3b.eligible_itc.igst)).size(11.0).color(tokens.text_secondary));
                            });

                            ui.add_space(8.0);
                            highlight_card_frame(tokens, tokens.primary).show(ui, |ui| {
                                ui.label(RichText::new("Net GST Payable (Outward Tax - Input Tax Credit)").strong().size(11.0).color(tokens.text_muted));
                                ui.label(
                                    RichText::new(format!("Net Tax Due: ₹ {:.2}", g3b.net_tax_payable.total))
                                        .size(20.0)
                                        .color(tokens.primary)
                                        .strong(),
                                );
                            });
                        }
                    });
                }
                ReportTab::TallyXml => {
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Tally ERP 9 / TallyPrime XML Export").strong().size(13.5).color(tokens.accent_cyan));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                if ui.add(
                                    egui::Button::new(RichText::new("Generate Tally XML").size(11.0).strong().color(Color32::WHITE))
                                        .fill(tokens.primary),
                                ).clicked() {
                                    let vouchers = db.list_vouchers(None, 500).unwrap_or_default();
                                    if let Ok(xml) = TallyXmlExporter::export_sales_vouchers_xml(db, &vouchers) {
                                        let _ = std::fs::write("tally_import.xml", &xml);
                                        self.tally_xml_output = Some(xml);
                                        self.status_message = Some("Exported tally_import.xml".into());
                                    }
                                }
                            });
                        });
                        ui.separator();

                        if let Some(xml) = &self.tally_xml_output {
                            sunken_frame(tokens).show(ui, |ui| {
                                egui::ScrollArea::vertical()
                                    .id_salt("tally_scroll")
                                    .max_height(ui.available_height() - 40.0)
                                    .show(ui, |ui| {
                                        ui.label(RichText::new(xml).monospace().size(11.0).color(tokens.text_secondary));
                                    });
                            });
                        } else {
                            ui.label(RichText::new("Click 'Generate Tally XML' to produce official Tally-compliant XML voucher records for 1-click import into TallyPrime / Tally ERP 9.").color(tokens.text_secondary));
                        }
                    });
                }
            }
        });
    }
}

fn render_report_tab(
    ui: &mut Ui,
    current_tab: &mut ReportTab,
    target: ReportTab,
    label: &str,
    tokens: &ThemeTokens,
) {
    let is_selected = *current_tab == target;
    let bg = if is_selected {
        tokens.primary.linear_multiply(0.22)
    } else {
        tokens.bg_card_secondary
    };
    let stroke = if is_selected {
        egui::Stroke::new(1.0, tokens.primary)
    } else {
        egui::Stroke::new(1.0, tokens.border_subtle)
    };
    let text_color = if is_selected {
        tokens.primary
    } else {
        tokens.text_secondary
    };

    let frame = egui::Frame::new()
        .fill(bg)
        .stroke(stroke)
        .corner_radius(egui::CornerRadius::same(6))
        .inner_margin(egui::Margin::symmetric(10, 6));

    let res = frame.show(ui, |ui| {
        ui.label(RichText::new(label).size(12.5).strong().color(text_color));
    }).response;

    if res.interact(egui::Sense::click()).clicked() {
        *current_tab = target;
    }
}
