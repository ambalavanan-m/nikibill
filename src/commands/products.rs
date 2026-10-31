use tauri::State;
use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::product::{Category, CreateProductRequest, Product, ProductVariant, ProductWithDetails};

#[tauri::command]
pub async fn get_categories(pool: State<'_, DbPool>) -> AppResult<Vec<Category>> {
    let categories = sqlx::query_as::<_, Category>(
        "SELECT id, name, description, hsn_code, is_active, created_at FROM categories WHERE is_active = 1 ORDER BY name ASC"
    )
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;
    Ok(categories)
}

#[tauri::command]
pub async fn create_category(
    pool: State<'_, DbPool>,
    name: String,
    description: Option<String>,
    hsn_code: Option<String>,
) -> AppResult<Category> {
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Local::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO categories (id, name, description, hsn_code, is_active, created_at)
         VALUES (?, ?, ?, ?, 1, ?)"
    )
    .bind(&id)
    .bind(&name)
    .bind(&description)
    .bind(&hsn_code)
    .bind(&now)
    .execute(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(Category {
        id,
        name,
        description,
        hsn_code,
        is_active: 1,
        created_at: now,
    })
}

#[tauri::command]
pub async fn get_products(pool: State<'_, DbPool>) -> AppResult<Vec<ProductWithDetails>> {
    let products = sqlx::query_as::<_, Product>(
        "SELECT id, name, code, barcode, category_id, brand, product_type, unit,
                purchase_price, selling_price, mrp, gst_rate, hsn_code, current_stock,
                min_stock, description, image_url, is_active, created_at, updated_at
         FROM products
         WHERE is_active = 1
         ORDER BY name ASC"
    )
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    let mut result = Vec::new();
    for prod in products {
        let cat_name: (String,) = sqlx::query_as(
            "SELECT name FROM categories WHERE id = ?"
        )
        .bind(&prod.category_id)
        .fetch_one(&*pool)
        .await
        .unwrap_or(("General".to_string(),));

        let variants = sqlx::query_as::<_, ProductVariant>(
            "SELECT id, product_id, sku, barcode, size, color, pattern,
                    purchase_price, selling_price, mrp, current_stock, min_stock, is_active, created_at
             FROM product_variants
             WHERE product_id = ? AND is_active = 1"
        )
        .bind(&prod.id)
        .fetch_all(&*pool)
        .await
        .unwrap_or_default();

        result.push(ProductWithDetails {
            product: prod,
            category_name: cat_name.0,
            variants,
        });
    }

    Ok(result)
}

