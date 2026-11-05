use egui::{Color32, Key, Panel, RichText};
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
use crate::theme::apply_enterprise_theme;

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
            apply_enterprise_theme(&ctx);
            self.is_theme_applied = true;
            ctx.send_viewport_cmd(egui::ViewportCommand::Visible(true));
            ctx.send_viewport_cmd(egui::ViewportCommand::Focus);
            ctx.request_repaint();
        }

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

        // Top Navigation Header
        Panel::top("top_navigation_bar").show(ui, |ui| {
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new("NikiBill Enterprise")
                        .size(19.0)
                        .color(Color32::from_rgb(16, 185, 129))
                        .strong(),
                );
                ui.label(RichText::new("v1.0 (2024)").size(11.0).color(Color32::GRAY));

                ui.separator();

                // Navigation Tabs
                ui.selectable_value(&mut self.active_module, ActiveModule::PosCheckout, "POS Checkout [F1]");
                ui.selectable_value(&mut self.active_module, ActiveModule::Billing, "Billing [F2]");
                ui.selectable_value(&mut self.active_module, ActiveModule::Inventory, "Inventory [F3]");
                ui.selectable_value(&mut self.active_module, ActiveModule::Parties, "Parties [F4]");
                ui.selectable_value(&mut self.active_module, ActiveModule::Purchases, "Purchases [F5]");
                ui.selectable_value(&mut self.active_module, ActiveModule::CashBank, "Cash & Bank [F6]");
                ui.selectable_value(&mut self.active_module, ActiveModule::Reports, "Reports & Taxes [F7]");
                ui.selectable_value(&mut self.active_module, ActiveModule::Ocr, "OCR Scanner [F8]");
                ui.selectable_value(&mut self.active_module, ActiveModule::Settings, "Settings [F9]");

                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui.button(RichText::new("Ctrl+K").monospace().size(12.0)).on_hover_text("Open Command Palette").clicked() {
                        self.command_palette.is_open = true;
                    }
                    ui.label(RichText::new("🟢 Offline WAL").size(12.0).color(Color32::from_rgb(16, 185, 129)));
                });
            });
        });

        // Bottom Status Bar
        Panel::bottom("bottom_status_bar").show(ui, |ui| {
            ui.horizontal(|ui| {
                ui.label(RichText::new("Status: Ready | SQLite WAL Mode Active | Zero-Panic Engine").size(12.0).color(Color32::GRAY));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    ui.label(RichText::new("Indian GST & Tax Compliant").size(12.0).color(Color32::from_rgb(148, 163, 184)));
                });
            });
        });

        // Central Content Area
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
                ActiveModule::Settings => self.settings_screen.ui(ui, &self.db),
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
