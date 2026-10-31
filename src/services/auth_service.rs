use crate::database::DbPool;
use crate::errors::{AppError, AppResult};
use crate::models::user::{ChangePasswordRequest, LoginRequest, User, UserProfile};
use crate::utils::{generate_salt, hash_password, verify_password};

pub struct AuthService;

impl AuthService {
    pub async fn login(pool: &DbPool, req: LoginRequest) -> AppResult<UserProfile> {
        let user: Option<User> = sqlx::query_as(
            "SELECT id, username, password_hash, salt, full_name, role, is_active, created_at, updated_at 
             FROM users WHERE username = ? AND is_active = 1"
        )
        .bind(&req.username)
        .fetch_optional(pool)
        .await
        .map_err(AppError::Database)?;

        let user = user.ok_or_else(|| AppError::Auth("Invalid username or password".to_string()))?;

        if !verify_password(&req.password, &user.salt, &user.password_hash) {
            return Err(AppError::Auth("Invalid username or password".to_string()));
        }

        // Record audit log
        let now = chrono::Local::now().to_rfc3339();
        let _ = sqlx::query(
            "INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, details, ip_or_machine, created_at)
             VALUES (?, ?, 'LOGIN', 'user', ?, 'Successful admin login', 'Windows Desktop', ?)"
        )
        .bind(uuid::Uuid::new_v4().to_string())
        .bind(&user.id)
        .bind(&user.id)
        .bind(&now)
        .execute(pool)
        .await;

        Ok(UserProfile {
            id: user.id,
            username: user.username,
            full_name: user.full_name,
            role: user.role,
        })
    }

    pub async fn change_password(pool: &DbPool, user_id: &str, req: ChangePasswordRequest) -> AppResult<()> {
        let user: Option<User> = sqlx::query_as(
            "SELECT id, username, password_hash, salt, full_name, role, is_active, created_at, updated_at 
             FROM users WHERE id = ?"
        )
        .bind(user_id)
        .fetch_optional(pool)
        .await
        .map_err(AppError::Database)?;

        let user = user.ok_or_else(|| AppError::NotFound("User not found".to_string()))?;

        if !verify_password(&req.old_password, &user.salt, &user.password_hash) {
            return Err(AppError::Auth("Incorrect current password".to_string()));
        }

        if req.new_password.len() < 6 {
            return Err(AppError::Validation("New password must be at least 6 characters".to_string()));
        }

        let new_salt = generate_salt();
        let new_hash = hash_password(&req.new_password, &new_salt);
        let now = chrono::Local::now().to_rfc3339();

        sqlx::query(
            "UPDATE users SET password_hash = ?, salt = ?, updated_at = ? WHERE id = ?"
        )
        .bind(new_hash)
        .bind(new_salt)
        .bind(&now)
        .bind(user_id)
        .execute(pool)
        .await
        .map_err(AppError::Database)?;

        Ok(())
    }
}
