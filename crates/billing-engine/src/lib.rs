//! billing-engine: Unified facade orchestrating L1-L4 modules with transactional Undo/Redo.
#![forbid(unsafe_code)]

use billing_audit::AuditLedger;
use billing_invoicing::{InvoiceStateMachine, ProcessedInvoice};
use billing_model::{Customer, InvoiceLineItem, ItemCatalog};
use billing_money::Money;
use billing_numbering::InvoiceNumberSequencer;
use billing_payments::PaymentRecord;
use billing_store::{DatabaseStore, StoreError};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum EngineError {
    #[error("Store error: {0}")]
    Store(#[from] StoreError),
    #[error("Invoicing error: {0}")]
    Invoicing(#[from] billing_invoicing::InvoicingError),
    #[error("Payment error: {0}")]
    Payment(#[from] billing_payments::PaymentError),
    #[error("Audit error: {0}")]
    Audit(#[from] billing_audit::AuditError),
    #[error("Entity not found: {0}")]
    NotFound(String),
    #[error("Undo stack empty")]
    UndoEmpty,
    #[error("Redo stack empty")]
    RedoEmpty,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum EngineEvent {
    CustomerCreated(String),
    ItemCataloged(String),
    InvoiceFinalized(String),
    PaymentRecorded(String),
}

pub trait Command: std::fmt::Debug {
    fn execute(&mut self, state: &mut EngineState) -> Result<(), EngineError>;
    fn undo(&mut self, state: &mut EngineState) -> Result<(), EngineError>;
}

#[derive(Debug, Default)]
pub struct EngineState {
    pub customers: HashMap<String, Customer>,
    pub items: HashMap<String, ItemCatalog>,
    pub invoices: HashMap<String, ProcessedInvoice>,
    pub payments: Vec<PaymentRecord>,
}

#[derive(Debug)]
pub struct AddCustomerCmd {
    pub customer: Customer,
}

impl Command for AddCustomerCmd {
    fn execute(&mut self, state: &mut EngineState) -> Result<(), EngineError> {
        state.customers.insert(self.customer.id.clone(), self.customer.clone());
        Ok(())
    }

    fn undo(&mut self, state: &mut EngineState) -> Result<(), EngineError> {
        state.customers.remove(&self.customer.id);
        Ok(())
    }
}

#[derive(Debug)]
pub struct AddItemCmd {
    pub item: ItemCatalog,
}

impl Command for AddItemCmd {
    fn execute(&mut self, state: &mut EngineState) -> Result<(), EngineError> {
        state.items.insert(self.item.id.clone(), self.item.clone());
        Ok(())
    }

    fn undo(&mut self, state: &mut EngineState) -> Result<(), EngineError> {
        state.items.remove(&self.item.id);
        Ok(())
    }
}

pub struct Engine {
    store: DatabaseStore,
    sequencer: InvoiceNumberSequencer,
    audit: AuditLedger,
    state: EngineState,
    undo_stack: Vec<Box<dyn Command>>,
    redo_stack: Vec<Box<dyn Command>>,
    events: Vec<EngineEvent>,
}

impl Engine {
    pub fn new(store: DatabaseStore) -> Self {
        let sequencer = InvoiceNumberSequencer::new("INV", 2026, 0);
        let audit = AuditLedger::new();
        Self {
            store,
            sequencer,
            audit,
            state: EngineState::default(),
            undo_stack: Vec::new(),
            redo_stack: Vec::new(),
            events: Vec::new(),
        }
    }

    pub fn store(&self) -> &DatabaseStore {
        &self.store
    }

    pub fn execute_cmd(&mut self, mut cmd: Box<dyn Command>) -> Result<(), EngineError> {
        cmd.execute(&mut self.state)?;
        self.undo_stack.push(cmd);
        self.redo_stack.clear();
        Ok(())
    }

    pub fn undo(&mut self) -> Result<(), EngineError> {
        let mut cmd = self.undo_stack.pop().ok_or(EngineError::UndoEmpty)?;
        cmd.undo(&mut self.state)?;
        self.redo_stack.push(cmd);
        Ok(())
    }

    pub fn redo(&mut self) -> Result<(), EngineError> {
        let mut cmd = self.redo_stack.pop().ok_or(EngineError::RedoEmpty)?;
        cmd.execute(&mut self.state)?;
        self.undo_stack.push(cmd);
        Ok(())
    }

    pub fn add_customer(&mut self, customer: Customer) -> Result<(), EngineError> {
        let id = customer.id.clone();
        self.audit.record_event("CUSTOMER_ADD", &customer)?;
        self.execute_cmd(Box::new(AddCustomerCmd { customer }))?;
        self.events.push(EngineEvent::CustomerCreated(id));
        Ok(())
    }

    pub fn add_item(&mut self, item: ItemCatalog) -> Result<(), EngineError> {
        let id = item.id.clone();
        self.audit.record_event("ITEM_CATALOG_ADD", &item)?;
        self.execute_cmd(Box::new(AddItemCmd { item }))?;
        self.events.push(EngineEvent::ItemCataloged(id));
        Ok(())
    }

    pub fn create_and_finalize_invoice(
        &mut self,
        invoice_id: &str,
        customer_id: Option<String>,
        date: &str,
        items: Vec<InvoiceLineItem>,
        bill_discount: Money,
        is_interstate: bool,
    ) -> Result<ProcessedInvoice, EngineError> {
        let mut draft = InvoiceStateMachine::create_draft(invoice_id, date, customer_id);
        draft.items = items;
        let processed = InvoiceStateMachine::finalize(&mut draft, &self.sequencer, bill_discount, is_interstate)?;
        self.state.invoices.insert(processed.invoice.id.clone(), processed.clone());
        self.audit.record_event("INVOICE_FINALIZED", &processed)?;
        self.events.push(EngineEvent::InvoiceFinalized(processed.invoice.invoice_number.clone()));
        Ok(processed)
    }

    pub fn get_customer(&self, id: &str) -> Option<&Customer> {
        self.state.customers.get(id)
    }

    pub fn list_customers(&self) -> Vec<&Customer> {
        self.state.customers.values().collect()
    }

    pub fn get_item(&self, id: &str) -> Option<&ItemCatalog> {
        self.state.items.get(id)
    }

    pub fn list_items(&self) -> Vec<&ItemCatalog> {
        self.state.items.values().collect()
    }

    pub fn get_invoice(&self, id: &str) -> Option<&ProcessedInvoice> {
        self.state.invoices.get(id)
    }

    pub fn list_invoices(&self) -> Vec<&ProcessedInvoice> {
        self.state.invoices.values().collect()
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[tokio::test]
    pub async fn test_undo_redo() {
        let store = DatabaseStore::connect_in_memory().await.expect("db ok");
        let mut engine = Engine::new(store);

        let cust = Customer::new("c1", "Ramesh Kumar", "33").expect("valid");
        engine.add_customer(cust).expect("add ok");
        assert_eq!(engine.list_customers().len(), 1);

        engine.undo().expect("undo ok");
        assert_eq!(engine.list_customers().len(), 0);

        engine.redo().expect("redo ok");
        assert_eq!(engine.list_customers().len(), 1);
    }
}
