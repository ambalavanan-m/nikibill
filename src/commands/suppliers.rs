use tauri::State;
use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::supplier::{CreateSupplierRequest, Supplier, SupplierLedgerEntry, SupplierPayment};

#[tauri::command]
pub async fn get_suppliers(pool: State<'_, DbPool>) -> AppResult<Vec<Supplier>> {
    let suppliers = sqlx::query_as::<_, Supplier>(
        "SELECT id, name, contact_person, phone, email, address, city, state, state_code, gstin, opening_balance, current_balance, is_active, created_at
         FROM suppliers WHERE is_active = 1 ORDER BY name ASC"
    )
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(suppliers)
}

#[tauri::command]
pub async fn create_supplier(
    pool: State<'_, DbPool>,
    req: CreateSupplierRequest,
) -> AppResult<Supplier> {
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Local::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO suppliers (id, name, contact_person, phone, email, address, city, state, state_code, gstin, opening_balance, current_balance, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)"
    )
    .bind(&id)
    .bind(&req.name)
    .bind(&req.contact_person)
    .bind(&req.phone)
    .bind(&req.email)
    .bind(&req.address)
    .bind(&req.city)
    .bind(&req.state)
    .bind(&req.state_code)
    .bind(&req.gstin)
    .bind(req.opening_balance)
    .bind(req.opening_balance)
    .bind(&now)
    .execute(&*pool)
    .await
    .map_err(AppError::Database)?;

    let supplier = sqlx::query_as::<_, Supplier>("SELECT * FROM suppliers WHERE id = ?")
        .bind(&id)
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;

    Ok(supplier)
}

#[tauri::command]
pub async fn update_supplier(
    pool: State<'_, DbPool>,
    id: String,
    name: String,
    contact_person: Option<String>,
    phone: Option<String>,
    email: Option<String>,
    address: Option<String>,
    city: Option<String>,
    state: String,
    state_code: String,
    gstin: Option<String>,
) -> AppResult<()> {
    sqlx::query(
        "UPDATE suppliers SET name = ?, contact_person = ?, phone = ?, email = ?, address = ?, city = ?, state = ?, state_code = ?, gstin = ? WHERE id = ?"
    )
    .bind(name)
    .bind(contact_person)
    .bind(phone)
    .bind(email)
    .bind(address)
    .bind(city)
    .bind(state)
    .bind(state_code)
    .bind(gstin)
    .bind(id)
    .execute(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(())
}

#[tauri::command]
pub async fn record_supplier_payment(
    pool: State<'_, DbPool>,
    supplier_id: String,
    amount: f64,
    payment_mode: String,
    reference_no: Option<String>,
    notes: Option<String>,
) -> AppResult<()> {
    if amount <= 0.0 {
        return Err(AppError::Validation("Payment amount must be greater than zero".to_string()));
    }

    let now = chrono::Local::now().to_rfc3339();
    let mut tx = pool.begin().await.map_err(AppError::Database)?;

    sqlx::query(
        "INSERT INTO supplier_payments (id, supplier_id, payment_date, amount, payment_mode, reference_no, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(uuid::Uuid::new_v4().to_string())
    .bind(&supplier_id)
    .bind(&now)
    .bind(amount)
    .bind(payment_mode)
    .bind(reference_no)
    .bind(notes)
    .bind(&now)
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    sqlx::query(
        "UPDATE suppliers SET current_balance = current_balance - ? WHERE id = ?"
    )
    .bind(amount)
    .bind(&supplier_id)
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    tx.commit().await.map_err(AppError::Database)?;
    Ok(())
}

#[tauri::command]
pub async fn get_supplier_ledger(
    pool: State<'_, DbPool>,
    supplier_id: String,
) -> AppResult<Vec<SupplierLedgerEntry>> {
    let mut ledger = Vec::new();

    // Opening balance
    let sup: (f64, String) = sqlx::query_as(
        "SELECT opening_balance, created_at FROM suppliers WHERE id = ?"
    )
    .bind(&supplier_id)
    .fetch_one(&*pool)
    .await
    .map_err(AppError::Database)?;

    let mut running_bal = sup.0;
    ledger.push(SupplierLedgerEntry {
        date: sup.1,
        entry_type: "OPENING".to_string(),
        reference_no: "-".to_string(),
        debit: 0.0,
        credit: sup.0,
        balance: running_bal,
        notes: Some("Opening Balance".to_string()),
    });

    // Purchases (Credit to supplier balance)
    let purchases: Vec<(String, String, f64)> = sqlx::query_as(
        "SELECT purchase_date, purchase_number, grand_total FROM purchases WHERE supplier_id = ? ORDER BY purchase_date ASC"
    )
    .bind(&supplier_id)
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    for p in purchases {
        running_bal += p.2;
        ledger.push(SupplierLedgerEntry {
            date: p.0,
            entry_type: "PURCHASE".to_string(),
            reference_no: p.1,
            debit: 0.0,
            credit: p.2,
            balance: running_bal,
            notes: Some("Stock Purchase".to_string()),
        });
    }

    // Supplier Payments (Debit - reduces balance)
    let payments: Vec<SupplierPayment> = sqlx::query_as(
        "SELECT * FROM supplier_payments WHERE supplier_id = ? ORDER BY payment_date ASC"
    )
    .bind(&supplier_id)
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    for p in payments {
        running_bal -= p.amount;
        ledger.push(SupplierLedgerEntry {
            date: p.payment_date,
            entry_type: "PAYMENT".to_string(),
            reference_no: p.reference_no.unwrap_or_else(|| "-".to_string()),
            debit: p.amount,
            credit: 0.0,
            balance: running_bal,
            notes: p.notes,
        });
    }

    ledger.sort_by(|a, b| a.date.cmp(&b.date));
    Ok(ledger)
}
