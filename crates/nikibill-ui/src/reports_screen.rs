use chrono::{Datelike, Utc};
use egui::{Color32, RichText, Ui};

use rust_decimal_macros::dec;

use nikibill_db::Database;
use nikibill_reports::{compile_gstr1, compile_gstr3b, export_stock_valuation_csv, TallyXmlExporter};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ReportTab {
    DayBook,
    ProfitAndLoss,
    BalanceSheet,
    TrialBalance,
    Gstr1Json,
    Gstr3b,
    TallyXml,
    StockValuation,
}

pub struct ReportsScreen {
    pub selected_tab: ReportTab,
    pub gstr1_json_output: Option<String>,
    pub tally_xml_output: Option<String>,
    pub status_message: Option<String>,
}

impl Default for ReportsScreen {
    fn default() -> Self {
        Self {
            selected_tab: ReportTab::ProfitAndLoss,
            gstr1_json_output: None,
            tally_xml_output: None,
            status_message: None,
        }
    }
}

impl ReportsScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database) {
        let today = Utc::now().date_naive();
        let start_of_month = today.with_day(1).unwrap_or(today);

        ui.vertical(|ui| {
            ui.horizontal(|ui| {
                ui.heading("Financial Reports & Tax Filing");
                ui.separator();

                ui.selectable_value(&mut self.selected_tab, ReportTab::ProfitAndLoss, "Profit & Loss");
                ui.selectable_value(&mut self.selected_tab, ReportTab::BalanceSheet, "Balance Sheet");
                ui.selectable_value(&mut self.selected_tab, ReportTab::TrialBalance, "Trial Balance");
                ui.selectable_value(&mut self.selected_tab, ReportTab::DayBook, "Day Book");
                ui.selectable_value(&mut self.selected_tab, ReportTab::StockValuation, "Stock Valuation");
                ui.selectable_value(&mut self.selected_tab, ReportTab::Gstr1Json, "GSTR-1 JSON");
                ui.selectable_value(&mut self.selected_tab, ReportTab::Gstr3b, "GSTR-3B");
                ui.selectable_value(&mut self.selected_tab, ReportTab::TallyXml, "Tally XML");
            });

            if let Some(msg) = &self.status_message {
                ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)));
            }

            ui.separator();

            match self.selected_tab {
                ReportTab::ProfitAndLoss => {
                    if let Ok(pl) = db.get_profit_and_loss(start_of_month, today) {
                        ui.label(RichText::new(format!("P&L Statement ({} to {})", start_of_month, today)).strong().size(18.0));
                        ui.separator();

                        egui::Grid::new("pl_grid").striped(true).spacing([20.0, 8.0]).show(ui, |ui| {
                            ui.label("Revenue from Sales:");
                            ui.label(format!("₹{:.2}", pl.revenue_from_sales));
                            ui.end_row();

                            ui.label("Other Operating Income:");
                            ui.label(format!("₹{:.2}", pl.other_operating_income));
                            ui.end_row();

                            ui.label(RichText::new("Total Income:").strong());
                            ui.label(RichText::new(format!("₹{:.2}", pl.total_income)).color(Color32::from_rgb(16, 185, 129)).strong());
                            ui.end_row();

                            ui.label("Cost of Goods Sold (Purchases):");
                            ui.label(format!("₹{:.2}", pl.cost_of_goods_sold));
                            ui.end_row();

                            ui.label("Operating Expenses:");
                            ui.label(format!("₹{:.2}", pl.operating_expenses));
                            ui.end_row();

                            ui.label(RichText::new("Total Expenses:").strong());
                            ui.label(RichText::new(format!("₹{:.2}", pl.total_expenses)).color(Color32::from_rgb(244, 63, 94)).strong());
                            ui.end_row();

                            let profit_color = if pl.net_profit >= dec!(0) {
                                Color32::from_rgb(16, 185, 129)
                            } else {
                                Color32::from_rgb(244, 63, 94)
                            };
                            ui.label(RichText::new("NET OPERATING PROFIT:").size(18.0).strong());
                            ui.label(RichText::new(format!("₹{:.2}", pl.net_profit)).size(18.0).color(profit_color).strong());
                            ui.end_row();
                        });
                    }
                }
                ReportTab::BalanceSheet => {
                    if let Ok(bs) = db.get_balance_sheet(today) {
                        ui.label(RichText::new(format!("Balance Sheet as of {}", today)).strong().size(18.0));
                        ui.separator();

                        ui.columns(2, |cols| {
                            cols[0].group(|ui| {
                                ui.label(RichText::new("ASSETS").strong().size(16.0));
                                ui.label(RichText::new(format!("Total Assets: ₹{:.2}", bs.total_assets)).color(Color32::from_rgb(16, 185, 129)).size(20.0).strong());
                            });

                            cols[1].group(|ui| {
                                ui.label(RichText::new("LIABILITIES & EQUITY").strong().size(16.0));
                                ui.label(format!("Liabilities: ₹{:.2}", bs.total_liabilities));
                                ui.label(format!("Equity: ₹{:.2}", bs.total_equity));
                                let total_liab_eq = bs.total_liabilities + bs.total_equity;
                                ui.label(RichText::new(format!("Total: ₹{:.2}", total_liab_eq)).size(20.0).strong());
                            });
                        });

                        ui.separator();
                        let bal_text = if bs.is_balanced {
                            "✅ Balance Sheet is Balanced (Assets == Liabilities + Equity)"
                        } else {
                            "⚠️ Balance Sheet Discrepancy"
                        };
                        ui.label(RichText::new(bal_text).strong());
                    }
                }
                ReportTab::TrialBalance => {
                    if let Ok(tb) = db.get_trial_balance(today) {
                        ui.label(RichText::new(format!("Trial Balance as of {}", today)).strong().size(18.0));
                        ui.separator();

                        egui::ScrollArea::vertical().max_height(400.0).show(ui, |ui| {
                            egui::Grid::new("tb_grid").striped(true).spacing([16.0, 6.0]).show(ui, |ui| {
                                ui.label(RichText::new("Code").strong());
                                ui.label(RichText::new("Account Name").strong());
                                ui.label(RichText::new("Debit (₹)").strong());
                                ui.label(RichText::new("Credit (₹)").strong());
                                ui.end_row();

                                let mut total_dr = dec!(0);
                                let mut total_cr = dec!(0);

                                for acc in tb {
                                    ui.label(&acc.account_code);
                                    ui.label(&acc.account_name);
                                    ui.label(format!("{:.2}", acc.debit));
                                    ui.label(format!("{:.2}", acc.credit));
                                    ui.end_row();

                                    total_dr += acc.debit;
                                    total_cr += acc.credit;
                                }

                                ui.label(RichText::new("TOTAL").strong());
                                ui.label("");
                                ui.label(RichText::new(format!("₹{:.2}", total_dr)).strong());
                                ui.label(RichText::new(format!("₹{:.2}", total_cr)).strong());
                                ui.end_row();
                            });
                        });
                    }
                }
                ReportTab::DayBook => {
                    if let Ok(book) = db.get_day_book(today) {
                        ui.label(RichText::new(format!("Day Book: {}", today)).strong().size(18.0));
                        ui.separator();

                        ui.horizontal(|ui| {
                            ui.label(format!("Sales: ₹{:.2}", book.total_sales));
                            ui.separator();
                            ui.label(format!("Purchases: ₹{:.2}", book.total_purchases));
                            ui.separator();
                            ui.label(format!("Expenses: ₹{:.2}", book.total_expenses));
                            ui.separator();
                            ui.label(RichText::new(format!("Cash In: ₹{:.2}", book.total_cash_in)).color(Color32::from_rgb(16, 185, 129)).strong());
                            ui.separator();
                            ui.label(RichText::new(format!("Cash Out: ₹{:.2}", book.total_cash_out)).color(Color32::from_rgb(244, 63, 94)).strong());
                        });

                        ui.separator();
                        egui::ScrollArea::vertical().max_height(350.0).show(ui, |ui| {
                            egui::Grid::new("day_book_grid").striped(true).spacing([12.0, 6.0]).show(ui, |ui| {
                                ui.label(RichText::new("Voucher No").strong());
                                ui.label(RichText::new("Type").strong());
                                ui.label(RichText::new("Mode").strong());
                                ui.label(RichText::new("Amount").strong());
                                ui.end_row();

                                for v in book.vouchers {
                                    ui.label(&v.voucher_number);
                                    ui.label(v.voucher_type.to_string());
                                    ui.label(v.payment_mode.to_string());
                                    ui.label(format!("₹{:.2}", v.grand_total));
                                    ui.end_row();
                                }
                            });
                        });
                    }
                }
                ReportTab::StockValuation => {
                    ui.horizontal(|ui| {
                        ui.label(RichText::new("Stock Valuation Summary").strong().size(18.0));
                        if ui.button("Export CSV").clicked() {
                            if let Ok(csv) = export_stock_valuation_csv(db) {
                                let _ = std::fs::write("stock_valuation.csv", csv);
                                self.status_message = Some("Exported stock_valuation.csv".into());
                            }
                        }
                    });
                    ui.separator();

                    if let Ok(rows) = db.get_stock_valuation() {
                        egui::ScrollArea::vertical().max_height(400.0).show(ui, |ui| {
                            egui::Grid::new("valuation_grid").striped(true).spacing([12.0, 6.0]).show(ui, |ui| {
                                ui.label(RichText::new("SKU").strong());
                                ui.label(RichText::new("Item Name").strong());
                                ui.label(RichText::new("Stock Qty").strong());
                                ui.label(RichText::new("Purchase Rate").strong());
                                ui.label(RichText::new("Retail Rate").strong());
                                ui.label(RichText::new("Cost Valuation").strong());
                                ui.label(RichText::new("Retail Valuation").strong());
                                ui.end_row();

                                let mut total_cost = dec!(0);
                                let mut total_retail = dec!(0);

                                for r in rows {
                                    ui.label(&r.sku);
                                    ui.label(&r.name);
                                    ui.label(format!("{:.3}", r.current_stock));
                                    ui.label(format!("₹{:.2}", r.purchase_rate));
                                    ui.label(format!("₹{:.2}", r.retail_rate));
                                    ui.label(format!("₹{:.2}", r.valuation_cost));
                                    ui.label(format!("₹{:.2}", r.valuation_retail));
                                    ui.end_row();

                                    total_cost += r.valuation_cost;
                                    total_retail += r.valuation_retail;
                                }

                                ui.label(RichText::new("TOTAL").strong());
                                ui.label("");
                                ui.label("");
                                ui.label("");
                                ui.label("");
                                ui.label(RichText::new(format!("₹{:.2}", total_cost)).strong());
                                ui.label(RichText::new(format!("₹{:.2}", total_retail)).strong());
                                ui.end_row();
                            });
                        });
                    }
                }
                ReportTab::Gstr1Json => {
                    ui.horizontal(|ui| {
                        ui.label(RichText::new("Government Compliant GSTR-1 JSON Generator").strong().size(18.0));
                        if ui.button(RichText::new("Compile & Export JSON").strong().color(Color32::WHITE)).clicked() {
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
                    ui.separator();

                    if let Some(json) = &self.gstr1_json_output {
                        egui::ScrollArea::vertical().max_height(400.0).show(ui, |ui| {
                            ui.label(RichText::new(json).monospace().size(12.0));
                        });
                    } else {
                        ui.label("Click 'Compile & Export JSON' to generate the official GSTR-1 JSON structure directly from database transactions.");
                    }
                }
                ReportTab::Gstr3b => {
                    ui.label(RichText::new("GSTR-3B Monthly Tax Return Summary").strong().size(18.0));
                    ui.separator();

                    if let Ok(g3b) = compile_gstr3b(db, today.year(), today.month()) {
                        ui.group(|ui| {
                            ui.label(RichText::new("Table 3.1: Outward Taxable Supplies").strong());
                            ui.label(format!("Taxable Value: ₹{:.2}", g3b.outward_supplies.taxable_value));
                            ui.label(format!("CGST: ₹{:.2} | SGST: ₹{:.2} | IGST: ₹{:.2}", g3b.outward_supplies.cgst, g3b.outward_supplies.sgst, g3b.outward_supplies.igst));
                        });

                        ui.separator();
                        ui.group(|ui| {
                            ui.label(RichText::new("Table 4: Eligible Input Tax Credit (ITC)").strong());
                            ui.label(format!("Taxable Value: ₹{:.2}", g3b.eligible_itc.all_other_itc_taxable));
                            ui.label(format!("Input CGST: ₹{:.2} | Input SGST: ₹{:.2} | Input IGST: ₹{:.2}", g3b.eligible_itc.cgst, g3b.eligible_itc.sgst, g3b.eligible_itc.igst));
                        });

                        ui.separator();
                        ui.group(|ui| {
                            ui.label(RichText::new("Net GST Payable (Outward Tax - ITC)").strong());
                            ui.label(
                                RichText::new(format!("Net Payable: ₹{:.2}", g3b.net_tax_payable.total))
                                    .size(20.0)
                                    .color(Color32::from_rgb(16, 185, 129))
                                    .strong(),
                            );
                        });
                    }
                }
                ReportTab::TallyXml => {
                    ui.horizontal(|ui| {
                        ui.label(RichText::new("Tally ERP 9 / TallyPrime XML Export").strong().size(18.0));
                        if ui.button(RichText::new("Generate Tally XML").strong().color(Color32::WHITE)).clicked() {
                            let vouchers = db.list_vouchers(None, 500).unwrap_or_default();
                            if let Ok(xml) = TallyXmlExporter::export_sales_vouchers_xml(db, &vouchers) {
                                let _ = std::fs::write("tally_import.xml", &xml);
                                self.tally_xml_output = Some(xml);
                                self.status_message = Some("Exported tally_import.xml".into());
                            }
                        }
                    });
                    ui.separator();

                    if let Some(xml) = &self.tally_xml_output {
                        egui::ScrollArea::vertical().max_height(400.0).show(ui, |ui| {
                            ui.label(RichText::new(xml).monospace().size(11.0));
                        });
                    } else {
                        ui.label("Click 'Generate Tally XML' to produce official Tally-compliant XML voucher import records.");
                    }
                }
            }
        });
    }
}
