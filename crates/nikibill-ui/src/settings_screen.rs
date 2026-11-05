use egui::{Color32, RichText, Ui};
use nikibill_core::CompanyProfile;
use nikibill_db::Database;
use nikibill_hardware::{ScaleConfig, ScaleReader};

use crate::theme::{card_frame, ThemeProfile, ThemeTokens};

pub struct SettingsScreen {
    pub profile: CompanyProfile,
    pub scale_port: String,
    pub scale_baud: u32,
    pub scale_test_result: Option<String>,
    pub backup_path_input: String,
    pub status_message: Option<String>,
    pub is_loaded: bool,
}

impl Default for SettingsScreen {
    fn default() -> Self {
        Self {
            profile: CompanyProfile::default(),
            scale_port: "COM1".to_string(),
            scale_baud: 9600,
            scale_test_result: None,
            backup_path_input: "craftpos_backup.db".to_string(),
            status_message: None,
            is_loaded: false,
        }
    }
}

impl SettingsScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database, current_theme: &mut ThemeProfile) {
        if !self.is_loaded {
            if let Ok(p) = db.get_company_profile() {
                self.profile = p;
                self.is_loaded = true;
            }
        }

        let tokens = ThemeTokens::from_profile(*current_theme);

        ui.vertical(|ui| {
            // Header
            ui.horizontal(|ui| {
                ui.heading(RichText::new("⚙ Settings, Theme & Configuration").color(tokens.text_primary));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if let Some(msg) = &self.status_message {
                        ui.label(RichText::new(msg).color(tokens.primary).strong());
                    }
                });
            });
            ui.separator();

            // Theme Selection Section
            card_frame(&tokens).show(ui, |ui| {
                ui.horizontal(|ui| {
                    ui.label(RichText::new("🎨 Color Palette & Theme:").strong().color(tokens.text_primary));
                    ui.add_space(8.0);
                    ui.selectable_value(current_theme, ThemeProfile::EmeraldExecutive, "🌿 Emerald Executive (Default)");
                    ui.selectable_value(current_theme, ThemeProfile::ModernIndigo, "🔮 Modern Indigo");
                    ui.selectable_value(current_theme, ThemeProfile::CyberAmber, "⚡ Cyber Amber");
                    ui.selectable_value(current_theme, ThemeProfile::NordicSlate, "❄ Nordic Slate");
                });
            });

            ui.add_space(8.0);

            ui.columns(2, |cols| {
                // Column 1: Store & GST Settings
                cols[0].vertical(|ui| {
                    card_frame(&tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.label(RichText::new("Store & GST Details").strong().size(15.0).color(tokens.primary));
                        ui.separator();

                        ui.horizontal(|ui| {
                            ui.label("Business Name:");
                            ui.text_edit_singleline(&mut self.profile.business_name);
                        });
                        ui.horizontal(|ui| {
                            ui.label("Trade Name:");
                            ui.text_edit_singleline(&mut self.profile.trade_name);
                        });
                        ui.horizontal(|ui| {
                            ui.label("Store GSTIN:");
                            ui.text_edit_singleline(&mut self.profile.gstin);
                        });
                        ui.horizontal(|ui| {
                            ui.label("State Code:");
                            ui.text_edit_singleline(&mut self.profile.state_code);
                        });
                        ui.horizontal(|ui| {
                            ui.label("Address:");
                            ui.text_edit_singleline(&mut self.profile.address);
                        });
                        ui.horizontal(|ui| {
                            ui.label("Phone:");
                            ui.text_edit_singleline(&mut self.profile.phone);
                        });
                        ui.horizontal(|ui| {
                            ui.label("UPI ID:");
                            ui.text_edit_singleline(&mut self.profile.upi_id);
                        });

                        ui.separator();
                        ui.label(RichText::new("Bank Account Details").strong().color(tokens.text_primary));
                        ui.horizontal(|ui| {
                            ui.label("Bank Name:");
                            ui.text_edit_singleline(&mut self.profile.bank_name);
                        });
                        ui.horizontal(|ui| {
                            ui.label("Account No:");
                            ui.text_edit_singleline(&mut self.profile.bank_account_no);
                        });
                        ui.horizontal(|ui| {
                            ui.label("IFSC Code:");
                            ui.text_edit_singleline(&mut self.profile.bank_ifsc);
                        });

                        ui.add_space(8.0);
                        if ui.button(RichText::new("💾 Save Company Profile").strong().color(Color32::WHITE)).clicked() {
                            match db.save_company_profile(&self.profile) {
                                Ok(_) => {
                                    self.status_message = Some("Saved store profile successfully".into());
                                }
                                Err(e) => {
                                    self.status_message = Some(format!("Error saving profile: {}", e));
                                }
                            }
                        }
                    });
                });

                // Column 2: Hardware COM Port & Database Backup
                cols[1].vertical(|ui| {
                    card_frame(&tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.label(RichText::new("Hardware & Scale COM Ports").strong().size(15.0).color(tokens.accent_cyan));
                        ui.separator();

                        let ports = ScaleReader::list_available_ports();
                        ui.horizontal(|ui| {
                            ui.label("Detected COM Ports:");
                            if ports.is_empty() {
                                ui.label("(No physical COM ports detected)");
                            } else {
                                ui.label(ports.join(", "));
                            }
                        });

                        ui.horizontal(|ui| {
                            ui.label("Scale Port:");
                            ui.text_edit_singleline(&mut self.scale_port);
                            ui.label("Baud:");
                            ui.label(format!("{}", self.scale_baud));
                        });

                        if ui.button("⚡ Test Scale Reading").clicked() {
                            let reader = ScaleReader::new(ScaleConfig {
                                port_name: self.scale_port.clone(),
                                baud_rate: self.scale_baud,
                                timeout_ms: 300,
                            });
                            match reader.read_weight() {
                                Ok(w) => self.scale_test_result = Some(format!("✅ Live Scale Weight: {} kg", w)),
                                Err(_) => {
                                    let mock = ScaleReader::read_mock_weight(rust_decimal_macros::dec!(1.500));
                                    self.scale_test_result = Some(format!("⚠️ Hardware port unavailable. Fallback mock weight: {} kg", mock));
                                }
                            }
                        }

                        if let Some(res) = &self.scale_test_result {
                            ui.label(RichText::new(res).color(tokens.primary).strong());
                        }

                        ui.add_space(8.0);
                        ui.label(RichText::new("Database Backup & Maintenance").strong().size(15.0).color(tokens.warning_amber));
                        ui.separator();

                        ui.horizontal(|ui| {
                            ui.label("Backup File Path:");
                            ui.text_edit_singleline(&mut self.backup_path_input);
                        });

                        ui.horizontal(|ui| {
                            if ui.button("1-Click SQLite Backup").clicked() {
                                match db.backup(&self.backup_path_input) {
                                    Ok(_) => self.status_message = Some(format!("Backup created: {}", self.backup_path_input)),
                                    Err(e) => self.status_message = Some(format!("Backup error: {}", e)),
                                }
                            }

                            if ui.button("Restore Backup").clicked() {
                                match db.restore(&self.backup_path_input) {
                                    Ok(_) => self.status_message = Some("Database restored successfully".into()),
                                    Err(e) => self.status_message = Some(format!("Restore error: {}", e)),
                                }
                            }

                            if ui.button("Re-Seed Demo Data").clicked() {
                                match db.seed_demo_data() {
                                    Ok(_) => self.status_message = Some("Seeded initial items and parties".into()),
                                    Err(e) => self.status_message = Some(format!("Seed error: {}", e)),
                                }
                            }
                        });
                    });
                });
            });
        });
    }
}
