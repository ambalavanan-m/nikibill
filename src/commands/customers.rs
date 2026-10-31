use tauri::State;
use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::customer::{CreateCustomerRequest, Customer, CustomerLedgerEntry, CustomerPayment};

#[tauri::command]
pub async fn get_customers(pool: State<'_, DbPool>) -> AppResult<Vec<Customer>> {
    let customers = sqlx::query_as::<_, Customer>(
        "SELECT id, name, phone, email, address, city, state, state_code, gstin, opening_balance, current_balance, is_active, created_at
         FROM customers WHERE is_active = 1 ORDER BY name ASC"
    )
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(customers)
}

#[tauri::command]
pub async fn create_customer(
    pool: State<'_, DbPool>,
    req: CreateCustomerRequest,
) -> AppResult<Customer> {
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Local::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO customers (id, name, phone, email, address, city, state, state_code, gstin, opening_balance, current_balance, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)"
    )
    .bind(&id)
    .bind(&req.name)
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

    let customer = sqlx::query_as::<_, Customer>("SELECT * FROM customers WHERE id = ?")
        .bind(&id)
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;

    Ok(customer)
}

#[tauri::command]
pub async fn update_customer(
    pool: State<'_, DbPool>,
    id: String,
    name: String,
    phone: Option<String>,
    email: Option<String>,
    address: Option<String>,
    city: Option<String>,
    state: String,
    state_code: String,
    gstin: Option<String>,
) -> AppResult<()> {
    sqlx::query(
        "UPDATE customers SET name = ?, phone = ?, email = ?, address = ?, city = ?, state = ?, state_code = ?, gstin = ? WHERE id = ?"
    )
    .bind(name)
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
pub async fn record_customer_payment(
    pool: State<'_, DbPool>,
    customer_id: String,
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
        "INSERT INTO customer_payments (id, customer_id, payment_date, amount, payment_mode, reference_no, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(uuid::Uuid::new_v4().to_string())
    .bind(&customer_id)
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
        "UPDATE customers SET current_balance = current_balance - ? WHERE id = ?"
    )
    .bind(amount)
    .bind(&customer_id)
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    tx.commit().await.map_err(AppError::Database)?;
    Ok(())
}

#[tauri::command]
pub async fn get_customer_ledger(
    pool: State<'_, DbPool>,
    customer_id: String,
) -> AppResult<Vec<CustomerLedgerEntry>> {
    let mut ledger = Vec::new();

    // 1. Opening balance
    let cust: (f64, String) = sqlx::query_as(
        "SELECT opening_balance, created_at FROM customers WHERE id = ?"
    )
    .bind(&customer_id)
    .fetch_one(&*pool)
    .await
    .map_err(AppError::Database)?;

    let mut running_bal = cust.0;
    ledger.push(CustomerLedgerEntry {
        date: cust.1,
        entry_type: "OPENING".to_string(),
        reference_no: "-".to_string(),
        debit: cust.0,
        credit: 0.0,
        balance: running_bal,
        notes: Some("Opening Balance".to_string()),
    });

    // 2. Invoices (Debit)
    let invoices: Vec<(String, String, f64)> = sqlx::query_as(
        "SELECT invoice_date, invoice_number, grand_total FROM invoices WHERE customer_id = ? ORDER BY invoice_date ASC"
    )
    .bind(&customer_id)
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    for inv in invoices {
        running_bal += inv.2;
        ledger.push(CustomerLedgerEntry {
            date: inv.0,
            entry_type: "INVOICE".to_string(),
            reference_no: inv.1,
            debit: inv.2,
            credit: 0.0,
            balance: running_bal,
            notes: Some("Sales Invoice".to_string()),
        });
    }

    // 3. Customer Payments (Credit)
    let payments: Vec<CustomerPayment> = sqlx::query_as(
        "SELECT * FROM customer_payments WHERE customer_id = ? ORDER BY payment_date ASC"
    )
    .bind(&customer_id)
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    for p in payments {
        running_bal -= p.amount;
        ledger.push(CustomerLedgerEntry {
            date: p.payment_date,
            entry_type: "PAYMENT".to_string(),
            reference_no: p.reference_no.unwrap_or_else(|| "-".to_string()),
            debit: 0.0,
            credit: p.amount,
            balance: running_bal,
            notes: p.notes,
        });
    }

    // Sort by date
    ledger.sort_by(|a, b| a.date.cmp(&b.date));
    Ok(ledger)
}
