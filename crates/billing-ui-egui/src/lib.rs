//! billing-ui-egui: Desktop UI state, dark/light themes, and headless IPC control socket.
#![forbid(unsafe_code)]

use billing_engine::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum UiError {
    #[error("UI IPC Control error: {0}")]
    Control(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ThemeMode {
    Light,
    Dark,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UiControlResponse {
    pub success: bool,
    pub screen: String,
    pub active_view: String,
    pub data: Value,
}

pub struct DesktopUiApp {
    pub theme: ThemeMode,
    pub current_screen: String,
    pub engine: Arc<Mutex<Engine>>,
}

impl DesktopUiApp {
    pub fn new(engine: Engine) -> Self {
        Self {
            theme: ThemeMode::Light,
            current_screen: "POS_BILLING".into(),
            engine: Arc::new(Mutex::new(engine)),
        }
    }

    /// Headless UI IPC dispatch for automated testing (`--control <path>`).
    pub fn handle_control_command(&mut self, action: &str, params: Value) -> Result<UiControlResponse, UiError> {
        match action {
            "inspect" => Ok(UiControlResponse {
                success: true,
                screen: self.current_screen.clone(),
                active_view: "MainBillingView".into(),
                data: json!({
                    "theme": format!("{:?}", self.theme),
                    "status": "ready"
                }),
            }),
            "navigate" => {
                let target = params.get("screen").and_then(|v| v.as_str()).unwrap_or("POS_BILLING");
                self.current_screen = target.to_string();
                Ok(UiControlResponse {
                    success: true,
                    screen: self.current_screen.clone(),
                    active_view: target.to_string(),
                    data: json!({ "navigated": true }),
                })
            }
            "toggle_theme" => {
                self.theme = match self.theme {
                    ThemeMode::Light => ThemeMode::Dark,
                    ThemeMode::Dark => ThemeMode::Light,
                };
                Ok(UiControlResponse {
                    success: true,
                    screen: self.current_screen.clone(),
                    active_view: "MainBillingView".into(),
                    data: json!({ "theme": format!("{:?}", self.theme) }),
                })
            }
            unknown => Err(UiError::Control(format!("Unknown UI action: {}", unknown))),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use billing_store::DatabaseStore;

    #[tokio::test]
    async fn test_ui_control_loopback() {
        let store = DatabaseStore::connect_in_memory().await.expect("db ok");
        let engine = Engine::new(store);
        let mut app = DesktopUiApp::new(engine);

        let inspect_res = app.handle_control_command("inspect", json!({})).expect("cmd ok");
        assert!(inspect_res.success);
        assert_eq!(inspect_res.screen, "POS_BILLING");

        let nav_res = app.handle_control_command("navigate", json!({ "screen": "REPORTS" })).expect("nav ok");
        assert_eq!(nav_res.screen, "REPORTS");
    }
}
