use tauri::State;
use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::settings::{AppSetting, PrinterSetting, ShopProfile};

#[derive(serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct TaxRate {
    pub id: String,
    pub rate_percent: f64,
    pub name: String,
    pub is_default: i64,
    pub is_active: i64,
}

#[tauri::command]
pub async fn get_shop_profile(pool: State<'_, DbPool>) -> AppResult<ShopProfile> {
    let profile = sqlx::query_as::<_, ShopProfile>(
        "SELECT * FROM shop_profile WHERE id = 'default'"
    )
    .fetch_one(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(profile)
}

#[tauri::command]
pub async fn update_shop_profile(
    pool: State<'_, DbPool>,
    profile: ShopProfile,
) -> AppResult<()> {
    let now = chrono::Local::now().to_rfc3339();
    sqlx::query(
        "UPDATE shop_profile SET
            shop_name = ?, tagline = ?, proprietor_name = ?, phone = ?, alternate_phone = ?,
            email = ?, address_line1 = ?, address_line2 = ?, city = ?, state = ?,
            state_code = ?, pincode = ?, gstin = ?, pan = ?, bank_name = ?, bank_account_no = ?,
            bank_ifsc = ?, bank_branch = ?, upi_id = ?, invoice_footer_note = ?,
            terms_conditions = ?, updated_at = ?
         WHERE id = 'default'"
    )
    .bind(profile.shop_name)
    .bind(profile.tagline)
    .bind(profile.proprietor_name)
    .bind(profile.phone)
    .bind(profile.alternate_phone)
    .bind(profile.email)
    .bind(profile.address_line1)
    .bind(profile.address_line2)
    .bind(profile.city)
    .bind(profile.state)
    .bind(profile.state_code)
    .bind(profile.pincode)
    .bind(profile.gstin)
    .bind(profile.pan)
    .bind(profile.bank_name)
    .bind(profile.bank_account_no)
    .bind(profile.bank_ifsc)
    .bind(profile.bank_branch)
    .bind(profile.upi_id)
    .bind(profile.invoice_footer_note)
    .bind(profile.terms_conditions)
    .bind(now)
    .execute(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(())
}

#[tauri::command]
pub async fn get_printer_settings(pool: State<'_, DbPool>) -> AppResult<PrinterSetting> {
    let setting = sqlx::query_as::<_, PrinterSetting>(
        "SELECT * FROM printer_settings WHERE id = 'default'"
    )
    .fetch_one(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(setting)
}

#[tauri::command]
pub async fn update_printer_settings(
    pool: State<'_, DbPool>,
    setting: PrinterSetting,
) -> AppResult<()> {
    let now = chrono::Local::now().to_rfc3339();
    sqlx::query(
        "UPDATE printer_settings SET
            printer_type = ?, selected_printer = ?, auto_print = ?,
            paper_width = ?, print_copies = ?, show_preview = ?, updated_at = ?
         WHERE id = 'default'"
    )
    .bind(setting.printer_type)
    .bind(setting.selected_printer)
    .bind(setting.auto_print)
    .bind(setting.paper_width)
    .bind(setting.print_copies)
    .bind(setting.show_preview)
    .bind(now)
    .execute(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(())
}

#[tauri::command]
pub async fn get_tax_rates(pool: State<'_, DbPool>) -> AppResult<Vec<TaxRate>> {
    let rates = sqlx::query_as::<_, TaxRate>(
        "SELECT id, rate_percent, name, is_default, is_active FROM tax_rates WHERE is_active = 1 ORDER BY rate_percent ASC"
    )
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(rates)
}

#[tauri::command]
pub async fn get_app_settings(pool: State<'_, DbPool>) -> AppResult<Vec<AppSetting>> {
    let rows: Vec<(String, String, String)> = sqlx::query_as(
        "SELECT key, value, updated_at FROM settings"
    )
    .fetch_all(&*pool)
    .await
    .map_err(AppError::Database)?;

    let settings = rows.into_iter().map(|r| AppSetting {
        key: r.0,
        value: r.1,
        updated_at: r.2,
    }).collect();

    Ok(settings)
}

#[tauri::command]
pub async fn update_app_setting(
    pool: State<'_, DbPool>,
    key: String,
    value: String,
) -> AppResult<()> {
    let now = chrono::Local::now().to_rfc3339();
    sqlx::query(
        "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
    )
    .bind(key)
    .bind(value)
    .bind(now)
    .execute(&*pool)
    .await
    .map_err(AppError::Database)?;

    Ok(())
}
