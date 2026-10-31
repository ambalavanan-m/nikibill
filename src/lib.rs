pub mod commands;
pub mod database;
pub mod errors;
pub mod models;
pub mod services;
pub mod utils;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::block_on(async move {
                let pool = database::init_database(None).await.expect("Failed to initialize database");
                handle.manage(pool);
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Auth
            commands::auth::login,
            commands::auth::change_password,
            // Dashboard
            commands::dashboard::get_dashboard_data,
            // Products & Categories
            commands::products::get_categories,
            commands::products::create_category,
            commands::products::get_products,
            commands::products::create_product,
            commands::products::update_product,
            commands::products::delete_product,
            // Inventory
            commands::inventory::adjust_stock,
            commands::inventory::get_stock_movements,
            // Invoices
            commands::invoices::get_next_invoice_number,
            commands::invoices::create_invoice,
            commands::invoices::get_invoice_by_id,
            commands::invoices::get_invoice_by_number,
            commands::invoices::get_invoices,
            // Purchases
            commands::purchases::create_purchase,
            commands::purchases::get_purchases,
            commands::purchases::get_purchase_by_id,
            // Customers
            commands::customers::get_customers,
            commands::customers::create_customer,
            commands::customers::update_customer,
            commands::customers::record_customer_payment,
            commands::customers::get_customer_ledger,
            // Suppliers
            commands::suppliers::get_suppliers,
            commands::suppliers::create_supplier,
            commands::suppliers::update_supplier,
            commands::suppliers::record_supplier_payment,
            commands::suppliers::get_supplier_ledger,
            // Expenses
            commands::expenses::get_expenses,
            commands::expenses::create_expense,
            commands::expenses::delete_expense,
            // Returns
            commands::returns::create_sale_return,
            commands::returns::get_returns,
            // Reports
            commands::reports::get_gst_sales_report,
            commands::reports::get_hsn_summary,
            commands::reports::get_profit_report,
            // Settings
            commands::settings::get_shop_profile,
            commands::settings::update_shop_profile,
            commands::settings::get_printer_settings,
            commands::settings::update_printer_settings,
            commands::settings::get_tax_rates,
            commands::settings::get_app_settings,
            commands::settings::update_app_setting,
            // Backup
            commands::backup::create_backup,
            commands::backup::get_backup_history,
            commands::backup::restore_backup,
            commands::backup::get_default_backup_directory,
        ])
        .run(tauri::generate_context!())
        .expect("error while running NikiBill application");
}
