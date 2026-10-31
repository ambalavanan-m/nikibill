use tauri::State;
use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::return_item::{CreateReturnRequest, ReturnWithDetails, SaleReturn, SaleReturnItem};

#[tauri::command]
pub async fn create_sale_return(
    pool: State<'_, DbPool>,
    req: CreateReturnRequest,
) -> AppResult<ReturnWithDetails> {
    if req.items.is_empty() {
        return Err(AppError::Validation("Return must have at least one item".to_string()));
    }

    let return_id = uuid::Uuid::new_v4().to_string();
    let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM returns")
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;
    let return_number = format!("SR-{:04}", count.0 + 1);

    let invoice: (Option<String>, f64, f64, f64, f64) = sqlx::query_as(
        "SELECT customer_id, taxable_amount, cgst_amount, sgst_amount, grand_total FROM invoices WHERE id = ?"
    )
    .bind(&req.invoice_id)
    .fetch_one(&*pool)
    .await
    .map_err(AppError::Database)?;

    let now = chrono::Local::now().to_rfc3339();
    let mut tx = pool.begin().await.map_err(AppError::Database)?;

    let mut subtotal = 0.0;
    let mut cgst_total = 0.0;
    let mut sgst_total = 0.0;
    let mut grand_total = 0.0;
    let mut saved_items = Vec::new();

    for item in &req.items {
        let taxable = item.quantity * item.unit_price;
        let tax = taxable * item.gst_rate / 100.0;
        let cgst = tax / 2.0;
        let sgst = tax / 2.0;
        let total = taxable + tax;

        subtotal += taxable;
        cgst_total += cgst;
        sgst_total += sgst;
        grand_total += total;

        let ret_item_id = uuid::Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT INTO return_items (
                id, return_id, invoice_item_id, product_id, variant_id,
                item_name, quantity, unit_price, gst_rate, total_amount, condition, restock_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&ret_item_id)
        .bind(&return_id)
        .bind(&item.invoice_item_id)
        .bind(&item.product_id)
        .bind(&item.variant_id)
        .bind(&item.item_name)
        .bind(item.quantity)
        .bind(item.unit_price)
        .bind(item.gst_rate)
        .bind(total)
        .bind(&item.condition)
        .bind(if item.restock { 1 } else { 0 })
        .execute(&mut *tx)
        .await
        .map_err(AppError::Database)?;

        // If restocking is enabled for this return item, restore stock
        if item.restock {
            if let Some(ref vid) = item.variant_id {
                let cur: (f64,) = sqlx::query_as("SELECT current_stock FROM product_variants WHERE id = ?")
                    .bind(vid)
                    .fetch_one(&mut *tx)
                    .await
                    .map_err(AppError::Database)?;

                let new_stock = cur.0 + item.quantity;
                sqlx::query("UPDATE product_variants SET current_stock = ? WHERE id = ?")
                    .bind(new_stock)
                    .bind(vid)
                    .execute(&mut *tx)
                    .await
                    .map_err(AppError::Database)?;

                sqlx::query(
                    "UPDATE products SET current_stock = (SELECT COALESCE(SUM(current_stock), 0) FROM product_variants WHERE product_id = ?), updated_at = ? WHERE id = ?"
                )
                .bind(&item.product_id)
                .bind(&now)
                .bind(&item.product_id)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;

                sqlx::query(
                    "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, reference_type, reference_id, notes, created_at)
                     VALUES (?, ?, ?, 'sale_return', ?, ?, ?, 'return', ?, ?, ?)"
                )
                .bind(uuid::Uuid::new_v4().to_string())
                .bind(&item.product_id)
                .bind(vid)
                .bind(item.quantity)
                .bind(new_stock)
                .bind(item.unit_price)
                .bind(&return_id)
                .bind(format!("Sale return restock {}", return_number))
                .bind(&now)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;
            } else {
                let cur: (f64,) = sqlx::query_as("SELECT current_stock FROM products WHERE id = ?")
                    .bind(&item.product_id)
                    .fetch_one(&mut *tx)
                    .await
                    .map_err(AppError::Database)?;

                let new_stock = cur.0 + item.quantity;
                sqlx::query("UPDATE products SET current_stock = ?, updated_at = ? WHERE id = ?")
                    .bind(new_stock)
                    .bind(&now)
                    .bind(&item.product_id)
                    .execute(&mut *tx)
                    .await
                    .map_err(AppError::Database)?;

                sqlx::query(
                    "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, reference_type, reference_id, notes, created_at)
                     VALUES (?, ?, NULL, 'sale_return', ?, ?, ?, 'return', ?, ?, ?)"
                )
                .bind(uuid::Uuid::new_v4().to_string())
                .bind(&item.product_id)
                .bind(item.quantity)
                .bind(new_stock)
                .bind(item.unit_price)
                .bind(&return_id)
                .bind(format!("Sale return restock {}", return_number))
                .bind(&now)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;
            }
        }

        saved_items.push(SaleReturnItem {
            id: ret_item_id,
            return_id: return_id.clone(),
            invoice_item_id: item.invoice_item_id.clone(),
            product_id: item.product_id.clone(),
            variant_id: item.variant_id.clone(),
            item_name: item.item_name.clone(),
            quantity: item.quantity,
            unit_price: item.unit_price,
            gst_rate: item.gst_rate,
            total_amount: total,
            condition: item.condition.clone(),
            restock_status: if item.restock { 1 } else { 0 },
        });
    }

    sqlx::query(
        "INSERT INTO returns (
            id, return_number, invoice_id, return_date, customer_id, subtotal,
            cgst_amount, sgst_amount, igst_amount, grand_total, refund_amount,
            refund_mode, reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.0, ?, ?, ?, ?, ?)"
    )
    .bind(&return_id)
    .bind(&return_number)
    .bind(&req.invoice_id)
    .bind(&req.return_date)
    .bind(&invoice.0)
    .bind(subtotal)
    .bind(cgst_total)
    .bind(sgst_total)
    .bind(grand_total)
    .bind(req.refund_amount)
    .bind(&req.refund_mode)
    .bind(&req.reason)
    .bind(&now)
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    // Mark invoice returned flag
    sqlx::query("UPDATE invoices SET is_returned = 1 WHERE id = ?")
        .bind(&req.invoice_id)
        .execute(&mut *tx)
        .await
        .map_err(AppError::Database)?;

    tx.commit().await.map_err(AppError::Database)?;

    let record = sqlx::query_as::<_, SaleReturn>("SELECT * FROM returns WHERE id = ?")
        .bind(&return_id)
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;

    Ok(ReturnWithDetails {
        return_record: record,
        items: saved_items,
    })
}

#[tauri::command]
pub async fn get_returns(pool: State<'_, DbPool>) -> AppResult<Vec<SaleReturn>> {
    let returns = sqlx::query_as::<_, SaleReturn>(
        "SELECT * FROM returns ORDER BY return_date DESC LIMIT 500"
    )
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(returns)
}
