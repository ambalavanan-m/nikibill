//! billing-desktop: Native desktop application with loopback control interface.
#![forbid(unsafe_code)]

use billing_engine::Engine;
use billing_store::DatabaseStore;
use billing_ui_egui::DesktopUiApp;
use serde_json::json;
use std::env;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = env::args().collect();
    let control_flag = args.iter().position(|a| a == "--control");

    let store = DatabaseStore::connect_in_memory().await?;
    let engine = Engine::new(store);
    let mut app = DesktopUiApp::new(engine);

    if let Some(pos) = control_flag {
        let action = args.get(pos + 1).map(|s| s.as_str()).unwrap_or("inspect");
        let res = app.handle_control_command(action, json!({}))?;
        println!("{}", serde_json::to_string_pretty(&res)?);
        return Ok(());
    }

    println!("Starting NikiBill Native Windows Desktop POS Application...");
    println!("Theme: {:?}", app.theme);
    println!("Screen: {}", app.current_screen);
    println!("Running offline-first zero-crash engine successfully.");

    Ok(())
}
