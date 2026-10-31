use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::invoice::{
    CreateInvoiceRequest, Invoice, InvoiceItem, InvoicePayment, InvoiceWithDetails,
};
use crate::services::gst_calculator::{GstCalculator, GstItemCalculation, GstItemInput};
use crate::utils::amount_in_words;
use chrono::Datelike;

pub struct InvoiceService;

impl InvoiceService {
    /// Generate the next unique sequential invoice number
    pub async fn get_next_invoice_number(pool: &DbPool) -> AppResult<String> {
        let now = chrono::Local::now();
        // Indian Financial Year: April to March. E.g. Oct 2026 -> FY 2026-27
        let year = now.year();
        let month = now.month();
        let fiscal_year = if month >= 4 {
            format!("{}-{:02}", year, (year + 1) % 100)
        } else {
            format!("{}-{:02}", year - 1, year % 100)
        };

        let mut tx = pool.begin().await.map_err(AppError::Database)?;

        let row: Option<(i64, String)> = sqlx::query_as(
            "SELECT current_number, prefix FROM invoice_sequences WHERE fiscal_year = ?"
        )
        .bind(&fiscal_year)
        .fetch_optional(&mut *tx)
        .await
        .map_err(AppError::Database)?;

        let (next_num, prefix) = match row {
            Some((current, p)) => {
                let n = current + 1;
                sqlx::query(
                    "UPDATE invoice_sequences SET current_number = ? WHERE fiscal_year = ?"
                )
                .bind(n)
                .bind(&fiscal_year)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;
                (n, p)
            }
            None => {
                let prefix = "NB".to_string();
                sqlx::query(
                    "INSERT INTO invoice_sequences (fiscal_year, current_number, prefix) VALUES (?, 1, ?)"
                )
                .bind(&fiscal_year)
                .bind(&prefix)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;
                (1, prefix)
            }
        };

        tx.commit().await.map_err(AppError::Database)?;

        Ok(format!("{}/{}/{:04}", prefix, fiscal_year, next_num))
    }

