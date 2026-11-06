use chrono::Utc;
use egui::{Color32, Key, Margin, Panel, RichText, Stroke};
use nikibill_db::Database;

use crate::billing_screen::BillingScreen;
use crate::cash_bank_screen::CashBankScreen;
use crate::command_palette::{CommandPalette, NavigationTarget};
use crate::icons::{render_icon, Icon};
use crate::inventory_screen::InventoryScreen;
use crate::ocr_screen::OcrScreen;
use crate::parties_screen::PartiesScreen;
use crate::pos_screen::PosScreen;
use crate::purchases_screen::PurchasesScreen;
use crate::reports_screen::ReportsScreen;
use crate::settings_screen::SettingsScreen;
use crate::theme::{apply_theme_profile, hotkey_pill, ThemeProfile, ThemeTokens};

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
            current_theme: ThemeProfile::CleanLight,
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

        // 1. Top Enterprise Header Bar (aligned with reference design)
        Panel::top("top_header_panel")
            .frame(egui::Frame::new().fill(tokens.bg_base).inner_margin(Margin::symmetric(16, 10)))
            .show(ui, |ui| {
                ui.horizontal(|ui| {
                    // Logo Badge & Brand Mark
                    ui.horizontal(|ui| {
                        egui::Frame::new()
                            .fill(Color32::from_rgb(22, 28, 48))
                            .stroke(Stroke::new(1.0, Color32::from_rgb(16, 185, 129)))
                            .corner_radius(egui::CornerRadius::same(6))
                            .inner_margin(Margin::same(5))
                            .show(ui, |ui| {
                                render_icon(ui, Icon::Dashboard, 14.0, Color32::from_rgb(16, 185, 129));
                            });

                        ui.add_space(8.0);
                        ui.label(
                            RichText::new("NikiBill")
                                .size(18.0)
                                .color(Color32::WHITE)
                                .strong(),
                        );
                    });

                    ui.add_space(24.0);

                    // Search Pill Input (matching reference search box)
                    let search_frame = egui::Frame::new()
                        .fill(tokens.search_bg)
                        .corner_radius(egui::CornerRadius::same(7))
                        .inner_margin(Margin::symmetric(12, 6));

                    let search_btn = search_frame.show(ui, |ui| {
                        ui.set_width(240.0);
                        ui.horizontal(|ui| {
                            render_icon(ui, Icon::Search, 12.0, Color32::from_rgb(175, 180, 205));
                            ui.label(
                                RichText::new("Search actions (Ctrl+K)")
                                    .size(11.5)
                                    .color(Color32::from_rgb(175, 180, 205)),
                            );
                        });
                    }).response;

                    if search_btn.interact(egui::Sense::click()).clicked() {
                        self.command_palette.is_open = true;
                    }

                    // Header Right Profile (matching reference Sarah Snow / user avatar)
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        // Peach Rounded Square Avatar
                        egui::Frame::new()
                            .fill(tokens.avatar_bg)
                            .corner_radius(egui::CornerRadius::same(6))
                            .inner_margin(Margin::same(5))
                            .show(ui, |ui| {
                                render_icon(ui, Icon::User, 13.0, Color32::WHITE);
                            });

                        ui.add_space(8.0);

                        // User profile name with dropdown indicator
                        ui.label(
                            RichText::new("Admin Cashier ▾")
                                .size(12.0)
                                .color(Color32::from_rgb(235, 240, 255))
                                .strong(),
                        );

                        ui.add_space(12.0);
                        ui.separator();
                        ui.add_space(8.0);

                        // Live UTC Clock
                        let time_str = Utc::now().format("%H:%M UTC").to_string();
                        ui.label(RichText::new(time_str).size(11.0).monospace().color(tokens.text_muted));

                        ui.separator();

                        // WAL Engine Status Pill
                        egui::Frame::new()
                            .fill(Color32::from_rgb(26, 31, 55))
                            .stroke(Stroke::new(1.0, tokens.primary))
                            .corner_radius(egui::CornerRadius::same(8))
                            .inner_margin(Margin::symmetric(7, 2))
                            .show(ui, |ui| {
                                ui.horizontal(|ui| {
                                    render_icon(ui, Icon::Check, 9.0, tokens.primary);
                                    ui.label(
                                        RichText::new("WAL Engine")
                                            .size(10.0)
                                            .color(tokens.primary)
                                            .strong(),
                                    );
                                });
                            });
                    });
                });
            });

        // 2. Left Modern Sidebar Navigation (matching reference design)
        Panel::left("left_sidebar_nav")
            .resizable(false)
            .default_size(200.0)
            .frame(egui::Frame::new().fill(tokens.bg_base).inner_margin(Margin::symmetric(12, 10)))
            .show(ui, |ui| {
                ui.add_space(4.0);

                // Sales & Billing
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::PosCheckout,
                    Icon::Dashboard,
                    "Dashboard / POS",
                    "F1",
                    &tokens,
                );
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Billing,
                    Icon::Invoices,
                    "Tax Invoices",
                    "F2",
                    &tokens,
                );

                ui.add_space(6.0);

                // Catalog & Master
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Inventory,
                    Icon::Inventory,
                    "Item Master",
                    "F3",
                    &tokens,
                );
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Parties,
                    Icon::Parties,
                    "Parties / CRM",
                    "F4",
                    &tokens,
                );
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Purchases,
                    Icon::Purchases,
                    "Purchases & POs",
                    "F5",
                    &tokens,
                );

                ui.add_space(6.0);

                // Accounting & Tax
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::CashBank,
                    Icon::CashBank,
                    "Cash & Bank",
                    "F6",
                    &tokens,
                );
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Reports,
                    Icon::Reports,
                    "Analytics & Reports",
                    "F7",
                    &tokens,
                );

                ui.add_space(6.0);

                // Utilities & Settings
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Ocr,
                    Icon::Ocr,
                    "OCR Bill Scanner",
                    "F8",
                    &tokens,
                );
                render_reference_nav_item(
                    ui,
                    &mut self.active_module,
                    ActiveModule::Settings,
                    Icon::Settings,
                    "Settings",
                    "F9",
                    &tokens,
                );

                // Sidebar Footer: Version Tag (matching reference bottom)
                ui.with_layout(egui::Layout::bottom_up(egui::Align::Center), |ui| {
                    ui.add_space(10.0);
                    ui.label(
                        RichText::new("Version 1.0.1")
                            .size(10.0)
                            .color(Color32::from_rgb(115, 122, 155)),
                    );
                });
            });

        // 3. Central Content Workspace (Nested Rounded Card matching reference)
        egui::CentralPanel::default()
            .frame(egui::Frame::new().fill(tokens.bg_base).inner_margin(Margin { left: 4, right: 14, top: 2, bottom: 12 }))
            .show(ui, |ui| {
                egui::Frame::new()
                    .fill(tokens.bg_card)
                    .stroke(Stroke::new(1.0, tokens.border_subtle))
                    .corner_radius(egui::CornerRadius::same(18))
                    .inner_margin(Margin::same(16))
                    .show(ui, |ui| {
                        match self.active_module {
                            ActiveModule::PosCheckout => self.pos_screen.ui(ui, &self.db, &tokens),
                            ActiveModule::Billing => self.billing_screen.ui(ui, &self.db, &tokens),
                            ActiveModule::Inventory => self.inventory_screen.ui(ui, &self.db, &tokens),
                            ActiveModule::Parties => self.parties_screen.ui(ui, &self.db, &tokens),
                            ActiveModule::Purchases => self.purchases_screen.ui(ui, &self.db, &tokens),
                            ActiveModule::CashBank => self.cash_bank_screen.ui(ui, &self.db, &tokens),
                            ActiveModule::Reports => self.reports_screen.ui(ui, &self.db, &tokens),
                            ActiveModule::Ocr => self.ocr_screen.ui(ui, &self.db, &tokens),
                            ActiveModule::Settings => {
                                let mut theme = self.current_theme;
                                self.settings_screen.ui(ui, &self.db, &mut theme, &tokens);
                                if theme != self.current_theme {
                                    self.current_theme = theme;
                                    apply_theme_profile(&ctx, self.current_theme);
                                    self.is_theme_applied = true;
                                }
                            }
                        }
                    });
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

// Sidebar nav item styled identically to the reference design
fn render_reference_nav_item(
    ui: &mut egui::Ui,
    current_module: &mut ActiveModule,
    target: ActiveModule,
    icon: Icon,
    label: &str,
    hotkey: &str,
    tokens: &ThemeTokens,
) {
    let is_selected = *current_module == target;

    let (bg_color, text_color) = if is_selected {
        (tokens.nav_active_bg, tokens.nav_active_fg)
    } else {
        (Color32::TRANSPARENT, Color32::from_rgb(180, 185, 210))
    };

    let frame = egui::Frame::new()
        .fill(bg_color)
        .corner_radius(egui::CornerRadius::same(10))
        .inner_margin(Margin::symmetric(10, 8));

    let response = frame
        .show(ui, |ui| {
            ui.set_width(176.0);
            ui.horizontal(|ui| {
                render_icon(ui, icon, 14.0, text_color);
                ui.add_space(2.0);
                ui.label(RichText::new(label).size(11.5).strong().color(text_color));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if is_selected {
                        egui::Frame::new()
                            .fill(tokens.nav_active_fg.linear_multiply(0.12))
                            .corner_radius(egui::CornerRadius::same(4))
                            .inner_margin(Margin::symmetric(5, 2))
                            .show(ui, |ui| {
                                ui.label(RichText::new(hotkey).size(9.0).monospace().strong().color(text_color));
                            });
                    } else {
                        hotkey_pill(ui, tokens, hotkey);
                    }
                });
            });
        })
        .response;

    if response.interact(egui::Sense::click()).clicked() {
        *current_module = target;
    }
}
