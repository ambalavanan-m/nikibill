use chrono::Utc;
use egui::{Color32, Key, Margin, Panel, RichText, Stroke, Vec2};
use nikibill_db::Database;

use crate::billing_screen::BillingScreen;
use crate::cash_bank_screen::CashBankScreen;
use crate::command_palette::{CommandPalette, NavigationTarget};
use crate::inventory_screen::InventoryScreen;
use crate::ocr_screen::OcrScreen;
use crate::parties_screen::PartiesScreen;
use crate::pos_screen::PosScreen;
use crate::purchases_screen::PurchasesScreen;
use crate::reports_screen::ReportsScreen;
use crate::settings_screen::SettingsScreen;
use crate::theme::{apply_theme_profile, card_frame, ThemeProfile, ThemeTokens};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActiveModule {
    PosCheckout,
    Billing,
    Inventory,
    Parties,
    Purchases,
    CashBank,
    Reports,
    Ocr,
    Settings,
}

pub struct CraftPosApp {
    pub db: Database,
    pub active_module: ActiveModule,
    pub current_theme: ThemeProfile,
    pub command_palette: CommandPalette,
    pub pos_screen: PosScreen,
    pub billing_screen: BillingScreen,
    pub inventory_screen: InventoryScreen,
    pub parties_screen: PartiesScreen,
    pub purchases_screen: PurchasesScreen,
    pub cash_bank_screen: CashBankScreen,
    pub reports_screen: ReportsScreen,
    pub ocr_screen: OcrScreen,
    pub settings_screen: SettingsScreen,
    pub is_theme_applied: bool,
}

impl CraftPosApp {
    pub fn new(db: Database) -> Self {
        Self {
            db,
            active_module: ActiveModule::PosCheckout,
            current_theme: ThemeProfile::EmeraldExecutive,
            command_palette: CommandPalette::default(),
            pos_screen: PosScreen::default(),
            billing_screen: BillingScreen::default(),
            inventory_screen: InventoryScreen::default(),
            parties_screen: PartiesScreen::default(),
            purchases_screen: PurchasesScreen::default(),
            cash_bank_screen: CashBankScreen::default(),
            reports_screen: ReportsScreen::default(),
            ocr_screen: OcrScreen::default(),
            settings_screen: SettingsScreen::default(),
            is_theme_applied: false,
        }
    }
}

impl eframe::App for CraftPosApp {
    fn logic(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        ctx.send_viewport_cmd(egui::ViewportCommand::Visible(true));
        ctx.send_viewport_cmd(egui::ViewportCommand::Focus);
        ctx.request_repaint();
    }

    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        let ctx = ui.ctx().clone();
        if !self.is_theme_applied {
            apply_theme_profile(&ctx, self.current_theme);
            self.is_theme_applied = true;
            ctx.send_viewport_cmd(egui::ViewportCommand::Visible(true));
            ctx.send_viewport_cmd(egui::ViewportCommand::Focus);
            ctx.request_repaint();
        }

        let tokens = ThemeTokens::from_profile(self.current_theme);

        // Global Hotkeys F1 - F9
        ctx.input(|i| {
            if i.key_pressed(Key::F1) {
                self.active_module = ActiveModule::PosCheckout;
            } else if i.key_pressed(Key::F2) {
                self.active_module = ActiveModule::Billing;
            } else if i.key_pressed(Key::F3) {
                self.active_module = ActiveModule::Inventory;
            } else if i.key_pressed(Key::F4) {
                self.active_module = ActiveModule::Parties;
            } else if i.key_pressed(Key::F5) && self.active_module != ActiveModule::PosCheckout {
                self.active_module = ActiveModule::Purchases;
            } else if i.key_pressed(Key::F6) {
                self.active_module = ActiveModule::CashBank;
            } else if i.key_pressed(Key::F7) {
                self.active_module = ActiveModule::Reports;
            } else if i.key_pressed(Key::F8) {
                self.active_module = ActiveModule::Ocr;
            } else if i.key_pressed(Key::F9) {
                self.active_module = ActiveModule::Settings;
            }
        });

