use chrono::Utc;
use egui::{Color32, RichText, Ui, Vec2};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use std::str::FromStr;

use nikibill_core::*;
use nikibill_db::Database;

use crate::icons::Icon;
use crate::theme::{card_frame, kpi_metric_card, status_badge, sunken_frame, ThemeTokens};

pub struct PartiesScreen {
    pub filter_party_type: Option<PartyType>,
    pub search_query: String,
    pub is_add_dialog_open: bool,
    pub status_message: Option<String>,
    pub gstin_input: String,
    pub gstin_verify_result: Option<Result<String, String>>,

    // Form fields
    pub form_name: String,
    pub form_type: PartyType,
    pub form_phone: String,
    pub form_email: String,
    pub form_gstin: String,
    pub form_state: String,
    pub form_billing_addr: String,
    pub form_credit_limit: String,
}

impl Default for PartiesScreen {
    fn default() -> Self {
        Self {
            filter_party_type: None,
            search_query: String::new(),
            is_add_dialog_open: false,
            status_message: None,
            gstin_input: "27AABCU9603R1ZM".to_string(),
            gstin_verify_result: None,

            form_name: String::new(),
            form_type: PartyType::Customer,
            form_phone: String::new(),
            form_email: String::new(),
            form_gstin: String::new(),
            form_state: "27".to_string(),
            form_billing_addr: String::new(),
            form_credit_limit: "50000.00".to_string(),
        }
    }
}

impl PartiesScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database, tokens: &ThemeTokens) {
        let all_parties = db.list_parties(None, "").unwrap_or_default();
        let customer_count = all_parties.iter().filter(|p| p.party_type == PartyType::Customer).count();
        let supplier_count = all_parties.iter().filter(|p| p.party_type == PartyType::Supplier).count();

        let total_receivables: Decimal = all_parties
            .iter()
            .filter(|p| p.current_balance > dec!(0))
            .map(|p| p.current_balance)
            .sum();

        let total_payables: Decimal = all_parties
            .iter()
            .filter(|p| p.current_balance < dec!(0))
            .map(|p| p.current_balance.abs())
            .sum();

