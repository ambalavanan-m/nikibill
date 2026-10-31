use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct InventoryBalance {
    pub id: String,
    pub product_id: String,
    pub variant_id: Option<String>,
    pub current_stock: f64,
    pub reserved_stock: f64,
    pub last_updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct StockMovement {
    pub id: String,
    pub product_id: String,
    pub variant_id: Option<String>,
    pub movement_type: String, // 'initial', 'purchase', 'sale', 'sale_return', 'adjustment_add', 'adjustment_sub', 'damage'
    pub quantity: f64,
    pub balance_after: f64,
    pub unit_price: f64,
    pub reference_type: Option<String>,
    pub reference_id: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StockMovementWithProduct {
    pub movement: StockMovement,
    pub product_name: String,
    pub product_code: String,
    pub variant_sku: Option<String>,
    pub unit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StockAdjustmentRequest {
    pub product_id: String,
    pub variant_id: Option<String>,
    pub adjustment_type: String, // 'add' or 'subtract'
    pub quantity: f64,
    pub reason: String,
}