        // 1. Top Enterprise Header Bar
        Panel::top("top_header_panel").show(ui, |ui| {
            ui.add_space(2.0);
            ui.horizontal(|ui| {
                // Brand Logo Mark & Title
                ui.label(
                    RichText::new("⚡ NikiBill")
                        .size(20.0)
                        .color(tokens.primary)
                        .strong(),
                );

                egui::Frame::new()
                    .fill(tokens.bg_card_secondary)
                    .stroke(Stroke::new(1.0, tokens.border_subtle))
                    .corner_radius(egui::CornerRadius::same(4))
                    .inner_margin(Margin::symmetric(6, 2))
                    .show(ui, |ui| {
                        ui.label(
                            RichText::new("ENTERPRISE ERP")
                                .size(10.0)
                                .color(tokens.accent_cyan)
                                .strong(),
                        );
                    });

                ui.separator();

                // Global Search / Command Palette Trigger
                let search_btn = ui.add_sized(
                    Vec2::new(220.0, 26.0),
                    egui::Button::new(
                        RichText::new("🔍 Search actions (Ctrl+K)")
                            .size(12.0)
                            .color(tokens.text_secondary),
                    )
                    .fill(tokens.bg_card_secondary),
                );
                if search_btn.clicked() {
                    self.command_palette.is_open = true;
                }

                // Header Info Badges (Right-Aligned)
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    // Time Ticker
                    let time_str = Utc::now().format("%H:%M:%S UTC").to_string();
                    ui.label(RichText::new(time_str).size(12.0).monospace().color(tokens.text_muted));

                    ui.separator();

                    // SQLite WAL Mode Pill
                    egui::Frame::new()
                        .fill(tokens.primary.linear_multiply(0.15))
                        .stroke(Stroke::new(1.0, tokens.primary))
                        .corner_radius(egui::CornerRadius::same(12))
                        .inner_margin(Margin::symmetric(8, 3))
                        .show(ui, |ui| {
                            ui.label(
                                RichText::new("🟢 Offline WAL Engine")
                                    .size(11.0)
                                    .color(tokens.primary)
                                    .strong(),
                            );
                        });

                    // Active Counter Terminal
                    egui::Frame::new()
                        .fill(tokens.bg_card_secondary)
                        .stroke(Stroke::new(1.0, tokens.border_subtle))
                        .corner_radius(egui::CornerRadius::same(12))
                        .inner_margin(Margin::symmetric(8, 3))
                        .show(ui, |ui| {
                            ui.label(
                                RichText::new("🖥 Terminal #01")
                                    .size(11.0)
                                    .color(tokens.text_secondary),
                            );
                        });
                });
            });
            ui.add_space(2.0);
        });

        // 2. Left Modern Sidebar Navigation
        Panel::left("left_sidebar_nav")
            .resizable(false)
            .default_size(210.0)
            .show(ui, |ui| {
                ui.add_space(6.0);

                // Section 1: Sales & Transactions
                ui.label(
                    RichText::new("SALES & BILLING")
                        .size(10.0)
                        .color(tokens.text_muted)
                        .strong(),
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::PosCheckout,
                    "⚡",
                    "POS Checkout",
                    "F1",
                    &tokens,
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Billing,
                    "📄",
                    "Tax Invoices",
                    "F2",
                    &tokens,
                );

                ui.add_space(8.0);
                ui.separator();
                ui.add_space(4.0);

                // Section 2: Catalog & Master Data
                ui.label(
                    RichText::new("INVENTORY & CRM")
                        .size(10.0)
                        .color(tokens.text_muted)
                        .strong(),
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Inventory,
                    "📦",
                    "Item Master",
                    "F3",
                    &tokens,
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Parties,
                    "👥",
                    "Parties / CRM",
                    "F4",
                    &tokens,
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Purchases,
                    "🛒",
                    "Purchase & POs",
                    "F5",
                    &tokens,
                );

                ui.add_space(8.0);
                ui.separator();
                ui.add_space(4.0);

                // Section 3: Accounts & Compliance
                ui.label(
                    RichText::new("ACCOUNTING & TAX")
                        .size(10.0)
                        .color(tokens.text_muted)
                        .strong(),
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::CashBank,
                    "💳",
                    "Cash & Bank",
                    "F6",
                    &tokens,
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Reports,
                    "📊",
                    "Reports & GST",
                    "F7",
                    &tokens,
                );

                ui.add_space(8.0);
                ui.separator();
                ui.add_space(4.0);

                // Section 4: Utilities & System
                ui.label(
                    RichText::new("UTILITIES")
                        .size(10.0)
                        .color(tokens.text_muted)
                        .strong(),
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Ocr,
                    "📷",
                    "OCR Bill Scanner",
                    "F8",
                    &tokens,
                );
                render_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Settings,
                    "⚙",
                    "Settings & Theme",
                    "F9",
                    &tokens,
                );

                // Sidebar Bottom Cashier Card
                ui.with_layout(egui::Layout::bottom_up(egui::Align::LEFT), |ui| {
                    ui.add_space(8.0);
                    card_frame(&tokens).show(ui, |ui| {
                        ui.set_width(190.0);
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("👤").size(16.0));
                            ui.vertical(|ui| {
                                ui.label(
                                    RichText::new("Admin Cashier")
                                        .size(12.0)
                                        .strong()
                                        .color(tokens.text_primary),
                                );
                                ui.label(
                                    RichText::new("Shift: Morning 01")
                                        .size(10.0)
                                        .color(tokens.text_muted),
                                );
                            });
                        });
                    });
                });
            });

        // 3. Bottom Modern Status Bar
        Panel::bottom("bottom_status_bar").show(ui, |ui| {
            ui.add_space(2.0);
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new("Status: Ready | Zero-Panic Engine | GST Compliant")
                        .size(11.0)
                        .color(tokens.text_secondary),
                );

                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    ui.label(
                        RichText::new("🖨 Thermal: Ready  |  ⚖ Scale: COM1  |  🏷 Scanner: Ready")
                            .size(11.0)
                            .color(tokens.text_muted),
                    );
                });
            });
            ui.add_space(2.0);
        });

        // 4. Central Content Workspace
        egui::CentralPanel::default().show(ui, |ui| {
            match self.active_module {
                ActiveModule::PosCheckout => self.pos_screen.ui(ui, &self.db),
                ActiveModule::Billing => self.billing_screen.ui(ui, &self.db),
                ActiveModule::Inventory => self.inventory_screen.ui(ui, &self.db),
                ActiveModule::Parties => self.parties_screen.ui(ui, &self.db),
                ActiveModule::Purchases => self.purchases_screen.ui(ui, &self.db),
                ActiveModule::CashBank => self.cash_bank_screen.ui(ui, &self.db),
                ActiveModule::Reports => self.reports_screen.ui(ui, &self.db),
                ActiveModule::Ocr => self.ocr_screen.ui(ui, &self.db),
                ActiveModule::Settings => {
                    let mut theme = self.current_theme;
                    self.settings_screen.ui(ui, &self.db, &mut theme);
                    if theme != self.current_theme {
                        self.current_theme = theme;
                        self.is_theme_applied = false; // Trigger immediate visual refresh
                    }
                }
            }
        });

        // Command Palette Overlay
        if let Some(target) = self.command_palette.ui(&ctx) {
            self.active_module = match target {
                NavigationTarget::PosCheckout => ActiveModule::PosCheckout,
                NavigationTarget::Billing => ActiveModule::Billing,
                NavigationTarget::Inventory => ActiveModule::Inventory,
                NavigationTarget::Parties => ActiveModule::Parties,
                NavigationTarget::Purchases => ActiveModule::Purchases,
                NavigationTarget::CashBank => ActiveModule::CashBank,
                NavigationTarget::Reports => ActiveModule::Reports,
                NavigationTarget::Ocr => ActiveModule::Ocr,
                NavigationTarget::Settings => ActiveModule::Settings,
            };
        }
    }
}

