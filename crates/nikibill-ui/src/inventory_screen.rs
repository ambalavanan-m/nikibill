use chrono::Utc;
use egui::{Color32, RichText, Ui};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use std::str::FromStr;

use nikibill_core::*;
use nikibill_db::Database;
use nikibill_hardware::BarcodeGenerator;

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
    pub fn ui(&mut self, ui: &mut Ui, db: &Database) {
        ui.vertical(|ui| {
            // Header bar
            ui.horizontal(|ui| {
                ui.heading("Inventory & Stock Master");
                ui.separator();

                ui.label("Search:");
                ui.add_sized([200.0, 24.0], egui::TextEdit::singleline(&mut self.search_query));

                ui.separator();
                if ui.button(RichText::new("+ Add New Item").strong().color(Color32::WHITE)).clicked() {
                    self.is_add_dialog_open = true;
                }

                if ui.button("Barcode Generator [Code-128]").clicked() {
                    self.is_barcode_dialog_open = true;
                }
            });

            if let Some(msg) = &self.status_message {
                ui.label(RichText::new(msg).color(Color32::from_rgb(16, 185, 129)));
            }

            ui.separator();

            // Low Stock & Expiry Alert Badges
            let low_stocks = db.list_low_stock_items().unwrap_or_default();
            if !low_stocks.is_empty() {
                ui.horizontal(|ui| {
                    ui.label(
                        RichText::new(format!("⚠️ Low Stock Alert ({} Items):", low_stocks.len()))
                            .color(Color32::from_rgb(245, 158, 11))
                            .strong(),
                    );
                    for item in low_stocks.iter().take(4) {
                        ui.label(RichText::new(format!("{} (Stock: {})", item.name, item.current_stock)).color(Color32::from_rgb(244, 63, 94)));
                    }
                });
                ui.separator();
            }

            // Expiry alerts
            if let Ok(expiring) = db.list_expiring_batches(45) {
                if !expiring.is_empty() {
                    ui.horizontal(|ui| {
                        ui.label(
                            RichText::new(format!("⏰ Shelf-Life Warning ({} Batches Expiring Soon):", expiring.len()))
                                .color(Color32::from_rgb(244, 63, 94))
                                .strong(),
                        );
                        for (item, batch) in expiring.iter().take(3) {
                            ui.label(format!("{} [Batch: {} Exp: {}]", item.name, batch.batch_number, batch.expiry_date));
                        }
                    });
                    ui.separator();
                }
            }

            // Item Master Table
            let items = db.list_items(&self.search_query).unwrap_or_default();

            egui::ScrollArea::vertical().max_height(450.0).show(ui, |ui| {
                egui::Grid::new("inventory_grid")
                    .striped(true)
                    .min_col_width(70.0)
                    .spacing([12.0, 6.0])
                    .show(ui, |ui| {
                        ui.label(RichText::new("SKU").strong());
                        ui.label(RichText::new("Barcode").strong());
                        ui.label(RichText::new("Item Name").strong());
                        ui.label(RichText::new("Category").strong());
                        ui.label(RichText::new("UOM").strong());
                        ui.label(RichText::new("Stock").strong());
                        ui.label(RichText::new("Purchase").strong());
                        ui.label(RichText::new("Retail").strong());
                        ui.label(RichText::new("MRP").strong());
                        ui.label(RichText::new("GST %").strong());
                        ui.label(RichText::new("Status").strong());
                        ui.end_row();

                        for item in &items {
                            ui.label(&item.sku);
                            ui.label(&item.barcode);
                            ui.label(RichText::new(&item.name).strong());
                            ui.label(&item.category);
                            ui.label(&item.primary_uom);

                            let stock_color = if item.current_stock <= item.min_stock_alert {
                                Color32::from_rgb(244, 63, 94)
                            } else {
                                Color32::from_rgb(16, 185, 129)
                            };
                            ui.label(RichText::new(item.current_stock.to_string()).color(stock_color).strong());

                            ui.label(format!("₹{:.2}", item.purchase_price));
                            ui.label(format!("₹{:.2}", item.retail_price));
                            ui.label(format!("₹{:.2}", item.mrp));
                            ui.label(format!("{}%", item.tax_rate_pct));

                            if item.track_batches {
                                ui.label(RichText::new("Batch Tracked").color(Color32::from_rgb(99, 102, 241)));
                            } else {
                                ui.label("Standard");
                            }
                            ui.end_row();
                        }
                    });
            });
        });

        // Add New Item Modal
        if self.is_add_dialog_open {
            egui::Window::new("Add Item Master")
                .collapsible(false)
                .resizable(false)
                .default_size([440.0, 480.0])
                .show(ui.ctx(), |ui| {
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

                    ui.separator();
                    ui.horizontal(|ui| {
                        if ui.button(RichText::new("Save Item").strong().color(Color32::WHITE)).clicked() {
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
                .default_size([400.0, 300.0])
                .show(ui.ctx(), |ui| {
                    ui.label("Enter code to encode:");
                    ui.text_edit_singleline(&mut self.barcode_preview_code);

                    if ui.button("Generate Pattern").clicked() {
                        if let Ok(bits) = BarcodeGenerator::encode_code128_b(&self.barcode_preview_code) {
                            self.barcode_preview_bits = Some(bits);
                        }
                    }

                    if let Some(bits) = &self.barcode_preview_bits {
                        ui.separator();
                        ui.label(RichText::new("Code-128 Binary Pattern:").strong());
                        ui.label(RichText::new(bits).monospace().size(11.0));

                        ui.separator();
                        if let Ok(svg) = BarcodeGenerator::generate_svg(&self.barcode_preview_code, 40, 2) {
                            ui.label("Generated SVG Barcode:");
                            ui.label(RichText::new(format!("SVG Size: {} bytes", svg.len())).color(Color32::from_rgb(16, 185, 129)));
                        }
                    }

                    ui.separator();
                    if ui.button("Close").clicked() {
                        self.is_barcode_dialog_open = false;
                    }
                });
        }
    }
}