#[tauri::command]
pub async fn create_product(
    pool: State<'_, DbPool>,
    req: CreateProductRequest,
) -> AppResult<ProductWithDetails> {
    let mut tx = pool.begin().await.map_err(AppError::Database)?;
    let prod_id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Local::now().to_rfc3339();

    let mut total_stock = req.current_stock;

    // Check if variants are present
    if let Some(ref variants) = req.variants {
        if !variants.is_empty() {
            total_stock = variants.iter().map(|v| v.current_stock).sum();
        }
    }

    sqlx::query(
        "INSERT INTO products (
            id, name, code, barcode, category_id, brand, product_type, unit,
            purchase_price, selling_price, mrp, gst_rate, hsn_code, current_stock,
            min_stock, description, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)"
    )
    .bind(&prod_id)
    .bind(&req.name)
    .bind(&req.code)
    .bind(&req.barcode)
    .bind(&req.category_id)
    .bind(&req.brand)
    .bind(&req.product_type)
    .bind(&req.unit)
    .bind(req.purchase_price)
    .bind(req.selling_price)
    .bind(req.mrp)
    .bind(req.gst_rate)
    .bind(&req.hsn_code)
    .bind(total_stock)
    .bind(req.min_stock)
    .bind(&req.description)
    .bind(&now)
    .bind(&now)
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    let mut created_variants = Vec::new();
    if let Some(variants) = req.variants {
        for v in variants {
            let vid = uuid::Uuid::new_v4().to_string();
            sqlx::query(
                "INSERT INTO product_variants (
                    id, product_id, sku, barcode, size, color, pattern,
                    purchase_price, selling_price, mrp, current_stock, min_stock, is_active, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)"
            )
            .bind(&vid)
            .bind(&prod_id)
            .bind(&v.sku)
            .bind(&v.barcode)
            .bind(&v.size)
            .bind(&v.color)
            .bind(&v.pattern)
            .bind(v.purchase_price)
            .bind(v.selling_price)
            .bind(v.mrp)
            .bind(v.current_stock)
            .bind(v.min_stock)
            .bind(&now)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            if v.current_stock > 0.0 {
                sqlx::query(
                    "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, notes, created_at)
                     VALUES (?, ?, ?, 'initial', ?, ?, ?, 'Initial Stock on Creation', ?)"
                )
                .bind(uuid::Uuid::new_v4().to_string())
                .bind(&prod_id)
                .bind(&vid)
                .bind(v.current_stock)
                .bind(v.current_stock)
                .bind(v.purchase_price)
                .bind(&now)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;
            }

            created_variants.push(ProductVariant {
                id: vid,
                product_id: prod_id.clone(),
                sku: v.sku,
                barcode: v.barcode,
                size: v.size,
                color: v.color,
                pattern: v.pattern,
                purchase_price: v.purchase_price,
                selling_price: v.selling_price,
                mrp: v.mrp,
                current_stock: v.current_stock,
                min_stock: v.min_stock,
                is_active: 1,
                created_at: now.clone(),
            });
        }
    } else if total_stock > 0.0 {
        sqlx::query(
            "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, notes, created_at)
             VALUES (?, ?, NULL, 'initial', ?, ?, ?, 'Initial Stock on Creation', ?)"
        )
        .bind(uuid::Uuid::new_v4().to_string())
        .bind(&prod_id)
        .bind(total_stock)
        .bind(total_stock)
        .bind(req.purchase_price)
        .bind(&now)
        .execute(&mut *tx)
        .await
        .map_err(AppError::Database)?;
    }

    tx.commit().await.map_err(AppError::Database)?;

    let prod = sqlx::query_as::<_, Product>("SELECT * FROM products WHERE id = ?")
        .bind(&prod_id)
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;

    let cat_name: (String,) = sqlx::query_as("SELECT name FROM categories WHERE id = ?")
        .bind(&prod.category_id)
        .fetch_one(&*pool)
        .await
        .unwrap_or(("General".to_string(),));

    Ok(ProductWithDetails {
        product: prod,
        category_name: cat_name.0,
        variants: created_variants,
    })
}

#[tauri::command]
pub async fn update_product(
    pool: State<'_, DbPool>,
    id: String,
    name: String,
    code: String,
    barcode: Option<String>,
    category_id: String,
    brand: Option<String>,
    unit: String,
    purchase_price: f64,
    selling_price: f64,
    mrp: f64,
    gst_rate: f64,
    hsn_code: String,
    min_stock: f64,
    description: Option<String>,
) -> AppResult<()> {
    let now = chrono::Local::now().to_rfc3339();
    sqlx::query(
        "UPDATE products SET
            name = ?, code = ?, barcode = ?, category_id = ?, brand = ?, unit = ?,
            purchase_price = ?, selling_price = ?, mrp = ?, gst_rate = ?, hsn_code = ?,
            min_stock = ?, description = ?, updated_at = ?
         WHERE id = ?"
    )
    .bind(name)
    .bind(code)
    .bind(barcode)
    .bind(category_id)
    .bind(brand)
    .bind(unit)
    .bind(purchase_price)
    .bind(selling_price)
    .bind(mrp)
    .bind(gst_rate)
    .bind(hsn_code)
    .bind(min_stock)
    .bind(description)
    .bind(now)
    .bind(id)
    .execute(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(())
}

#[tauri::command]
pub async fn delete_product(pool: State<'_, DbPool>, id: String) -> AppResult<()> {
    sqlx::query("UPDATE products SET is_active = 0 WHERE id = ?")
        .bind(id)
        .execute(&*pool)
        .await
        .map_err(AppError::Database)?;
    Ok(())
}