fn render_nav_item(
    ui: &mut egui::Ui,
    current_module: &mut ActiveModule,
    target: ActiveModule,
    icon: &str,
    label: &str,
    hotkey: &str,
    tokens: &ThemeTokens,
) {
    let is_selected = *current_module == target;
    let bg_color = if is_selected {
        tokens.primary.linear_multiply(0.20)
    } else {
        Color32::TRANSPARENT
    };
    let border_stroke = if is_selected {
        Stroke::new(1.0, tokens.primary)
    } else {
        Stroke::NONE
    };
    let text_color = if is_selected {
        tokens.text_primary
    } else {
        tokens.text_secondary
    };

    let frame = egui::Frame::new()
        .fill(bg_color)
        .stroke(border_stroke)
        .corner_radius(egui::CornerRadius::same(6))
        .inner_margin(Margin::symmetric(8, 6));

    let response = frame
        .show(ui, |ui| {
            ui.set_width(190.0);
            ui.horizontal(|ui| {
                ui.label(RichText::new(icon).size(14.0));
                ui.label(RichText::new(label).size(12.5).strong().color(text_color));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    ui.label(
                        RichText::new(hotkey)
                            .size(10.0)
                            .monospace()
                            .color(if is_selected { tokens.primary } else { tokens.text_muted }),
                    );
                });
            });
        })
        .response;

    if response.interact(egui::Sense::click()).clicked() {
        *current_module = target;
    }
}
