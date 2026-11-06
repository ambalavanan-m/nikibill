use chrono::Utc;
use egui::{Color32, RichText, Ui, Vec2};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use std::str::FromStr;

use nikibill_core::*;
use nikibill_db::Database;
use nikibill_hardware::BarcodeGenerator;

use crate::icons::Icon;
use crate::theme::{card_frame, kpi_metric_card, status_badge, sunken_frame, ThemeTokens};

pub struct InventoryScreen {
    pub search_query: String,
    pub is_add_dialog_open: bool,
    pub is_barcode_dialog_open: bool,
    pub barcode_preview_code: String,
    pub barcode_preview_bits: Option<String>,
    pub status_message: Option<String>,

    // New item form state
    pub form_name: String,
    pub form_sku: String,
    pub form_barcode: String,
    pub form_hsn: String,
    pub form_category: String,
    pub form_uom: String,
    pub form_purchase_price: String,
    pub form_retail_price: String,
    pub form_wholesale_price: String,
    pub form_mrp: String,
    pub form_tax_rate: String,
    pub form_min_stock: String,
    pub form_track_batches: bool,
    pub form_track_serials: bool,
}

impl Default for InventoryScreen {
    fn default() -> Self {
        Self {
            search_query: String::new(),
            is_add_dialog_open: false,
            is_barcode_dialog_open: false,
            barcode_preview_code: "890103000001".to_string(),
            barcode_preview_bits: None,
            status_message: None,

            form_name: String::new(),
            form_sku: String::new(),
            form_barcode: String::new(),
            form_hsn: "9983".to_string(),
            form_category: "General".to_string(),
            form_uom: "PCS".to_string(),
            form_purchase_price: "100.00".to_string(),
            form_retail_price: "150.00".to_string(),
            form_wholesale_price: "130.00".to_string(),
            form_mrp: "160.00".to_string(),
            form_tax_rate: "18.00".to_string(),
            form_min_stock: "5.000".to_string(),
            form_track_batches: false,
            form_track_serials: false,
        }
    }
}