    /// Create an invoice with full transactional consistency (stock deduction, movement logs, payments)
    pub async fn create_invoice(
        pool: &DbPool,
        req: CreateInvoiceRequest,
        created_by: Option<String>,
    ) -> AppResult<InvoiceWithDetails> {
        if req.items.is_empty() {
            return Err(AppError::Validation("Invoice must have at least one item".to_string()));
        }

        // Check if negative stock is allowed from settings
        let allow_neg_setting: Option<(String,)> = sqlx::query_as(
            "SELECT value FROM settings WHERE key = 'allow_negative_stock'"
        )
        .fetch_optional(pool)
        .await
        .map_err(AppError::Database)?;

        let allow_negative_stock = allow_neg_setting.map(|s| s.0 == "true").unwrap_or(false);

        // Fetch shop profile state for intra vs inter state determination
        let shop_state_code: (String,) = sqlx::query_as(
            "SELECT state_code FROM shop_profile WHERE id = 'default'"
        )
        .fetch_one(pool)
        .await
        .unwrap_or(("33".to_string(),)); // Default Tamil Nadu

        let cust_state_code = req.customer_state_code.clone().unwrap_or_else(|| "33".to_string());
        let is_inter_state = cust_state_code != shop_state_code.0;

        // Perform line item GST calculations
        let mut calculated_items: Vec<(GstItemCalculation, &crate::models::invoice::CreateInvoiceItemRequest)> = Vec::new();
        for item_req in &req.items {
            let input = GstItemInput {
                unit_price: item_req.unit_price,
                quantity: item_req.quantity,
                discount_amount: item_req.discount_amount,
                gst_rate: item_req.gst_rate,
                is_tax_inclusive: item_req.is_tax_inclusive,
                is_inter_state,
            };
            let calc = GstCalculator::calculate_item(&input);
            calculated_items.push((calc, item_req));
        }

        let item_calcs: Vec<GstItemCalculation> = calculated_items.iter().map(|(c, _)| c.clone()).collect();
        let summary = GstCalculator::calculate_invoice(&item_calcs, req.bill_discount, req.apply_round_off);

        let total_paid: f64 = req.payments.iter().map(|p| p.amount).sum();
        let balance = (summary.grand_total - total_paid).max(0.0);
        let payment_status = if balance <= 0.001 {
            "paid".to_string()
        } else if total_paid > 0.001 {
            "partial".to_string()
        } else {
            "unpaid".to_string()
        };

        let payment_mode = if req.payments.len() == 1 {
            req.payments[0].payment_mode.clone()
        } else if req.payments.len() > 1 {
            "split".to_string()
        } else {
            "credit".to_string()
        };

        let invoice_id = uuid::Uuid::new_v4().to_string();
        let invoice_number = Self::get_next_invoice_number(pool).await?;
        let now = chrono::Local::now().to_rfc3339();

        // BEGIN TRANSACTION
        let mut tx = pool.begin().await.map_err(AppError::Database)?;

        // 1. Verify and deduct stock for each item
        for (_calc, item_req) in &calculated_items {
            if let Some(ref vid) = item_req.variant_id {
                let current_variant_stock: (f64,) = sqlx::query_as(
                    "SELECT current_stock FROM product_variants WHERE id = ?"
                )
                .bind(vid)
                .fetch_one(&mut *tx)
                .await
                .map_err(AppError::Database)?;

                if !allow_negative_stock && current_variant_stock.0 < item_req.quantity {
                    return Err(AppError::Business(format!(
                        "Insufficient stock for variant {} of product {}. Available: {}, Requested: {}",
                        vid, item_req.item_name, current_variant_stock.0, item_req.quantity
                    )));
                }

                let new_stock = current_variant_stock.0 - item_req.quantity;
                sqlx::query("UPDATE product_variants SET current_stock = ? WHERE id = ?")
                    .bind(new_stock)
                    .bind(vid)
                    .execute(&mut *tx)
                    .await
                    .map_err(AppError::Database)?;

                // Update parent product stock aggregate
                sqlx::query(
                    "UPDATE products SET current_stock = (SELECT COALESCE(SUM(current_stock), 0) FROM product_variants WHERE product_id = ?), updated_at = ? WHERE id = ?"
                )
                .bind(&item_req.product_id)
                .bind(&now)
                .bind(&item_req.product_id)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;

                // Record stock movement
                sqlx::query(
                    "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, reference_type, reference_id, notes, created_at)
                     VALUES (?, ?, ?, 'sale', ?, ?, ?, 'invoice', ?, ?, ?)"
                )
                .bind(uuid::Uuid::new_v4().to_string())
                .bind(&item_req.product_id)
                .bind(vid)
                .bind(item_req.quantity)
                .bind(new_stock)
                .bind(item_req.unit_price)
                .bind(&invoice_id)
                .bind(format!("Invoice sale {}", invoice_number))
                .bind(&now)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;
            } else {
                let current_prod_stock: (f64,) = sqlx::query_as(
                    "SELECT current_stock FROM products WHERE id = ?"
                )
                .bind(&item_req.product_id)
                .fetch_one(&mut *tx)
                .await
                .map_err(AppError::Database)?;

                if !allow_negative_stock && current_prod_stock.0 < item_req.quantity {
                    return Err(AppError::Business(format!(
                        "Insufficient stock for product {}. Available: {}, Requested: {}",
                        item_req.item_name, current_prod_stock.0, item_req.quantity
                    )));
                }

                let new_stock = current_prod_stock.0 - item_req.quantity;
                sqlx::query("UPDATE products SET current_stock = ?, updated_at = ? WHERE id = ?")
                    .bind(new_stock)
                    .bind(&now)
                    .bind(&item_req.product_id)
                    .execute(&mut *tx)
                    .await
                    .map_err(AppError::Database)?;

                // Record stock movement
                sqlx::query(
                    "INSERT INTO stock_movements (id, product_id, variant_id, movement_type, quantity, balance_after, unit_price, reference_type, reference_id, notes, created_at)
                     VALUES (?, ?, NULL, 'sale', ?, ?, ?, 'invoice', ?, ?, ?)"
                )
                .bind(uuid::Uuid::new_v4().to_string())
                .bind(&item_req.product_id)
                .bind(item_req.quantity)
                .bind(new_stock)
                .bind(item_req.unit_price)
                .bind(&invoice_id)
                .bind(format!("Invoice sale {}", invoice_number))
                .bind(&now)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;
            }
        }

        // 2. Insert Invoice Record
        sqlx::query(
            "INSERT INTO invoices (
                id, invoice_number, invoice_date, customer_id, customer_name, customer_phone,
                customer_gstin, customer_state, customer_state_code, place_of_supply,
                subtotal, discount_amount, taxable_amount, cgst_amount, sgst_amount, igst_amount,
                round_off, grand_total, paid_amount, balance_amount, payment_status, payment_mode,
                notes, is_returned, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)"
        )
        .bind(&invoice_id)
        .bind(&invoice_number)
        .bind(&now)
        .bind(&req.customer_id)
        .bind(&req.customer_name)
        .bind(&req.customer_phone)
        .bind(&req.customer_gstin)
        .bind(req.customer_state.unwrap_or_else(|| "Tamil Nadu".to_string()))
        .bind(&cust_state_code)
        .bind(req.place_of_supply.unwrap_or_else(|| "Tamil Nadu".to_string()))
        .bind(summary.subtotal)
        .bind(summary.discount_amount)
        .bind(summary.taxable_amount)
        .bind(summary.cgst_amount)
        .bind(summary.sgst_amount)
        .bind(summary.igst_amount)
        .bind(summary.round_off)
        .bind(summary.grand_total)
        .bind(total_paid)
        .bind(balance)
        .bind(&payment_status)
        .bind(&payment_mode)
        .bind(&req.notes)
        .bind(created_by)
        .bind(&now)
        .execute(&mut *tx)
        .await
        .map_err(AppError::Database)?;

