use chrono::Utc;
use egui::{Color32, RichText, Ui};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use std::str::FromStr;

use nikibill_core::*;
use nikibill_db::Database;

pub struct PartiesScreen {
    pub search_query: String,
    pub filter_party_type: Option<PartyType>,
    pub is_add_dialog_open: bool,
    pub status_message: Option<String>,

    // GSTIN verify tool
    pub gstin_input: String,
    pub gstin_verify_result: Option<Result<String, String>>,

    // Form
    pub form_name: String,
    pub form_type: PartyType,
    pub form_phone: String,
    pub form_email: String,
    pub form_gstin: String,
    pub form_pan: String,
    pub form_state: String,
    pub form_billing_addr: String,
    pub form_credit_limit: String,
}

impl Default for PartiesScreen {
    fn default() -> Self {
        Self {
            search_query: String::new(),
            filter_party_type: None,
            is_add_dialog_open: false,
            status_message: None,

            gstin_input: "27AABCU9603R1ZM".to_string(),
            gstin_verify_result: None,

            form_name: String::new(),
            form_type: PartyType::Customer,
            form_phone: String::new(),
            form_email: String::new(),
            form_gstin: String::new(),
            form_pan: String::new(),
            form_state: "27".to_string(),
            form_billing_addr: String::new(),
            form_credit_limit: "50000.00".to_string(),
        }
    }
}

impl PartiesScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database) {
        ui.vertical(|ui| {
            ui.horizontal(|ui| {
                ui.heading("Parties (Customers & Vendors) CRM");
                ui.separator();

                ui.label("Filter:");
                ui.selectable_value(&mut self.filter_party_type, None, "All");
                ui.selectable_value(&mut self.filter_party_type, Some(PartyType::Customer), "Customers");
                ui.selectable_value(&mut self.filter_party_type, Some(PartyType::Supplier), "Suppliers");

                ui.separator();
                ui.label("Search:");
                ui.add_sized([180.0, 24.0], egui::TextEdit::singleline(&mut self.search_query));

                ui.separator();
                if ui.button(RichText::new("+ Add New Party").strong().color(Color32::WHITE)).clicked() {
                    self.is_add_dialog_open = true;
                }
            });

            if let Some(msg) = &self.status_message {
                ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)));
            }

            ui.separator();

            // GSTIN Instant Checksum Verifier Widget
            ui.horizontal(|ui| {
                ui.label(RichText::new("GSTIN Verifier:").strong());
                ui.add_sized([160.0, 22.0], egui::TextEdit::singleline(&mut self.gstin_input));
                if ui.button("Verify Checksum").clicked() {
                    match validate_gstin(&self.gstin_input) {
                        Ok(_) => {
                            let state_name = get_state_name(&self.gstin_input[0..2]).unwrap_or("Unknown State");
                            self.gstin_verify_result = Some(Ok(format!("✅ Valid GSTIN for {}", state_name)));
                        }
                        Err(e) => {
                            self.gstin_verify_result = Some(Err(format!("❌ Invalid: {}", e)));
                        }
                    }
                }

                if let Some(res) = &self.gstin_verify_result {
                    match res {
                        Ok(msg) => ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)).strong()),
                        Err(msg) => ui.label(RichText::new(msg).color(Color32::from_rgb(244, 63, 94)).strong()),
                    };
                }
            });

            ui.separator();

            // Party List Grid
            let parties = db.list_parties(self.filter_party_type, &self.search_query).unwrap_or_default();

            egui::ScrollArea::vertical().max_height(450.0).show(ui, |ui| {
                egui::Grid::new("parties_grid")
                    .striped(true)
                    .min_col_width(80.0)
                    .spacing([12.0, 6.0])
                    .show(ui, |ui| {
                        ui.label(RichText::new("Party Name").strong());
                        ui.label(RichText::new("Type").strong());
                        ui.label(RichText::new("Phone").strong());
                        ui.label(RichText::new("GSTIN").strong());
                        ui.label(RichText::new("State").strong());
                        ui.label(RichText::new("Current Balance").strong());
                        ui.label(RichText::new("Credit Limit").strong());
                        ui.label(RichText::new("Aging (0-30 / 31-60 / 61-90 / 90+)").strong());
                        ui.end_row();

                        for p in &parties {
                            ui.label(RichText::new(&p.name).strong());
                            ui.label(p.party_type.to_string());
                            ui.label(&p.phone);
                            ui.label(&p.gstin);
                            let state_label = get_state_name(&p.state_code).unwrap_or(&p.state_code);
                            ui.label(state_label);

                            let bal_color = if p.current_balance > dec!(0) {
                                Color32::from_rgb(245, 158, 11) // Due from customer
                            } else if p.current_balance < dec!(0) {
                                Color32::from_rgb(244, 63, 94) // Payable to supplier
                            } else {
                                Color32::from_rgb(16, 185, 129)
                            };
                            ui.label(RichText::new(format!("₹{:.2}", p.current_balance)).color(bal_color).strong());
                            ui.label(format!("₹{:.2}", p.credit_limit));

                            // Real-time aging
                            if let Ok(aging) = db.get_party_aging(&p.id) {
                                ui.label(format!(
                                    "₹{:.0} / ₹{:.0} / ₹{:.0} / ₹{:.0}",
                                    aging.current_0_30, aging.days_31_60, aging.days_61_90, aging.days_90_plus
                                ));
                            } else {
                                ui.label("-");
                            }
                            ui.end_row();
                        }
                    });
            });
        });

        // Add Party Dialog
        if self.is_add_dialog_open {
            egui::Window::new("Add Customer or Vendor")
                .collapsible(false)
                .resizable(false)
                .default_size([440.0, 420.0])
                .show(ui.ctx(), |ui| {
                    ui.horizontal(|ui| {
                        ui.label("Name*:");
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

                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.button(RichText::new("Save Party").strong().color(Color32::WHITE)).clicked() {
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
