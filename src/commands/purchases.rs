use tauri::State;
use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::purchase::{CreatePurchaseRequest, Purchase, PurchaseItem, PurchaseWithDetails};

#[tauri::command]
pub async fn create_purchase(
    pool: State<'_, DbPool>,
    req: CreatePurchaseRequest,
) -> AppResult<PurchaseWithDetails> {
    if req.items.is_empty() {
        return Err(AppError::Validation("Purchase must have at least one item".to_string()));
    }

    let purchase_id = uuid::Uuid::new_v4().to_string();
    let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM purchases")
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;
    let purchase_number = format!("PO-{:04}", count.0 + 1);

    let supplier: (String, Option<String>) = sqlx::query_as(
        "SELECT name, gstin FROM suppliers WHERE id = ?"
    )
    .bind(&req.supplier_id)
    .fetch_one(&*pool)
    .await
    .map_err(AppError::Database)?;

    let mut subtotal = 0.0;
    let mut cgst_total = 0.0;
    let mut sgst_total = 0.0;
    let igst_total = 0.0;
    let mut grand_total = 0.0;

    let now = chrono::Local::now().to_rfc3339();
    let mut tx = pool.begin().await.map_err(AppError::Database)?;

    let mut saved_items = Vec::new();

    for item_req in &req.items {
        let taxable = item_req.quantity * item_req.unit_price;
        let tax = taxable * item_req.gst_rate / 100.0;
        let cgst = tax / 2.0;
        let sgst = tax / 2.0;
        let item_total = taxable + tax;

        subtotal += taxable;
        cgst_total += cgst;
        sgst_total += sgst;
        grand_total += item_total;

        let item_id = uuid::Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT INTO purchase_items (
                id, purchase_id, product_id, variant_id, item_name, hsn_code,
                quantity, unit, unit_price, taxable_amount, gst_rate,
                cgst_amount, sgst_amount, igst_amount, total_amount
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.0, ?)"
        )
        .bind(&item_id)
        .bind(&purchase_id)
        .bind(&item_req.product_id)
        .bind(&item_req.variant_id)
        .bind(&item_req.item_name)
        .bind(&item_req.hsn_code)
        .bind(item_req.quantity)
        .bind(&item_req.unit)
        .bind(item_req.unit_price)
        .bind(taxable)
        .bind(item_req.gst_rate)
        .bind(cgst)
        .bind(sgst)
        .bind(item_total)
        .execute(&mut *tx)
        .await
        .map_err(AppError::Database)?;

        // Update product/variant stock
        if let Some(ref vid) = item_req.variant_id {
            let cur_v_stock: (f64,) = sqlx::query_as(
                "SELECT current_stock FROM product_variants WHERE id = ?"
            )
            .bind(vid)
            .fetch_one(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            let new_stock = cur_v_stock.0 + item_req.quantity;
            sqlx::query("UPDATE product_variants SET current_stock = ?, purchase_price = ? WHERE id = ?")
                .bind(new_stock)
                .bind(item_req.unit_price)
                .bind(vid)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;

            sqlx::query(
                "UPDATE products SET current_stock = (SELECT COALESCE(SUM(current_stock), 0) FROM product_variants WHERE product_id = ?), updated_at = ? WHERE id = ?"
            )
            .bind(&item_req.product_id)
            .bind(&now)
            .bind(&item_req.product_id)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            sqlx::query(
                "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, reference_type, reference_id, notes, created_at)
                 VALUES (?, ?, ?, 'purchase', ?, ?, ?, 'purchase', ?, ?, ?)"
            )
            .bind(uuid::Uuid::new_v4().to_string())
            .bind(&item_req.product_id)
            .bind(vid)
            .bind(item_req.quantity)
            .bind(new_stock)
            .bind(item_req.unit_price)
            .bind(&purchase_id)
            .bind(format!("Purchase stock in {}", purchase_number))
            .bind(&now)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;
        } else {
            let cur_p_stock: (f64,) = sqlx::query_as(
                "SELECT current_stock FROM products WHERE id = ?"
            )
            .bind(&item_req.product_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            let new_stock = cur_p_stock.0 + item_req.quantity;
            sqlx::query("UPDATE products SET current_stock = ?, purchase_price = ?, updated_at = ? WHERE id = ?")
                .bind(new_stock)
                .bind(item_req.unit_price)
                .bind(&now)
                .bind(&item_req.product_id)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;

            sqlx::query(
                "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, reference_type, reference_id, notes, created_at)
                 VALUES (?, ?, NULL, 'purchase', ?, ?, ?, 'purchase', ?, ?, ?)"
            )
            .bind(uuid::Uuid::new_v4().to_string())
            .bind(&item_req.product_id)
            .bind(item_req.quantity)
            .bind(new_stock)
            .bind(item_req.unit_price)
            .bind(&purchase_id)
            .bind(format!("Purchase stock in {}", purchase_number))
            .bind(&now)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;
        }

        saved_items.push(PurchaseItem {
            id: item_id,
            purchase_id: purchase_id.clone(),
            product_id: item_req.product_id.clone(),
            variant_id: item_req.variant_id.clone(),
            item_name: item_req.item_name.clone(),
            hsn_code: item_req.hsn_code.clone(),
            quantity: item_req.quantity,
            unit: item_req.unit.clone(),
            unit_price: item_req.unit_price,
            taxable_amount: taxable,
            gst_rate: item_req.gst_rate,
            cgst_amount: cgst,
            sgst_amount: sgst,
            igst_amount: 0.0,
            total_amount: item_total,
        });
    }

    grand_total -= req.discount_amount;
    let balance = (grand_total - req.paid_amount).max(0.0);
    let payment_status = if balance <= 0.001 {
        "paid".to_string()
    } else if req.paid_amount > 0.001 {
        "partial".to_string()
    } else {
        "unpaid".to_string()
    };

    sqlx::query(
        "INSERT INTO purchases (
            id, purchase_number, invoice_number, purchase_date, supplier_id, supplier_name,
            supplier_gstin, subtotal, discount_amount, taxable_amount, cgst_amount, sgst_amount,
            igst_amount, grand_total, paid_amount, balance_amount, payment_status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(&purchase_id)
    .bind(&purchase_number)
    .bind(&req.invoice_number)
    .bind(&req.purchase_date)
    .bind(&req.supplier_id)
    .bind(&supplier.0)
    .bind(&supplier.1)
    .bind(subtotal)
    .bind(req.discount_amount)
    .bind(subtotal)
    .bind(cgst_total)
    .bind(sgst_total)
    .bind(igst_total)
    .bind(grand_total)
    .bind(req.paid_amount)
    .bind(balance)
    .bind(&payment_status)
    .bind(&req.notes)
    .bind(&now)
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    if req.paid_amount > 0.0 {
        sqlx::query(
            "INSERT INTO purchase_payments (id, purchase_id, payment_mode, amount, reference_no, payment_date, notes)
             VALUES (?, ?, ?, ?, NULL, ?, ?)"
        )
        .bind(uuid::Uuid::new_v4().to_string())
        .bind(&purchase_id)
        .bind(&req.payment_mode)
        .bind(req.paid_amount)
        .bind(&now)
        .bind(Some("Initial purchase payment"))
        .execute(&mut *tx)
        .await
        .map_err(AppError::Database)?;
    }

    if balance > 0.001 {
        sqlx::query(
            "UPDATE suppliers SET current_balance = current_balance + ? WHERE id = ?"
        )
        .bind(balance)
        .bind(&req.supplier_id)
        .execute(&mut *tx)
        .await
        .map_err(AppError::Database)?;
    }

    tx.commit().await.map_err(AppError::Database)?;

    let purchase = sqlx::query_as::<_, Purchase>("SELECT * FROM purchases WHERE id = ?")
        .bind(&purchase_id)
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;

    Ok(PurchaseWithDetails {
        purchase,
        items: saved_items,
    })
}

#[tauri::command]
pub async fn get_purchases(pool: State<'_, DbPool>) -> AppResult<Vec<Purchase>> {
    let purchases = sqlx::query_as::<_, Purchase>(
        "SELECT * FROM purchases ORDER BY purchase_date DESC LIMIT 500"
    )
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(purchases)
}

#[tauri::command]
pub async fn get_purchase_by_id(pool: State<'_, DbPool>, id: String) -> AppResult<PurchaseWithDetails> {
    let purchase = sqlx::query_as::<_, Purchase>("SELECT * FROM purchases WHERE id = ?")
        .bind(&id)
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;

    let items = sqlx::query_as::<_, PurchaseItem>("SELECT * FROM purchase_items WHERE purchase_id = ?")
        .bind(&id)
        .fetch_all(&*pool)
        .await
        .map_err(AppError::Database)?;

    Ok(PurchaseWithDetails { purchase, items })
}
