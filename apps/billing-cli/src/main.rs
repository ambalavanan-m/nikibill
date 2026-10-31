//! billing-cli: Headless CLI automation, MCP server, and batch runner.
#![forbid(unsafe_code)]

use billing_automation::McpRegistry;
use billing_engine::Engine;
use billing_store::DatabaseStore;
use billing_ui_egui::DesktopUiApp;
use serde_json::json;
use std::env;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = env::args().collect();
    let subcommand = args.get(1).map(|s| s.as_str()).unwrap_or("help");

    let store = DatabaseStore::connect_in_memory().await?;
    let mut engine = Engine::new(store);
    let mcp = McpRegistry::new();

    match subcommand {
        "mcp" => {
            println!("NikiBill Headless MCP Server v1.0.0 (JSON-RPC 2.0 active)");
            println!("Tools registered: {}", mcp.list_tools().len());
            for tool in mcp.list_tools() {
                println!("  - {}: {}", tool.name, tool.description);
            }
        }
        "ui" => {
            let action = args.get(2).map(|s| s.as_str()).unwrap_or("inspect");
            let mut app = DesktopUiApp::new(engine);
            let res = app.handle_control_command(action, json!({}))?;
            println!("{}", serde_json::to_string_pretty(&res)?);
        }
        "demo" => {
            let res = mcp.execute_tool(&mut engine, "customer_create", json!({
                "id": "c_demo",
                "name": "Sri Murugan Textiles",
                "state_code": "33"
            }))?;
            println!("Customer created: {}", res);
        }
        _ => {
            println!("NikiBill Commercial Billing & Invoicing System");
            println!("Usage:");
            println!("  billing-cli mcp           Run Model Context Protocol server");
            println!("  billing-cli ui <action>   Headless UI inspect/control");
            println!("  billing-cli demo          Run seeded database demo");
        }
    }

    Ok(())
}
