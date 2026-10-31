use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Category {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub hsn_code: Option<String>,
    pub is_active: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Product {
    pub id: String,
    pub name: String,
    pub code: String,
    pub barcode: Option<String>,
    pub category_id: String,
    pub brand: Option<String>,
    pub product_type: String, // 'simple', 'variant', 'meter', 'quantity'
    pub unit: String,
    pub purchase_price: f64,
    pub selling_price: f64,
    pub mrp: f64,
    pub gst_rate: f64,
    pub hsn_code: String,
    pub current_stock: f64,
    pub min_stock: f64,
    pub description: Option<String>,
    pub image_url: Option<String>,
    pub is_active: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ProductVariant {
    pub id: String,
    pub product_id: String,
    pub sku: String,
    pub barcode: Option<String>,
    pub size: Option<String>,
    pub color: Option<String>,
    pub pattern: Option<String>,
    pub purchase_price: f64,
    pub selling_price: f64,
    pub mrp: f64,
    pub current_stock: f64,
    pub min_stock: f64,
    pub is_active: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductWithDetails {
    pub product: Product,
    pub category_name: String,
    pub variants: Vec<ProductVariant>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateProductRequest {
    pub name: String,
    pub code: String,
    pub barcode: Option<String>,
    pub category_id: String,
    pub brand: Option<String>,
    pub product_type: String,
    pub unit: String,
    pub purchase_price: f64,
    pub selling_price: f64,
    pub mrp: f64,
    pub gst_rate: f64,
    pub hsn_code: String,
    pub current_stock: f64,
    pub min_stock: f64,
    pub description: Option<String>,
    pub variants: Option<Vec<CreateVariantRequest>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateVariantRequest {
    pub sku: String,
    pub barcode: Option<String>,
    pub size: Option<String>,
    pub color: Option<String>,
    pub pattern: Option<String>,
    pub purchase_price: f64,
    pub selling_price: f64,
    pub mrp: f64,
    pub current_stock: f64,
    pub min_stock: f64,
}