        ui.vertical(|ui| {
            // Header Bar
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new("Parties & CRM Directory")
                        .size(15.0)
                        .color(tokens.text_primary)
                        .strong(),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui.add(
                        egui::Button::new(RichText::new("+ Add New Party").size(11.5).strong().color(Color32::WHITE))
                            .fill(tokens.primary),
                    ).clicked() {
                        self.is_add_dialog_open = true;
                    }
                });
            });

            ui.add_space(6.0);

            // KPI Cards Row
            ui.columns(4, |cols| {
                cols[0].vertical(|ui| {
                    kpi_metric_card(
                        ui,
                        tokens,
                        Icon::User,
                        "Active Customers",
                        &format!("{}", customer_count),
                        tokens.primary,
                    );
                });
                cols[1].vertical(|ui| {
                    kpi_metric_card(
                        ui,
                        tokens,
                        Icon::Parties,
                        "Active Suppliers",
                        &format!("{}", supplier_count),
                        tokens.accent_indigo,
                    );
                });
                cols[2].vertical(|ui| {
                    kpi_metric_card(
                        ui,
                        tokens,
                        Icon::Purchases,
                        "Receivables (Due)",
                        &format!("₹ {:.2}", total_receivables),
                        tokens.warning_amber,
                    );
                });
                cols[3].vertical(|ui| {
                    kpi_metric_card(
                        ui,
                        tokens,
                        Icon::CashBank,
                        "Payables (Owed)",
                        &format!("₹ {:.2}", total_payables),
                        tokens.danger_rose,
                    );
                });
            });

            ui.add_space(8.0);

            // Filter & Search Card
            card_frame(tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    ui.label(RichText::new("Type:").size(11.5).strong().color(tokens.text_primary));
                    ui.selectable_value(&mut self.filter_party_type, None, "All");
                    ui.selectable_value(&mut self.filter_party_type, Some(PartyType::Customer), "Customers");
                    ui.selectable_value(&mut self.filter_party_type, Some(PartyType::Supplier), "Suppliers");

                    ui.separator();
                    ui.label(RichText::new("Search:").size(11.5).strong().color(tokens.text_primary));
                    ui.add_sized([220.0, 24.0], egui::TextEdit::singleline(&mut self.search_query).hint_text("Name, phone, or GSTIN..."));

                    if let Some(msg) = &self.status_message {
                        ui.separator();
                        ui.label(RichText::new(msg).color(tokens.primary).strong());
                    }
                });
            });

            ui.add_space(6.0);

            // GSTIN Checksum Verifier Widget Card
            sunken_frame(tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    ui.label(RichText::new("GSTIN Live Checksum Verifier:").size(11.5).strong().color(tokens.accent_cyan));
                    ui.add_sized([180.0, 24.0], egui::TextEdit::singleline(&mut self.gstin_input));
                    if ui.add(
                        egui::Button::new(RichText::new("Verify GSTIN").size(11.0).strong().color(Color32::WHITE))
                            .fill(tokens.primary),
                    ).clicked() {
                        match validate_gstin(&self.gstin_input) {
                            Ok(_) => {
                                let state_name = get_state_name(&self.gstin_input[0..2]).unwrap_or("Unknown State");
                                self.gstin_verify_result = Some(Ok(format!("Valid Checksum ({})", state_name)));
                            }
                            Err(e) => {
                                self.gstin_verify_result = Some(Err(format!("Invalid: {}", e)));
                            }
                        }
                    }

                    if let Some(res) = &self.gstin_verify_result {
                        match res {
                            Ok(msg) => ui.label(RichText::new(msg).size(11.0).color(tokens.primary).strong()),
                            Err(msg) => ui.label(RichText::new(msg).size(11.0).color(tokens.danger_rose).strong()),
                        };
                    }
                });
            });

            ui.add_space(8.0);

            // Party List Grid Card
            let parties = db.list_parties(self.filter_party_type, &self.search_query).unwrap_or_default();

            card_frame(tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                egui::ScrollArea::vertical()
                    .id_salt("parties_grid_scroll")
                    .max_height(ui.available_height() - 20.0)
                    .show(ui, |ui| {
                        egui::Grid::new("parties_grid")
                            .striped(true)
                            .min_col_width(80.0)
                            .spacing(Vec2::new(14.0, 9.0))
                            .show(ui, |ui| {
                                ui.label(RichText::new("Party Name").strong().color(tokens.text_primary));
                                ui.label(RichText::new("Type").strong().color(tokens.text_muted));
                                ui.label(RichText::new("Phone").strong().color(tokens.text_muted));
                                ui.label(RichText::new("GSTIN").strong().color(tokens.text_muted));
                                ui.label(RichText::new("State").strong().color(tokens.text_muted));
                                ui.label(RichText::new("Current Balance ₹").strong().color(tokens.text_primary));
                                ui.label(RichText::new("Credit Limit ₹").strong().color(tokens.text_muted));
                                ui.label(RichText::new("Aging Analysis (0-30 / 31-60 / 61-90 / 90+)").strong().color(tokens.text_muted));
                                ui.end_row();

                                for p in &parties {
                                    ui.label(RichText::new(&p.name).strong().color(tokens.text_primary));

                                    let (type_bg, type_fg) = match p.party_type {
                                        PartyType::Customer => (tokens.primary.linear_multiply(0.2), tokens.primary),
                                        PartyType::Supplier => (tokens.accent_indigo.linear_multiply(0.2), tokens.accent_indigo),
                                        PartyType::Both => (tokens.accent_cyan.linear_multiply(0.2), tokens.accent_cyan),
                                    };
                                    status_badge(ui, &p.party_type.to_string(), type_bg, type_fg);

                                    ui.label(RichText::new(&p.phone).color(tokens.text_secondary));
                                    ui.label(RichText::new(&p.gstin).monospace().size(11.5).color(tokens.accent_cyan));
                                    let state_label = get_state_name(&p.state_code).unwrap_or(&p.state_code);
                                    ui.label(RichText::new(state_label).color(tokens.text_secondary));

                                    let bal_color = if p.current_balance > dec!(0) {
                                        tokens.warning_amber // Due from customer
                                    } else if p.current_balance < dec!(0) {
                                        tokens.danger_rose   // Payable to supplier
                                    } else {
                                        tokens.primary       // Clear
                                    };
                                    ui.label(RichText::new(format!("₹ {:.2}", p.current_balance)).color(bal_color).strong());
                                    ui.label(RichText::new(format!("₹ {:.2}", p.credit_limit)).color(tokens.text_secondary));

                                    // Real-time aging
                                    if let Ok(aging) = db.get_party_aging(&p.id) {
                                        ui.label(
                                            RichText::new(format!(
                                                "₹{:.0} / ₹{:.0} / ₹{:.0} / ₹{:.0}",
                                                aging.current_0_30, aging.days_31_60, aging.days_61_90, aging.days_90_plus
                                            ))
                                            .color(tokens.text_secondary),
                                        );
                                    } else {
                                        ui.label(RichText::new("-").color(tokens.text_muted));
                                    }
                                    ui.end_row();
                                }
                            });
                    });
            });
        });

        // Add Party Dialog
        if self.is_add_dialog_open {
            egui::Window::new("Add Customer or Vendor Master")
                .collapsible(false)
                .resizable(false)
                .default_size([460.0, 440.0])
                .show(ui.ctx(), |ui| {
                    ui.label(RichText::new("Party Identity").strong().color(tokens.primary));
                    ui.horizontal(|ui| {
                        ui.label("Party Name*:");
                        ui.text_edit_singleline(&mut self.form_name);
                    });
                    ui.horizontal(|ui| {
                        ui.label("Party Type:");
                        ui.selectable_value(&mut self.form_type, PartyType::Customer, "Customer");
                        ui.selectable_value(&mut self.form_type, PartyType::Supplier, "Supplier");
                        ui.selectable_value(&mut self.form_type, PartyType::Both, "Both");
                    });
                    ui.horizontal(|ui| {
                        ui.label("Phone:");
                        ui.text_edit_singleline(&mut self.form_phone);
                        ui.label("Email:");
                        ui.text_edit_singleline(&mut self.form_email);
                    });
                    ui.horizontal(|ui| {
                        ui.label("GSTIN:");
                        ui.text_edit_singleline(&mut self.form_gstin);
                    });
                    ui.horizontal(|ui| {
                        ui.label("State Code (2 Digits):");
                        ui.text_edit_singleline(&mut self.form_state);
                        ui.label("Credit Limit:");
                        ui.text_edit_singleline(&mut self.form_credit_limit);
                    });
                    ui.horizontal(|ui| {
                        ui.label("Address:");
                        ui.text_edit_singleline(&mut self.form_billing_addr);
                    });

                    ui.add_space(10.0);
                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.add(
                            egui::Button::new(RichText::new("Save Party Record").size(11.5).strong().color(Color32::WHITE))
                                .fill(tokens.primary),
                        ).clicked() {
                            if !self.form_name.trim().is_empty() {
                                let party = Party {
                                    id: format!("PARTY_{}", Utc::now().timestamp_nanos_opt().unwrap_or(0)),
                                    name: self.form_name.clone(),
                                    party_type: self.form_type,
                                    phone: self.form_phone.clone(),
                                    email: self.form_email.clone(),
                                    gstin: self.form_gstin.clone(),
                                    pan: if self.form_gstin.len() >= 12 { self.form_gstin[2..12].to_string() } else { String::new() },
                                    billing_address: self.form_billing_addr.clone(),
                                    shipping_address: self.form_billing_addr.clone(),
                                    state_code: if self.form_state.is_empty() { "27".to_string() } else { self.form_state.clone() },
                                    credit_limit: Decimal::from_str(&self.form_credit_limit).unwrap_or(dec!(0)),
                                    opening_balance: dec!(0),
                                    current_balance: dec!(0),
                                    created_at: Utc::now().naive_utc(),
                                };

                                match db.insert_party(&party) {
                                    Ok(_) => {
                                        self.status_message = Some(format!("Added party: {}", party.name));
                                        self.is_add_dialog_open = false;
                                        self.form_name.clear();
                                    }
                                    Err(e) => {
                                        self.status_message = Some(format!("Error: {}", e));
                                    }
                                }
                            }
                        }
                        if ui.button("Cancel").clicked() {
                            self.is_add_dialog_open = false;
                        }
                    });
                });
        }
    }
}