        // 3. Insert Invoice Items
        let mut saved_items: Vec<InvoiceItem> = Vec::new();
        for (calc, item_req) in calculated_items {
            let item_id = uuid::Uuid::new_v4().to_string();
            sqlx::query(
                "INSERT INTO invoice_items (
                    id, invoice_id, product_id, variant_id, item_name, product_code, sku, hsn_code,
                    quantity, unit, unit_price, discount_amount, taxable_amount, gst_rate,
                    cgst_amount, sgst_amount, igst_amount, total_amount
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            )
            .bind(&item_id)
            .bind(&invoice_id)
            .bind(&item_req.product_id)
            .bind(&item_req.variant_id)
            .bind(&item_req.item_name)
            .bind(&item_req.product_code)
            .bind(&item_req.sku)
            .bind(&item_req.hsn_code)
            .bind(item_req.quantity)
            .bind(&item_req.unit)
            .bind(item_req.unit_price)
            .bind(calc.discount_amount)
            .bind(calc.taxable_amount)
            .bind(calc.gst_rate)
            .bind(calc.cgst_amount)
            .bind(calc.sgst_amount)
            .bind(calc.igst_amount)
            .bind(calc.total_amount)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            saved_items.push(InvoiceItem {
                id: item_id,
                invoice_id: invoice_id.clone(),
                product_id: item_req.product_id.clone(),
                variant_id: item_req.variant_id.clone(),
                item_name: item_req.item_name.clone(),
                product_code: item_req.product_code.clone(),
                sku: item_req.sku.clone(),
                hsn_code: item_req.hsn_code.clone(),
                quantity: item_req.quantity,
                unit: item_req.unit.clone(),
                unit_price: item_req.unit_price,
                discount_amount: calc.discount_amount,
                taxable_amount: calc.taxable_amount,
                gst_rate: calc.gst_rate,
                cgst_amount: calc.cgst_amount,
                sgst_amount: calc.sgst_amount,
                igst_amount: calc.igst_amount,
                total_amount: calc.total_amount,
            });
        }

        // 4. Insert Payments
        let mut saved_payments: Vec<InvoicePayment> = Vec::new();
        for p in req.payments {
            let pid = uuid::Uuid::new_v4().to_string();
            sqlx::query(
                "INSERT INTO invoice_payments (id, invoice_id, payment_mode, amount, reference_no, payment_date, notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?)"
            )
            .bind(&pid)
            .bind(&invoice_id)
            .bind(&p.payment_mode)
            .bind(p.amount)
            .bind(&p.reference_no)
            .bind(&now)
            .bind(None::<String>)
            .execute(&mut *tx)
            .await
            .map_err(AppError::Database)?;

            saved_payments.push(InvoicePayment {
                id: pid,
                invoice_id: invoice_id.clone(),
                payment_mode: p.payment_mode,
                amount: p.amount,
                reference_no: p.reference_no,
                payment_date: now.clone(),
                notes: None,
            });
        }

        // 5. Update customer balance if credit sale
        if let Some(ref cid) = req.customer_id {
            if balance > 0.001 {
                sqlx::query(
                    "UPDATE customers SET current_balance = current_balance + ? WHERE id = ?"
                )
                .bind(balance)
                .bind(cid)
                .execute(&mut *tx)
                .await
                .map_err(AppError::Database)?;
            }
        }

        // COMMIT TRANSACTION
        tx.commit().await.map_err(AppError::Database)?;

        let invoice: Invoice = sqlx::query_as("SELECT * FROM invoices WHERE id = ?")
            .bind(&invoice_id)
            .fetch_one(pool)
            .await
            .map_err(AppError::Database)?;

        let in_words = amount_in_words(invoice.grand_total);

        Ok(InvoiceWithDetails {
            invoice,
            items: saved_items,
            payments: saved_payments,
            amount_in_words: in_words,
        })
    }

    pub async fn get_invoice_by_id(pool: &DbPool, id: &str) -> AppResult<InvoiceWithDetails> {
        let invoice: Invoice = sqlx::query_as("SELECT * FROM invoices WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await
            .map_err(AppError::Database)?
            .ok_or_else(|| AppError::NotFound(format!("Invoice with id {} not found", id)))?;

        let items: Vec<InvoiceItem> = sqlx::query_as("SELECT * FROM invoice_items WHERE invoice_id = ?")
            .bind(id)
            .fetch_all(pool)
            .await
            .map_err(AppError::Database)?;

        let payments: Vec<InvoicePayment> = sqlx::query_as("SELECT * FROM invoice_payments WHERE invoice_id = ?")
            .bind(id)
            .fetch_all(pool)
            .await
            .map_err(AppError::Database)?;

        let in_words = amount_in_words(invoice.grand_total);

        Ok(InvoiceWithDetails {
            invoice,
            items,
            payments,
            amount_in_words: in_words,
        })
    }

    pub async fn get_invoice_by_number(pool: &DbPool, number: &str) -> AppResult<InvoiceWithDetails> {
        let invoice: Invoice = sqlx::query_as("SELECT * FROM invoices WHERE invoice_number = ?")
            .bind(number)
            .fetch_optional(pool)
            .await
            .map_err(AppError::Database)?
            .ok_or_else(|| AppError::NotFound(format!("Invoice {} not found", number)))?;

        Self::get_invoice_by_id(pool, &invoice.id).await
    }
}
