//! billing-automation: Model Context Protocol (MCP) server & headless tool registry.
#![forbid(unsafe_code)]

use billing_engine::Engine;
use billing_model::{Customer, InvoiceLineItem};
use billing_money::{Currency, Decimal, Money};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum AutomationError {
    #[error("Engine error: {0}")]
    Engine(#[from] billing_engine::EngineError),
    #[error("Model validation error: {0}")]
    Model(#[from] billing_model::ModelError),
    #[error("Money error: {0}")]
    Money(#[from] billing_money::MoneyError),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Unknown tool: {0}")]
    UnknownTool(String),
    #[error("Invalid parameters: {0}")]
    InvalidParams(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolDefinition {
    pub name: String,
    pub description: String,
    pub input_schema: Value,
}

pub struct McpRegistry {
    tools: Vec<ToolDefinition>,
}

impl Default for McpRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl McpRegistry {
    pub fn new() -> Self {
        let tools = vec![
            ToolDefinition {
                name: "customer_list".into(),
                description: "List all registered retail and B2B customers".into(),
                input_schema: json!({
                    "type": "object",
                    "properties": {}
                }),
            },
            ToolDefinition {
                name: "customer_create".into(),
                description: "Register a new customer with state code for GST compliance".into(),
                input_schema: json!({
                    "type": "object",
                    "required": ["id", "name", "state_code"],
                    "properties": {
                        "id": { "type": "string" },
                        "name": { "type": "string" },
                        "phone": { "type": "string" },
                        "gstin": { "type": "string" },
                        "state_code": { "type": "string" }
                    }
                }),
            },
            ToolDefinition {
                name: "invoice_create".into(),
                description: "Create and finalize an invoice with deterministic GST calculations".into(),
                input_schema: json!({
                    "type": "object",
                    "required": ["invoice_id", "date", "items"],
                    "properties": {
                        "invoice_id": { "type": "string" },
                        "customer_id": { "type": "string" },
                        "date": { "type": "string" },
                        "is_interstate": { "type": "boolean" },
                        "items": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "required": ["item_id", "sku", "name", "hsn", "qty", "rate", "gst_rate"],
                                "properties": {
                                    "item_id": { "type": "string" },
                                    "sku": { "type": "string" },
                                    "name": { "type": "string" },
                                    "hsn": { "type": "string" },
                                    "qty": { "type": "string" },
                                    "rate": { "type": "string" },
                                    "gst_rate": { "type": "integer" }
                                }
                            }
                        }
                    }
                }),
            },
            ToolDefinition {
                name: "invoice_get".into(),
                description: "Retrieve processed invoice details by ID".into(),
                input_schema: json!({
                    "type": "object",
                    "required": ["invoice_id"],
                    "properties": {
                        "invoice_id": { "type": "string" }
                    }
                }),
            },
        ];
        Self { tools }
    }

    pub fn list_tools(&self) -> &[ToolDefinition] {
        &self.tools
    }

    pub fn execute_tool(&self, engine: &mut Engine, tool_name: &str, params: Value) -> Result<Value, AutomationError> {
        match tool_name {
            "customer_list" => {
                let customers = engine.list_customers();
                Ok(serde_json::to_value(customers)?)
            }
            "customer_create" => {
                let id = params.get("id").and_then(|v| v.as_str()).unwrap_or("c_auto");
                let name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
                let state_code = params.get("state_code").and_then(|v| v.as_str()).unwrap_or("33");

                let mut customer = Customer::new(id, name, state_code)?;
                if let Some(phone) = params.get("phone").and_then(|v| v.as_str()) {
                    customer.phone = Some(phone.to_string());
                }
                if let Some(gstin) = params.get("gstin").and_then(|v| v.as_str()) {
                    customer.gstin = Some(gstin.to_string());
                }

                engine.add_customer(customer)?;
                Ok(json!({ "status": "success", "id": id }))
            }
            "invoice_create" => {
                let inv_id = params.get("invoice_id").and_then(|v| v.as_str()).unwrap_or("inv_auto");
                let date = params.get("date").and_then(|v| v.as_str()).unwrap_or("2026-10-31");
                let cust_id = params.get("customer_id").and_then(|v| v.as_str()).map(|s| s.to_string());
                let is_interstate = params.get("is_interstate").and_then(|v| v.as_bool()).unwrap_or(false);

                let raw_items = params.get("items").and_then(|v| v.as_array()).ok_or_else(|| {
                    AutomationError::InvalidParams("items must be an array".into())
                })?;

                let mut items = Vec::new();
                for it in raw_items {
                    let item_id = it.get("item_id").and_then(|v| v.as_str()).unwrap_or("i1");
                    let sku = it.get("sku").and_then(|v| v.as_str()).unwrap_or("SKU");
                    let name = it.get("name").and_then(|v| v.as_str()).unwrap_or("Item");
                    let hsn = it.get("hsn").and_then(|v| v.as_str()).unwrap_or("6205");
                    let qty_str = it.get("qty").and_then(|v| v.as_str()).unwrap_or("1.0000");
                    let rate_str = it.get("rate").and_then(|v| v.as_str()).unwrap_or("100.0000");
                    let gst_rate = it.get("gst_rate").and_then(|v| v.as_u64()).unwrap_or(5) as u32;

                    items.push(InvoiceLineItem {
                        item_id: item_id.into(),
                        sku: sku.into(),
                        name: name.into(),
                        hsn: hsn.into(),
                        quantity: Decimal::parse(qty_str)?,
                        unit_rate: Money::new(Decimal::parse(rate_str)?, Currency::INR),
                        discount_amount: Money::zero(Currency::INR),
                        gst_rate_percent: gst_rate,
                    });
                }

                let processed = engine.create_and_finalize_invoice(
                    inv_id,
                    cust_id,
                    date,
                    items,
                    Money::zero(Currency::INR),
                    is_interstate,
                )?;

                Ok(serde_json::to_value(processed)?)
            }
            "invoice_get" => {
                let id = params.get("invoice_id").and_then(|v| v.as_str()).unwrap_or("");
                let invoice = engine.get_invoice(id);
                Ok(serde_json::to_value(invoice)?)
            }
            other => Err(AutomationError::UnknownTool(other.into())),
        }
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use billing_store::DatabaseStore;

    #[tokio::test]
    pub async fn test_mcp_tools() {
        let store = DatabaseStore::connect_in_memory().await.expect("db ok");
        let mut engine = Engine::new(store);
        let registry = McpRegistry::new();

        let create_param = json!({
            "id": "c100",
            "name": "Kavitha Textiles",
            "state_code": "33"
        });
        let res = registry.execute_tool(&mut engine, "customer_create", create_param).expect("tool ok");
        assert_eq!(res["status"], "success");

        let list_res = registry.execute_tool(&mut engine, "customer_list", json!({})).expect("list ok");
        let arr = list_res.as_array().expect("array");
        assert_eq!(arr.len(), 1);
    }
}
