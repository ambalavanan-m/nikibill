use tauri::State;
use crate::database::DbPool;
use crate::errors::AppResult;
use crate::models::user::{ChangePasswordRequest, LoginRequest, UserProfile};
use crate::services::auth_service::AuthService;

#[tauri::command]
pub async fn login(pool: State<'_, DbPool>, req: LoginRequest) -> AppResult<UserProfile> {
    AuthService::login(&pool, req).await
}

#[tauri::command]
pub async fn change_password(
    pool: State<'_, DbPool>,
    user_id: String,
    req: ChangePasswordRequest,
) -> AppResult<()> {
    AuthService::change_password(&pool, &user_id, req).await
}
