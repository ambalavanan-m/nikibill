use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::inventory::{StockAdjustmentRequest, StockMovement, StockMovementWithProduct};

pub struct InventoryService;

impl InventoryService {
    pub async fn adjust_stock(pool: &DbPool, req: StockAdjustmentRequest) -> AppResult<()> {
        if req.quantity <= 0.0 {
            return Err(AppError::Validation("Quantity must be greater than zero".to_string()));
        }

        let now = chrono::Local::now().to_rfc3339();
        let mut tx = pool.begin().await.map_err(AppError::Database)?;

        if let Some(ref vid) = req.variant_id {
            let current_stock: (f64, f64) = sqlx::query_as(
                "SELECT current_stock, purchase_price FROM product_variants WHERE id = ?"
            )
            .bind(vid)
            .fetch_one(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            let (new_stock, movement_type) = if req.adjustment_type == "add" {
                (current_stock.0 + req.quantity, "adjustment_add")
            } else {
                if current_stock.0 < req.quantity {
                    return Err(AppError::Business("Cannot adjust below zero stock".to_string()));
                }
                (current_stock.0 - req.quantity, "adjustment_sub")
            };

            sqlx::query("UPDATE product_variants SET current_stock = ? WHERE id = ?")
                .bind(new_stock)
                .bind(vid)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;

            sqlx::query(
                "UPDATE products SET current_stock = (SELECT COALESCE(SUM(current_stock), 0) FROM product_variants WHERE product_id = ?), updated_at = ? WHERE id = ?"
            )
            .bind(&req.product_id)
            .bind(&now)
            .bind(&req.product_id)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            sqlx::query(
                "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, reference_type, reference_id, notes, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', NULL, ?, ?)"
            )
            .bind(uuid::Uuid::new_v4().to_string())
            .bind(&req.product_id)
            .bind(vid)
            .bind(movement_type)
            .bind(req.quantity)
            .bind(new_stock)
            .bind(current_stock.1)
            .bind(&req.reason)
            .bind(&now)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;
        } else {
            let current_stock: (f64, f64) = sqlx::query_as(
                "SELECT current_stock, purchase_price FROM products WHERE id = ?"
            )
            .bind(&req.product_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            let (new_stock, movement_type) = if req.adjustment_type == "add" {
                (current_stock.0 + req.quantity, "adjustment_add")
            } else {
                if current_stock.0 < req.quantity {
                    return Err(AppError::Business("Cannot adjust below zero stock".to_string()));
                }
                (current_stock.0 - req.quantity, "adjustment_sub")
            };

            sqlx::query("UPDATE products SET current_stock = ?, updated_at = ? WHERE id = ?")
                .bind(new_stock)
                .bind(&now)
                .bind(&req.product_id)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;

            sqlx::query(
                "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, reference_type, reference_id, notes, created_at)
                 VALUES (?, ?, NULL, ?, ?, ?, ?, 'manual', NULL, ?, ?)"
            )
            .bind(uuid::Uuid::new_v4().to_string())
            .bind(&req.product_id)
            .bind(movement_type)
            .bind(req.quantity)
            .bind(new_stock)
            .bind(current_stock.1)
            .bind(&req.reason)
            .bind(&now)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;
        }

        tx.commit().await.map_err(AppError::Database)?;
        Ok(())
    }

    pub async fn get_stock_movements(
        pool: &DbPool,
        product_id: Option<String>,
        limit: i64,
    ) -> AppResult<Vec<StockMovementWithProduct>> {
        let rows = if let Some(pid) = product_id {
            sqlx::query_as::<_, (String, String, Option<String>, String, f64, f64, f64, Option<String>, Option<String>, Option<String>, String, String, String, Option<String>, String)>(
                "SELECT m.id, m.product_id, m.variant_id, m.movement_type, m.quantity, m.balance_after, m.unit_price,
                        m.reference_type, m.reference_id, m.notes, m.created_at,
                        p.name as product_name, p.code as product_code, v.sku as variant_sku, p.unit
                 FROM stock_movements m
                 JOIN products p ON m.product_id = p.id
                 LEFT JOIN product_variants v ON m.variant_id = v.id
                 WHERE m.product_id = ?
                 ORDER BY m.created_at DESC
                 LIMIT ?"
            )
            .bind(pid)
            .bind(limit)
            .fetch_all(pool)
            .await
            .map_err(AppError::Database)?
        } else {
            sqlx::query_as::<_, (String, String, Option<String>, String, f64, f64, f64, Option<String>, Option<String>, Option<String>, String, String, String, Option<String>, String)>(
                "SELECT m.id, m.product_id, m.variant_id, m.movement_type, m.quantity, m.balance_after, m.unit_price,
                        m.reference_type, m.reference_id, m.notes, m.created_at,
                        p.name as product_name, p.code as product_code, v.sku as variant_sku, p.unit
                 FROM stock_movements m
                 JOIN products p ON m.product_id = p.id
                 LEFT JOIN product_variants v ON m.variant_id = v.id
                 ORDER BY m.created_at DESC
                 LIMIT ?"
            )
            .bind(limit)
            .fetch_all(pool)
            .await
            .map_err(AppError::Database)?
        };

        let result = rows.into_iter().map(|r| StockMovementWithProduct {
            movement: StockMovement {
                id: r.0,
                product_id: r.1,
                variant_id: r.2,
                movement_type: r.3,
                quantity: r.4,
                balance_after: r.5,
                unit_price: r.6,
                reference_type: r.7,
                reference_id: r.8,
                notes: r.9,
                created_at: r.10,
            },
            product_name: r.11,
            product_code: r.12,
            variant_sku: r.13,
            unit: r.14,
        }).collect();

        Ok(result)
    }
}
