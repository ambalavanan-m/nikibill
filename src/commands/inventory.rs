use tauri::State;
use crate::database::DbPool;
use crate::errors::AppResult;
use crate::models::inventory::{StockAdjustmentRequest, StockMovementWithProduct};
use crate::services::inventory_service::InventoryService;

#[tauri::command]
pub async fn adjust_stock(pool: State<'_, DbPool>, req: StockAdjustmentRequest) -> AppResult<()> {
    InventoryService::adjust_stock(&pool, req).await
}

#[tauri::command]
pub async fn get_stock_movements(
    pool: State<'_, DbPool>,
    product_id: Option<String>,
    limit: Option<i64>,
) -> AppResult<Vec<StockMovementWithProduct>> {
    let lim = limit.unwrap_or(100);
    InventoryService::get_stock_movements(&pool, product_id, lim).await
}
