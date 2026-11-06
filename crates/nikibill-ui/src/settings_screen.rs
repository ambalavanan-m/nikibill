use egui::{Color32, RichText, Ui};
use nikibill_core::CompanyProfile;
use nikibill_db::Database;
use nikibill_hardware::{ScaleConfig, ScaleReader};

use crate::theme::{card_frame, status_badge, ThemeProfile, ThemeTokens};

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
    pub fn ui(&mut self, ui: &mut Ui, db: &Database, current_theme: &mut ThemeProfile, tokens: &ThemeTokens) {
        if !self.is_loaded {
            if let Ok(p) = db.get_company_profile() {
                self.profile = p;
                self.is_loaded = true;
            }
        }

        ui.vertical(|ui| {
            // Header
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new("Settings, Theme & Hardware Configuration")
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

            // Theme Selection Section
            card_frame(tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal_wrapped(|ui| {
                    ui.label(RichText::new("Color Palette & Theme:").size(11.5).strong().color(tokens.text_primary));
                    ui.add_space(8.0);

                    render_theme_pill(ui, current_theme, ThemeProfile::EmeraldExecutive, "Emerald Executive", Color32::from_rgb(16, 185, 129), tokens);
                    render_theme_pill(ui, current_theme, ThemeProfile::ModernIndigo, "Modern Indigo", Color32::from_rgb(99, 102, 241), tokens);
                    render_theme_pill(ui, current_theme, ThemeProfile::CyberAmber, "Cyber Amber", Color32::from_rgb(245, 158, 11), tokens);
                    render_theme_pill(ui, current_theme, ThemeProfile::NordicSlate, "Nordic Slate", Color32::from_rgb(56, 189, 248), tokens);
                    render_theme_pill(ui, current_theme, ThemeProfile::CleanLight, "Clean Light", Color32::from_rgb(5, 150, 105), tokens);
                });
            });

            ui.add_space(8.0);

            ui.columns(2, |cols| {
                // Column 1: Store & GST Settings
                cols[0].vertical(|ui| {
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Store & GST Details").strong().size(13.5).color(tokens.primary));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                status_badge(ui, "Tax Invoicing Identity", tokens.primary.linear_multiply(0.18), tokens.primary);
                            });
                        });
                        ui.separator();

                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Business Name:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.business_name);
                        });
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Trade Name:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.trade_name);
                        });
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Store GSTIN:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.gstin);
                        });
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("State Code:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.state_code);
                        });
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Address:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.address);
                        });
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Phone:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.phone);
                        });
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("UPI ID:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.upi_id);
                        });

                        ui.separator();
                        ui.label(RichText::new("Bank Account Details").size(11.5).strong().color(tokens.text_primary));
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Bank Name:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.bank_name);
                        });
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Account No:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.bank_account_no);
                        });
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("IFSC Code:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.profile.bank_ifsc);
                        });

                        ui.add_space(8.0);
                        if ui.add(
                            egui::Button::new(RichText::new("Save Company Profile").size(11.5).strong().color(Color32::WHITE))
                                .fill(tokens.primary),
                        ).clicked() {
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
                    card_frame(tokens).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Hardware & Scale COM Ports").strong().size(13.5).color(tokens.accent_cyan));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                status_badge(ui, "RS-232 / COM", tokens.accent_cyan.linear_multiply(0.18), tokens.accent_cyan);
                            });
                        });
                        ui.separator();

                        let ports = ScaleReader::list_available_ports();
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Detected COM Ports:").size(11.0).color(tokens.text_secondary));
                            if ports.is_empty() {
                                ui.label(RichText::new("(No physical COM ports detected)").size(11.0).color(tokens.text_muted));
                            } else {
                                ui.label(RichText::new(ports.join(", ")).size(11.0).strong().color(tokens.accent_cyan));
                            }
                        });

                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Scale Port:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.scale_port);
                            ui.label(RichText::new("Baud:").size(11.0).color(tokens.text_secondary));
                            ui.label(RichText::new(format!("{}", self.scale_baud)).size(11.0).strong().color(tokens.text_primary));
                        });

                        if ui.add(
                            egui::Button::new(RichText::new("Test Scale Reading").size(11.0).strong().color(tokens.accent_cyan))
                                .fill(tokens.bg_card_secondary),
                        ).clicked() {
                            let reader = ScaleReader::new(ScaleConfig {
                                port_name: self.scale_port.clone(),
                                baud_rate: self.scale_baud,
                                timeout_ms: 300,
                            });
                            match reader.read_weight() {
                                Ok(w) => self.scale_test_result = Some(format!("Live Scale Weight: {} kg", w)),
                                Err(_) => {
                                    let mock = ScaleReader::read_mock_weight(rust_decimal_macros::dec!(1.500));
                                    self.scale_test_result = Some(format!("Hardware port unavailable. Fallback mock weight: {} kg", mock));
                                }
                            }
                        }

                        if let Some(res) = &self.scale_test_result {
                            ui.label(RichText::new(res).size(11.0).color(tokens.primary).strong());
                        }

                        ui.add_space(8.0);
                        ui.label(RichText::new("Database Backup & Maintenance").strong().size(13.5).color(tokens.warning_amber));
                        ui.separator();

                        ui.horizontal(|ui| {
                            ui.label(RichText::new("Backup File Path:").size(11.0).color(tokens.text_secondary));
                            ui.text_edit_singleline(&mut self.backup_path_input);
                        });

                        ui.horizontal(|ui| {
                            if ui.add(
                                egui::Button::new(RichText::new("1-Click Backup").size(11.0).strong().color(tokens.text_primary))
                                    .fill(tokens.bg_card_secondary),
                            ).clicked() {
                                match db.backup(&self.backup_path_input) {
                                    Ok(_) => self.status_message = Some(format!("Backup created: {}", self.backup_path_input)),
                                    Err(e) => self.status_message = Some(format!("Backup error: {}", e)),
                                }
                            }

                            if ui.add(
                                egui::Button::new(RichText::new("Restore Backup").size(11.0).strong().color(tokens.text_primary))
                                    .fill(tokens.bg_card_secondary),
                            ).clicked() {
                                match db.restore(&self.backup_path_input) {
                                    Ok(_) => self.status_message = Some("Database restored successfully".into()),
                                    Err(e) => self.status_message = Some(format!("Restore error: {}", e)),
                                }
                            }

                            if ui.add(
                                egui::Button::new(RichText::new("Re-Seed Demo Data").size(11.0).strong().color(tokens.accent_indigo))
                                    .fill(tokens.bg_card_secondary),
                            ).clicked() {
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

fn render_theme_pill(
    ui: &mut Ui,
    current_theme: &mut ThemeProfile,
    target: ThemeProfile,
    label: &str,
    accent: Color32,
    tokens: &ThemeTokens,
) {
    let is_selected = *current_theme == target;
    let bg = if is_selected {
        accent.linear_multiply(0.20)
    } else {
        tokens.bg_card_secondary
    };
    let stroke = if is_selected {
        egui::Stroke::new(1.5, accent)
    } else {
        egui::Stroke::new(1.0, tokens.border_subtle)
    };

    let frame = egui::Frame::new()
        .fill(bg)
        .stroke(stroke)
        .corner_radius(egui::CornerRadius::same(6))
        .inner_margin(egui::Margin::symmetric(10, 6));

    let res = frame.show(ui, |ui| {
        ui.horizontal(|ui| {
            egui::Frame::new()
                .fill(accent)
                .corner_radius(egui::CornerRadius::same(4))
                .inner_margin(egui::Margin::same(4))
                .show(ui, |_| {});
            ui.label(RichText::new(label).size(12.0).strong().color(if is_selected { tokens.text_primary } else { tokens.text_secondary }));
        });
    }).response;

    if res.interact(egui::Sense::click()).clicked() {
        *current_theme = target;
    }
}
