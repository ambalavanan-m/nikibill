use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

use crate::error::CoreError;
use crate::models::VoucherItem;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum PosCartAction {
    AddItem(VoucherItem),
    RemoveItem { index: usize, item: VoucherItem },
    UpdateQuantity { index: usize, old_qty: Decimal, new_qty: Decimal },
    UpdatePrice { index: usize, old_price: Decimal, new_price: Decimal },
    ApplyDiscount { old_discount: Decimal, new_discount: Decimal },
    ClearCart(Vec<VoucherItem>),
}

pub struct UndoRedoManager {
    undo_stack: Vec<PosCartAction>,
    redo_stack: Vec<PosCartAction>,
    max_history: usize,
}

impl Default for UndoRedoManager {
    fn default() -> Self {
        Self::new(50)
    }
}

impl UndoRedoManager {
    pub fn new(max_history: usize) -> Self {
        Self {
            undo_stack: Vec::new(),
            redo_stack: Vec::new(),
            max_history: if max_history == 0 { 50 } else { max_history },
        }
    }

    pub fn record_action(&mut self, action: PosCartAction) {
        if self.undo_stack.len() >= self.max_history {
            self.undo_stack.remove(0);
        }
        self.undo_stack.push(action);
        self.redo_stack.clear();
    }

    pub fn can_undo(&self) -> bool {
        !self.undo_stack.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.redo_stack.is_empty()
    }

    pub fn undo(
        &mut self,
        cart: &mut Vec<VoucherItem>,
        additional_discount: &mut Decimal,
    ) -> Result<(), CoreError> {
        let action = self.undo_stack.pop().ok_or(CoreError::UndoEmpty)?;
        match &action {
            PosCartAction::AddItem(_) => {
                cart.pop();
            }
            PosCartAction::RemoveItem { index, item } => {
                if *index <= cart.len() {
                    cart.insert(*index, item.clone());
                } else {
                    cart.push(item.clone());
                }
            }
            PosCartAction::UpdateQuantity { index, old_qty, .. } => {
                if let Some(row) = cart.get_mut(*index) {
                    row.quantity = *old_qty;
                }
            }
            PosCartAction::UpdatePrice { index, old_price, .. } => {
                if let Some(row) = cart.get_mut(*index) {
                    row.unit_price = *old_price;
                }
            }
            PosCartAction::ApplyDiscount { old_discount, .. } => {
                *additional_discount = *old_discount;
            }
            PosCartAction::ClearCart(items) => {
                *cart = items.clone();
            }
        }
        self.redo_stack.push(action);
        Ok(())
    }

    pub fn redo(
        &mut self,
        cart: &mut Vec<VoucherItem>,
        additional_discount: &mut Decimal,
    ) -> Result<(), CoreError> {
        let action = self.redo_stack.pop().ok_or(CoreError::RedoEmpty)?;
        match &action {
            PosCartAction::AddItem(item) => {
                cart.push(item.clone());
            }
            PosCartAction::RemoveItem { index, .. } => {
                if *index < cart.len() {
                    cart.remove(*index);
                }
            }
            PosCartAction::UpdateQuantity { index, new_qty, .. } => {
                if let Some(row) = cart.get_mut(*index) {
                    row.quantity = *new_qty;
                }
            }
            PosCartAction::UpdatePrice { index, new_price, .. } => {
                if let Some(row) = cart.get_mut(*index) {
                    row.unit_price = *new_price;
                }
            }
            PosCartAction::ApplyDiscount { new_discount, .. } => {
                *additional_discount = *new_discount;
            }
            PosCartAction::ClearCart(_) => {
                cart.clear();
            }
        }
        self.undo_stack.push(action);
        Ok(())
    }

    pub fn clear(&mut self) {
        self.undo_stack.clear();
        self.redo_stack.clear();
    }
}
