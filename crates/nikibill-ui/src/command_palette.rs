use egui::{Color32, Key, RichText};

use crate::icons::{render_icon, Icon};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NavigationTarget {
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

pub struct CommandPalette {
    pub is_open: bool,
    pub query: String,
    pub selected_index: usize,
}

impl Default for CommandPalette {
    fn default() -> Self {
        Self {
            is_open: false,
            query: String::new(),
            selected_index: 0,
        }
    }
}

impl CommandPalette {
    pub fn ui(&mut self, ctx: &egui::Context) -> Option<NavigationTarget> {
        // Toggle palette with Ctrl+K
        if ctx.input(|i| i.modifiers.command && i.key_pressed(Key::K)) {
            self.is_open = !self.is_open;
            self.query.clear();
        }

        if !self.is_open {
            return None;
        }

        let mut chosen = None;

        egui::Window::new("Quick Command Palette [Ctrl+K]")
            .collapsible(false)
            .resizable(false)
            .anchor(egui::Align2::CENTER_TOP, [0.0, 80.0])
            .default_size([480.0, 340.0])
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    render_icon(ui, Icon::Search, 15.0, Color32::from_rgb(175, 180, 205));
                    let edit = ui.add_sized([400.0, 26.0], egui::TextEdit::singleline(&mut self.query).hint_text("Search ERP module or action..."));
                    edit.request_focus();
                });

                ui.separator();

                let commands = [
                    ("POS Checkout [F1]", "Fast counter checkout, barcode scan & split tender", NavigationTarget::PosCheckout),
                    ("Invoices & Billing [F2]", "Sales invoices, estimates, credit/debit notes directory", NavigationTarget::Billing),
                    ("Inventory & Stock Master [F3]", "Items master, low-stock alerts, batches, barcode generator", NavigationTarget::Inventory),
                    ("Parties & CRM [F4]", "Customer & supplier ledger, GSTIN verification, aging analysis", NavigationTarget::Parties),
                    ("Purchases & Expenses [F5]", "Supplier purchase bills and operating overheads", NavigationTarget::Purchases),
                    ("Cash & Bank Shift [F6]", "Daily cash drawer shift reconciliation & drawer count", NavigationTarget::CashBank),
                    ("Reports & Taxes [F7]", "P&L, Balance Sheet, Day Book, GSTR-1 JSON, Tally XML", NavigationTarget::Reports),
                    ("OCR Bill Scanner [F8]", "Offline scan receipts and convert to draft purchase bills", NavigationTarget::Ocr),
                    ("Settings & Hardware [F9]", "Company profile, GSTIN, scale COM port, DB backup", NavigationTarget::Settings),
                ];

                let q = self.query.to_lowercase();
                let filtered: Vec<_> = commands
                    .iter()
                    .filter(|(title, desc, _)| title.to_lowercase().contains(&q) || desc.to_lowercase().contains(&q))
                    .collect();

                egui::ScrollArea::vertical()
                    .id_salt("command_palette_scroll")
                    .max_height(240.0)
                    .show(ui, |ui| {
                        for (title, desc, target) in filtered {
                            let btn = ui.add_sized(
                                [ui.available_width(), 32.0],
                                egui::Button::new(
                                    RichText::new(format!("{} - {}", title, desc))
                                        .color(Color32::from_rgb(248, 250, 252)),
                                ),
                            );
                            if btn.clicked() {
                                chosen = Some(*target);
                                self.is_open = false;
                            }
                        }
                    });

                if ui.input(|i| i.key_pressed(Key::Escape)) {
                    self.is_open = false;
                }
            });

        chosen
    }
}
