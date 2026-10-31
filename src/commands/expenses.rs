use tauri::State;
use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::expense::{CreateExpenseRequest, Expense};

#[tauri::command]
pub async fn get_expenses(
    pool: State<'_, DbPool>,
    start_date: Option<String>,
    end_date: Option<String>,
    category: Option<String>,
) -> AppResult<Vec<Expense>> {
    let mut query = "SELECT * FROM expenses WHERE 1=1".to_string();
    if start_date.is_some() {
        query.push_str(" AND date(expense_date) >= date(?)");
    }
    if end_date.is_some() {
        query.push_str(" AND date(expense_date) <= date(?)");
    }
    if category.is_some() {
        query.push_str(" AND category = ?");
    }
    query.push_str(" ORDER BY expense_date DESC LIMIT 500");

    let mut q = sqlx::query_as::<_, Expense>(&query);
    if let Some(ref s) = start_date {
        q = q.bind(s);
    }
    if let Some(ref e) = end_date {
        q = q.bind(e);
    }
    if let Some(ref c) = category {
        q = q.bind(c);
    }

    let expenses = q.fetch_all(&*pool).await.map_err(AppError::Database)?;
    Ok(expenses)
}

#[tauri::command]
pub async fn create_expense(
    pool: State<'_, DbPool>,
    req: CreateExpenseRequest,
) -> AppResult<Expense> {
    if req.amount <= 0.0 {
        return Err(AppError::Validation("Expense amount must be greater than zero".to_string()));
    }

    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Local::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO expenses (id, expense_date, category, description, amount, payment_mode, receipt_reference, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(&id)
    .bind(&req.expense_date)
    .bind(&req.category)
    .bind(&req.description)
    .bind(req.amount)
    .bind(&req.payment_mode)
    .bind(&req.receipt_reference)
    .bind(&req.notes)
    .bind(&now)
    .execute(&*pool)
    .await
    .map_err(AppError::Database)?;

    let expense = sqlx::query_as::<_, Expense>("SELECT * FROM expenses WHERE id = ?")
        .bind(&id)
        .fetch_one(&*pool)
        .await
        .map_err(AppError::Database)?;

    Ok(expense)
}

#[tauri::command]
pub async fn delete_expense(pool: State<'_, DbPool>, id: String) -> AppResult<()> {
    sqlx::query("DELETE FROM expenses WHERE id = ?")
        .bind(id)
        .execute(&*pool)
        .await
        .map_err(AppError::Database)?;

    Ok(())
}