impl InventoryScreen {
    pub fn ui(&mut self, ui: &mut Ui, db: &Database, tokens: &ThemeTokens) {
        let items = db.list_items(&self.search_query).unwrap_or_default();
        let low_stocks = db.list_low_stock_items().unwrap_or_default();

        let total_stock_value: Decimal = items.iter().map(|i| i.current_stock * i.purchase_price).sum();
        let batch_tracked_count = items.iter().filter(|i| i.track_batches).count();

        ui.vertical(|ui| {
            // Header bar
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new("Inventory & Stock Master")
                        .size(15.0)
                        .color(tokens.text_primary)
                        .strong(),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui.add(
                        egui::Button::new(
                            RichText::new("+ Add New Item")
                                .size(11.5)
                                .strong()
                                .color(Color32::WHITE),
                        )
                        .fill(tokens.primary),
                    ).clicked() {
                        self.is_add_dialog_open = true;
                    }

                    if ui.add(
                        egui::Button::new(
                            RichText::new("Barcode Generator [Code-128]")
                                .size(11.5)
                                .strong()
                                .color(tokens.accent_cyan),
                        )
                        .fill(tokens.bg_card_secondary),
                    ).clicked() {
                        self.is_barcode_dialog_open = true;
                    }
                });
            });

            ui.add_space(6.0);

            // KPI Summary Cards
            ui.columns(4, |cols| {
                cols[0].vertical(|ui| {
                    kpi_metric_card(
                        ui,
                        tokens,
                        Icon::Inventory,
                        "Total SKU Items",
                        &format!("{}", items.len()),
                        tokens.accent_indigo,
                    );
                });
                cols[1].vertical(|ui| {
                    kpi_metric_card(
                        ui,
                        tokens,
                        Icon::CashBank,
                        "Stock Valuation (Cost)",
                        &format!("₹ {:.2}", total_stock_value),
                        tokens.primary,
                    );
                });
                cols[2].vertical(|ui| {
                    kpi_metric_card(
                        ui,
                        tokens,
                        Icon::Alert,
                        "Low Stock Warnings",
                        &format!("{}", low_stocks.len()),
                        if low_stocks.is_empty() { tokens.text_secondary } else { tokens.warning_amber },
                    );
                });
                cols[3].vertical(|ui| {
                    kpi_metric_card(
                        ui,
                        tokens,
                        Icon::Barcode,
                        "Batches / Expiry Tracked",
                        &format!("{}", batch_tracked_count),
                        tokens.accent_cyan,
                    );
                });
            });

            ui.add_space(8.0);

            // Search Bar & Filter Card
            card_frame(tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    ui.label(RichText::new("Search Items:").size(11.5).strong().color(tokens.text_primary));
                    ui.add_sized(
                        [260.0, 24.0],
                        egui::TextEdit::singleline(&mut self.search_query)
                            .hint_text("Search name, SKU, or barcode..."),
                    );

                    if !self.search_query.is_empty() {
                        if ui.button("Clear").clicked() {
                            self.search_query.clear();
                        }
                    }

                    if let Some(msg) = &self.status_message {
                        ui.separator();
                        ui.label(RichText::new(msg).size(11.0).color(tokens.primary).strong());
                    }
                });
            });

            // Low Stock & Expiry Alert Badges
            if !low_stocks.is_empty() {
                ui.add_space(4.0);
                sunken_frame(tokens).show(ui, |ui| {
                    ui.horizontal(|ui| {
                        ui.label(
                            RichText::new(format!("Low Stock Alert ({} Items):", low_stocks.len()))
                                .size(11.5)
                                .color(tokens.warning_amber)
                                .strong(),
                        );
                        for item in low_stocks.iter().take(4) {
                            status_badge(
                                ui,
                                &format!("{} (Stock: {})", item.name, item.current_stock),
                                tokens.danger_rose.linear_multiply(0.2),
                                tokens.danger_rose,
                            );
                        }
                    });
                });
            }

            ui.add_space(8.0);

            // Item Master Table Card
            card_frame(tokens).show(ui, |ui| {
                ui.set_width(ui.available_width());
                egui::ScrollArea::vertical()
                    .id_salt("inventory_grid_scroll")
                    .max_height(ui.available_height() - 20.0)
                    .show(ui, |ui| {
                        egui::Grid::new("inventory_grid")
                            .striped(true)
                            .min_col_width(70.0)
                            .spacing(Vec2::new(14.0, 9.0))
                            .show(ui, |ui| {
                                ui.label(RichText::new("SKU").strong().color(tokens.text_muted));
                                ui.label(RichText::new("Barcode").strong().color(tokens.text_muted));
                                ui.label(RichText::new("Item Name").strong().color(tokens.text_primary));
                                ui.label(RichText::new("Category").strong().color(tokens.text_muted));
                                ui.label(RichText::new("UOM").strong().color(tokens.text_muted));
                                ui.label(RichText::new("Stock Level").strong().color(tokens.text_primary));
                                ui.label(RichText::new("Purchase ₹").strong().color(tokens.text_secondary));
                                ui.label(RichText::new("Retail ₹").strong().color(tokens.text_primary));
                                ui.label(RichText::new("MRP ₹").strong().color(tokens.text_muted));
                                ui.label(RichText::new("GST %").strong().color(tokens.text_muted));
                                ui.label(RichText::new("Tracking").strong().color(tokens.text_muted));
                                ui.end_row();

                                for item in &items {
                                    ui.label(RichText::new(&item.sku).monospace().size(11.5).color(tokens.text_secondary));
                                    ui.label(RichText::new(&item.barcode).monospace().size(11.5).color(tokens.accent_cyan));
                                    ui.label(RichText::new(&item.name).strong().color(tokens.text_primary));
                                    ui.label(RichText::new(&item.category).color(tokens.text_secondary));
                                    ui.label(RichText::new(&item.primary_uom).color(tokens.text_secondary));

                                    let (stock_bg, stock_fg) = if item.current_stock <= dec!(0) {
                                        (tokens.danger_rose.linear_multiply(0.2), tokens.danger_rose)
                                    } else if item.current_stock <= item.min_stock_alert {
                                        (tokens.warning_amber.linear_multiply(0.2), tokens.warning_amber)
                                    } else {
                                        (tokens.primary.linear_multiply(0.2), tokens.primary)
                                    };
                                    status_badge(ui, &format!("{} {}", item.current_stock, item.primary_uom), stock_bg, stock_fg);

                                    ui.label(RichText::new(format!("₹{:.2}", item.purchase_price)).color(tokens.text_secondary));
                                    ui.label(RichText::new(format!("₹{:.2}", item.retail_price)).strong().color(tokens.primary));
                                    ui.label(RichText::new(format!("₹{:.2}", item.mrp)).color(tokens.text_muted));
                                    ui.label(RichText::new(format!("{}%", item.tax_rate_pct)).color(tokens.text_muted));

                                    if item.track_batches {
                                        status_badge(ui, "Batch", tokens.accent_indigo.linear_multiply(0.2), tokens.accent_indigo);
                                    } else {
                                        ui.label(RichText::new("Standard").color(tokens.text_muted));
                                    }
                                    ui.end_row();
                                }
                            });
                    });
            });
        });

        // Add New Item Modal
        if self.is_add_dialog_open {
            egui::Window::new("Add Item Master")
                .collapsible(false)
                .resizable(false)
                .default_size([480.0, 520.0])
                .show(ui.ctx(), |ui| {
                    ui.label(RichText::new("Item Identity").strong().color(tokens.primary));
                    ui.horizontal(|ui| {
                        ui.label("Item Name*:");
                        ui.text_edit_singleline(&mut self.form_name);
                    });
                    ui.horizontal(|ui| {
                        ui.label("SKU:");
                        ui.text_edit_singleline(&mut self.form_sku);
                        ui.label("Barcode:");
                        ui.text_edit_singleline(&mut self.form_barcode);
                    });
                    ui.horizontal(|ui| {
                        ui.label("HSN / SAC:");
                        ui.text_edit_singleline(&mut self.form_hsn);
                        ui.label("Category:");
                        ui.text_edit_singleline(&mut self.form_category);
                    });
                    ui.horizontal(|ui| {
                        ui.label("Primary UOM:");
                        ui.text_edit_singleline(&mut self.form_uom);
                        ui.label("GST Rate %:");
                        ui.text_edit_singleline(&mut self.form_tax_rate);
                    });

                    ui.separator();
                    ui.label(RichText::new("Pricing & Inventory Rules").strong().color(tokens.accent_cyan));
                    ui.horizontal(|ui| {
                        ui.label("Purchase Price:");
                        ui.text_edit_singleline(&mut self.form_purchase_price);
                        ui.label("Retail Price:");
                        ui.text_edit_singleline(&mut self.form_retail_price);
                    });
                    ui.horizontal(|ui| {
                        ui.label("Wholesale Price:");
                        ui.text_edit_singleline(&mut self.form_wholesale_price);
                        ui.label("MRP:");
                        ui.text_edit_singleline(&mut self.form_mrp);
                    });
                    ui.horizontal(|ui| {
                        ui.label("Min Stock Alert:");
                        ui.text_edit_singleline(&mut self.form_min_stock);
                    });
                    ui.horizontal(|ui| {
                        ui.checkbox(&mut self.form_track_batches, "Track Batches & Expiry");
                        ui.checkbox(&mut self.form_track_serials, "Track Serials / IMEI");
                    });

                    ui.add_space(10.0);
                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.add(
                            egui::Button::new(
                                RichText::new("Save Item Master")
                                    .size(11.5)
                                    .strong()
                                    .color(Color32::WHITE),
                            )
                            .fill(tokens.primary),
                        ).clicked() {
                            if !self.form_name.trim().is_empty() {
                                let item = Item {
                                    id: format!("ITEM_{}", Utc::now().timestamp_nanos_opt().unwrap_or(0)),
                                    sku: if self.form_sku.is_empty() { format!("SKU-{}", Utc::now().timestamp_millis()) } else { self.form_sku.clone() },
                                    barcode: if self.form_barcode.is_empty() { format!("890{:09}", Utc::now().timestamp_millis() % 1_000_000_000) } else { self.form_barcode.clone() },
                                    name: self.form_name.clone(),
                                    hsn_sac: self.form_hsn.clone(),
                                    category: self.form_category.clone(),
                                    primary_uom: self.form_uom.clone(),
                                    purchase_price: Decimal::from_str(&self.form_purchase_price).unwrap_or(dec!(0)),
                                    retail_price: Decimal::from_str(&self.form_retail_price).unwrap_or(dec!(0)),
                                    wholesale_price: Decimal::from_str(&self.form_wholesale_price).unwrap_or(dec!(0)),
                                    mrp: Decimal::from_str(&self.form_mrp).unwrap_or(dec!(0)),
                                    tax_rate_pct: Decimal::from_str(&self.form_tax_rate).unwrap_or(dec!(18)),
                                    cess_pct: dec!(0),
                                    min_stock_alert: Decimal::from_str(&self.form_min_stock).unwrap_or(dec!(5)),
                                    current_stock: dec!(0),
                                    track_batches: self.form_track_batches,
                                    track_serials: self.form_track_serials,
                                    is_active: true,
                                    created_at: Utc::now().naive_utc(),
                                };

                                match db.insert_item(&item) {
                                    Ok(_) => {
                                        self.status_message = Some(format!("Created item: {}", item.name));
                                        self.is_add_dialog_open = false;
                                        self.form_name.clear();
                                    }
                                    Err(e) => {
                                        self.status_message = Some(format!("Error saving item: {}", e));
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

        // Barcode Generator Modal
        if self.is_barcode_dialog_open {
            egui::Window::new("Code-128 Barcode Generator")
                .collapsible(false)
                .resizable(false)
                .default_size([440.0, 340.0])
                .show(ui.ctx(), |ui| {
                    ui.label(RichText::new("Enter product barcode / SKU to encode:").strong().color(tokens.text_primary));
                    ui.text_edit_singleline(&mut self.barcode_preview_code);

                    if ui.add(
                        egui::Button::new(RichText::new("Generate Code-128 Pattern").size(11.5).strong().color(Color32::WHITE))
                            .fill(tokens.primary),
                    ).clicked() {
                        if let Ok(bits) = BarcodeGenerator::encode_code128_b(&self.barcode_preview_code) {
                            self.barcode_preview_bits = Some(bits);
                        }
                    }

                    if let Some(bits) = &self.barcode_preview_bits {
                        ui.separator();
                        ui.label(RichText::new("Code-128 Binary Pattern:").size(11.5).strong().color(tokens.text_primary));
                        sunken_frame(tokens).show(ui, |ui| {
                            ui.label(RichText::new(bits).monospace().size(10.5).color(tokens.accent_cyan));
                        });

                        ui.separator();
                        if let Ok(svg) = BarcodeGenerator::generate_svg(&self.barcode_preview_code, 40, 2) {
                            ui.label(RichText::new(format!("SVG Vector Output: {} bytes", svg.len())).size(11.0).color(tokens.primary).strong());
                        }
                    }

                    ui.add_space(8.0);
                    ui.separator();
                    if ui.button("Close").clicked() {
                        self.is_barcode_dialog_open = false;
                    }
                });
        }
    }
}
