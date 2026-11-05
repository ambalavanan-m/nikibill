use chrono::NaiveDate;
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use serde::{Deserialize, Serialize};

use crate::error::CoreError;
use crate::models::{PaymentMode, Voucher, VoucherType};
use crate::tax::round_financial;

pub const ACC_CASH: &str = "1001";
pub const ACC_BANK: &str = "1002";
pub const ACC_DEBTORS: &str = "1003";
pub const ACC_INVENTORY: &str = "1004";
pub const ACC_INPUT_CGST: &str = "1005";
pub const ACC_INPUT_SGST: &str = "1006";
pub const ACC_INPUT_IGST: &str = "1007";
pub const ACC_INPUT_CESS: &str = "1008";

pub const ACC_CREDITORS: &str = "2001";
pub const ACC_OUTPUT_CGST: &str = "2002";
pub const ACC_OUTPUT_SGST: &str = "2003";
pub const ACC_OUTPUT_IGST: &str = "2004";
pub const ACC_OUTPUT_CESS: &str = "2005";

pub const ACC_CAPITAL: &str = "3001";
pub const ACC_RETAINED_EARNINGS: &str = "3002";

pub const ACC_SALES: &str = "4001";
pub const ACC_OTHER_INCOME: &str = "4002";
pub const ACC_DISCOUNT_RECEIVED: &str = "4003";

pub const ACC_PURCHASES: &str = "5001";
pub const ACC_EXPENSES: &str = "5002";
pub const ACC_DISCOUNT_ALLOWED: &str = "5003";
pub const ACC_ROUND_OFF: &str = "5004";

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct LedgerEntry {
    pub id: String,
    pub voucher_id: Option<String>,
    pub account_code: String,
    pub party_id: Option<String>,
    pub entry_date: NaiveDate,
    pub debit: Decimal,
    pub credit: Decimal,
    pub narration: String,
}

pub fn account_name(code: &str) -> &'static str {
    match code {
        ACC_CASH => "Cash in Hand",
        ACC_BANK => "Bank Account",
        ACC_DEBTORS => "Sundry Debtors (Receivables)",
        ACC_INVENTORY => "Stock / Inventory",
        ACC_INPUT_CGST => "Input CGST",
        ACC_INPUT_SGST => "Input SGST",
        ACC_INPUT_IGST => "Input IGST",
        ACC_INPUT_CESS => "Input Cess",
        ACC_CREDITORS => "Sundry Creditors (Payables)",
        ACC_OUTPUT_CGST => "Output CGST",
        ACC_OUTPUT_SGST => "Output SGST",
        ACC_OUTPUT_IGST => "Output IGST",
        ACC_OUTPUT_CESS => "Output Cess",
        ACC_CAPITAL => "Owner's Capital",
        ACC_RETAINED_EARNINGS => "Retained Earnings",
        ACC_SALES => "Sales Account",
        ACC_OTHER_INCOME => "Other Income",
        ACC_DISCOUNT_RECEIVED => "Discount Received",
        ACC_PURCHASES => "Purchase Account",
        ACC_EXPENSES => "Operating Expenses",
        ACC_DISCOUNT_ALLOWED => "Discount Allowed",
        ACC_ROUND_OFF => "Round-Off Difference",
        _ => "General Ledger Account",
    }
}

pub fn verify_ledger_balance(entries: &[LedgerEntry]) -> Result<(), CoreError> {
    let mut total_debit = dec!(0);
    let mut total_credit = dec!(0);
    for e in entries {
        total_debit += e.debit;
        total_credit += e.credit;
    }
    if total_debit != total_credit {
        return Err(CoreError::UnbalancedLedger {
            debits: total_debit.to_string(),
            credits: total_credit.to_string(),
        });
    }
    Ok(())
}

pub fn generate_ledger_entries(voucher: &Voucher) -> Result<Vec<LedgerEntry>, CoreError> {
    let mut entries = Vec::new();
    let date = voucher.voucher_date;
    let v_id = Some(voucher.id.clone());
    let party_id = voucher.party_id.clone();

    match voucher.voucher_type {
        VoucherType::SalesTaxInvoice | VoucherType::BillOfSupply => {
            // Debit: Cash/Bank/Debtors
            let settlement_acc = match voucher.payment_mode {
                PaymentMode::Cash => ACC_CASH,
                PaymentMode::UPI | PaymentMode::Card | PaymentMode::NetBanking | PaymentMode::Cheque => ACC_BANK,
                PaymentMode::Credit => ACC_DEBTORS,
                PaymentMode::Split => {
                    // Split payment handles Cash + Bank separately
                    ACC_CASH
                }
            };

            if voucher.payment_mode == PaymentMode::Split {
                if let Some(split) = &voucher.split_payment {
                    if split.cash_amount > dec!(0) {
                        entries.push(LedgerEntry {
                            id: format!("{}_dr_cash", voucher.id),
                            voucher_id: v_id.clone(),
                            account_code: ACC_CASH.to_string(),
                            party_id: party_id.clone(),
                            entry_date: date,
                            debit: round_financial(split.cash_amount),
                            credit: dec!(0),
                            narration: format!("Cash receipt for {}", voucher.voucher_number),
                        });
                    }
                    let bank_portion = split.card_amount + split.upi_amount + split.cheque_amount;
                    if bank_portion > dec!(0) {
                        entries.push(LedgerEntry {
                            id: format!("{}_dr_bank", voucher.id),
                            voucher_id: v_id.clone(),
                            account_code: ACC_BANK.to_string(),
                            party_id: party_id.clone(),
                            entry_date: date,
                            debit: round_financial(bank_portion),
                            credit: dec!(0),
                            narration: format!("Digital/Bank receipt for {}", voucher.voucher_number),
                        });
                    }
                    // Remaining unpaid goes to Debtors
                    let accounted = split.cash_amount + bank_portion;
                    if voucher.grand_total > accounted {
                        let balance_due = voucher.grand_total - accounted;
                        entries.push(LedgerEntry {
                            id: format!("{}_dr_debtors", voucher.id),
                            voucher_id: v_id.clone(),
                            account_code: ACC_DEBTORS.to_string(),
                            party_id: party_id.clone(),
                            entry_date: date,
                            debit: round_financial(balance_due),
                            credit: dec!(0),
                            narration: format!("Credit balance on {}", voucher.voucher_number),
                        });
                    }
                } else {
                    entries.push(LedgerEntry {
                        id: format!("{}_dr_main", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: settlement_acc.to_string(),
                        party_id: party_id.clone(),
                        entry_date: date,
                        debit: voucher.grand_total,
                        credit: dec!(0),
                        narration: format!("Sale settlement for {}", voucher.voucher_number),
                    });
                }
            } else {
                entries.push(LedgerEntry {
                    id: format!("{}_dr_main", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: settlement_acc.to_string(),
                    party_id: party_id.clone(),
                    entry_date: date,
                    debit: voucher.grand_total,
                    credit: dec!(0),
                    narration: format!("Sale settlement for {}", voucher.voucher_number),
                });
            }

            // Credit: Sales Account (Taxable Value = Subtotal - Discount)
            let taxable_sale = voucher.subtotal - voucher.discount_amount;
            entries.push(LedgerEntry {
                id: format!("{}_cr_sales", voucher.id),
                voucher_id: v_id.clone(),
                account_code: ACC_SALES.to_string(),
                party_id: party_id.clone(),
                entry_date: date,
                debit: dec!(0),
                credit: round_financial(taxable_sale),
                narration: format!("Revenue from {}", voucher.voucher_number),
            });

            // Credit: Output Taxes
            if voucher.cgst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_cr_cgst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_OUTPUT_CGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: dec!(0),
                    credit: round_financial(voucher.cgst_amount),
                    narration: "Output CGST".to_string(),
                });
            }
            if voucher.sgst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_cr_sgst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_OUTPUT_SGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: dec!(0),
                    credit: round_financial(voucher.sgst_amount),
                    narration: "Output SGST".to_string(),
                });
            }
            if voucher.igst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_cr_igst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_OUTPUT_IGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: dec!(0),
                    credit: round_financial(voucher.igst_amount),
                    narration: "Output IGST".to_string(),
                });
            }
            if voucher.cess_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_cr_cess", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_OUTPUT_CESS.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: dec!(0),
                    credit: round_financial(voucher.cess_amount),
                    narration: "Output Cess".to_string(),
                });
            }

            // Round-off entry
            if voucher.round_off != dec!(0) {
                if voucher.round_off > dec!(0) {
                    // We charged slightly more -> credit round-off
                    entries.push(LedgerEntry {
                        id: format!("{}_round_off", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: ACC_ROUND_OFF.to_string(),
                        party_id: None,
                        entry_date: date,
                        debit: dec!(0),
                        credit: round_financial(voucher.round_off),
                        narration: "Round-off gain".to_string(),
                    });
                } else {
                    // We waived a small fraction -> debit round-off
                    entries.push(LedgerEntry {
                        id: format!("{}_round_off", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: ACC_ROUND_OFF.to_string(),
                        party_id: None,
                        entry_date: date,
                        debit: round_financial(voucher.round_off.abs()),
                        credit: dec!(0),
                        narration: "Round-off discount".to_string(),
                    });
                }
            }
        }
        VoucherType::PurchaseBill => {
            // Debit: Purchases
            let taxable_purchase = voucher.subtotal - voucher.discount_amount;
            entries.push(LedgerEntry {
                id: format!("{}_dr_pur", voucher.id),
                voucher_id: v_id.clone(),
                account_code: ACC_PURCHASES.to_string(),
                party_id: party_id.clone(),
                entry_date: date,
                debit: round_financial(taxable_purchase),
                credit: dec!(0),
                narration: format!("Purchase bill {}", voucher.voucher_number),
            });

            // Debit: Input Tax Credits
            if voucher.cgst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_dr_in_cgst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_INPUT_CGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: round_financial(voucher.cgst_amount),
                    credit: dec!(0),
                    narration: "Input CGST ITC".to_string(),
                });
            }
            if voucher.sgst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_dr_in_sgst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_INPUT_SGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: round_financial(voucher.sgst_amount),
                    credit: dec!(0),
                    narration: "Input SGST ITC".to_string(),
                });
            }
            if voucher.igst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_dr_in_igst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_INPUT_IGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: round_financial(voucher.igst_amount),
                    credit: dec!(0),
                    narration: "Input IGST ITC".to_string(),
                });
            }
            if voucher.cess_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_dr_in_cess", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_INPUT_CESS.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: round_financial(voucher.cess_amount),
                    credit: dec!(0),
                    narration: "Input Cess ITC".to_string(),
                });
            }

            // Round-off
            if voucher.round_off != dec!(0) {
                if voucher.round_off > dec!(0) {
                    entries.push(LedgerEntry {
                        id: format!("{}_round_off", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: ACC_ROUND_OFF.to_string(),
                        party_id: None,
                        entry_date: date,
                        debit: round_financial(voucher.round_off),
                        credit: dec!(0),
                        narration: "Round-off".to_string(),
                    });
                } else {
                    entries.push(LedgerEntry {
                        id: format!("{}_round_off", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: ACC_ROUND_OFF.to_string(),
                        party_id: None,
                        entry_date: date,
                        debit: dec!(0),
                        credit: round_financial(voucher.round_off.abs()),
                        narration: "Round-off".to_string(),
                    });
                }
            }

            // Credit: Cash / Bank / Creditors (Supplier)
            let credit_acc = match voucher.payment_mode {
                PaymentMode::Cash => ACC_CASH,
                PaymentMode::UPI | PaymentMode::Card | PaymentMode::NetBanking | PaymentMode::Cheque => ACC_BANK,
                _ => ACC_CREDITORS,
            };

            entries.push(LedgerEntry {
                id: format!("{}_cr_vendor", voucher.id),
                voucher_id: v_id.clone(),
                account_code: credit_acc.to_string(),
                party_id: party_id.clone(),
                entry_date: date,
                debit: dec!(0),
                credit: voucher.grand_total,
                narration: format!("Payable/Payment for purchase {}", voucher.voucher_number),
            });
        }
        VoucherType::CreditNote => {
            // Sales return: Reverse Sales and Output Tax, Credit Customer/Cash
            let taxable = voucher.subtotal - voucher.discount_amount;
            entries.push(LedgerEntry {
                id: format!("{}_dr_ret_sales", voucher.id),
                voucher_id: v_id.clone(),
                account_code: ACC_SALES.to_string(),
                party_id: party_id.clone(),
                entry_date: date,
                debit: round_financial(taxable),
                credit: dec!(0),
                narration: format!("Sales Return {}", voucher.voucher_number),
            });

            if voucher.cgst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_dr_ret_cgst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_OUTPUT_CGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: round_financial(voucher.cgst_amount),
                    credit: dec!(0),
                    narration: "Reverse CGST".to_string(),
                });
            }
            if voucher.sgst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_dr_ret_sgst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_OUTPUT_SGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: round_financial(voucher.sgst_amount),
                    credit: dec!(0),
                    narration: "Reverse SGST".to_string(),
                });
            }
            if voucher.igst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_dr_ret_igst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_OUTPUT_IGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: round_financial(voucher.igst_amount),
                    credit: dec!(0),
                    narration: "Reverse IGST".to_string(),
                });
            }

            if voucher.round_off != dec!(0) {
                if voucher.round_off > dec!(0) {
                    entries.push(LedgerEntry {
                        id: format!("{}_round_off", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: ACC_ROUND_OFF.to_string(),
                        party_id: None,
                        entry_date: date,
                        debit: round_financial(voucher.round_off),
                        credit: dec!(0),
                        narration: "Round-off".to_string(),
                    });
                } else {
                    entries.push(LedgerEntry {
                        id: format!("{}_round_off", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: ACC_ROUND_OFF.to_string(),
                        party_id: None,
                        entry_date: date,
                        debit: dec!(0),
                        credit: round_financial(voucher.round_off.abs()),
                        narration: "Round-off".to_string(),
                    });
                }
            }

            // Credit Debtors or Cash
            let credit_acc = match voucher.payment_mode {
                PaymentMode::Cash => ACC_CASH,
                PaymentMode::UPI | PaymentMode::Card | PaymentMode::NetBanking | PaymentMode::Cheque => ACC_BANK,
                _ => ACC_DEBTORS,
            };

            entries.push(LedgerEntry {
                id: format!("{}_cr_cust", voucher.id),
                voucher_id: v_id.clone(),
                account_code: credit_acc.to_string(),
                party_id: party_id.clone(),
                entry_date: date,
                debit: dec!(0),
                credit: voucher.grand_total,
                narration: format!("Customer credit for {}", voucher.voucher_number),
            });
        }
        VoucherType::DebitNote => {
            // Purchase return: Debit Creditor/Cash, Credit Purchases and Input Tax
            let debit_acc = match voucher.payment_mode {
                PaymentMode::Cash => ACC_CASH,
                PaymentMode::UPI | PaymentMode::Card | PaymentMode::NetBanking | PaymentMode::Cheque => ACC_BANK,
                _ => ACC_CREDITORS,
            };

            entries.push(LedgerEntry {
                id: format!("{}_dr_creditor", voucher.id),
                voucher_id: v_id.clone(),
                account_code: debit_acc.to_string(),
                party_id: party_id.clone(),
                entry_date: date,
                debit: voucher.grand_total,
                credit: dec!(0),
                narration: format!("Debit Note on supplier for {}", voucher.voucher_number),
            });

            let taxable = voucher.subtotal - voucher.discount_amount;
            entries.push(LedgerEntry {
                id: format!("{}_cr_ret_pur", voucher.id),
                voucher_id: v_id.clone(),
                account_code: ACC_PURCHASES.to_string(),
                party_id: party_id.clone(),
                entry_date: date,
                debit: dec!(0),
                credit: round_financial(taxable),
                narration: "Purchase return".to_string(),
            });

            if voucher.cgst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_cr_rev_in_cgst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_INPUT_CGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: dec!(0),
                    credit: round_financial(voucher.cgst_amount),
                    narration: "Reverse Input CGST".to_string(),
                });
            }
            if voucher.sgst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_cr_rev_in_sgst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_INPUT_SGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: dec!(0),
                    credit: round_financial(voucher.sgst_amount),
                    narration: "Reverse Input SGST".to_string(),
                });
            }
            if voucher.igst_amount > dec!(0) {
                entries.push(LedgerEntry {
                    id: format!("{}_cr_rev_in_igst", voucher.id),
                    voucher_id: v_id.clone(),
                    account_code: ACC_INPUT_IGST.to_string(),
                    party_id: None,
                    entry_date: date,
                    debit: dec!(0),
                    credit: round_financial(voucher.igst_amount),
                    narration: "Reverse Input IGST".to_string(),
                });
            }

            if voucher.round_off != dec!(0) {
                if voucher.round_off > dec!(0) {
                    entries.push(LedgerEntry {
                        id: format!("{}_round_off", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: ACC_ROUND_OFF.to_string(),
                        party_id: None,
                        entry_date: date,
                        debit: dec!(0),
                        credit: round_financial(voucher.round_off),
                        narration: "Round-off".to_string(),
                    });
                } else {
                    entries.push(LedgerEntry {
                        id: format!("{}_round_off", voucher.id),
                        voucher_id: v_id.clone(),
                        account_code: ACC_ROUND_OFF.to_string(),
                        party_id: None,
                        entry_date: date,
                        debit: round_financial(voucher.round_off.abs()),
                        credit: dec!(0),
                        narration: "Round-off".to_string(),
                    });
                }
            }
        }
        // Non-financial or quotation vouchers do not post to ledger until converted
        VoucherType::Estimate
        | VoucherType::Proforma
        | VoucherType::DeliveryChallan
        | VoucherType::SaleOrder
        | VoucherType::PurchaseOrder => {
            return Ok(Vec::new());
        }
    }

    verify_ledger_balance(&entries)?;
    Ok(entries)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::VoucherStatus;
    use chrono::Utc;

    #[test]
    fn test_balanced_sales_voucher() {
        let voucher = Voucher {
            id: "V1".into(),
            voucher_type: VoucherType::SalesTaxInvoice,
            voucher_number: "INV-001".into(),
            reference_number: None,
            party_id: Some("P1".into()),
            voucher_date: Utc::now().date_naive(),
            due_date: None,
            subtotal: dec!(1000.00),
            discount_amount: dec!(100.00),
            cgst_amount: dec!(81.00),
            sgst_amount: dec!(81.00),
            igst_amount: dec!(0.00),
            cess_amount: dec!(0.00),
            round_off: dec!(0.00),
            grand_total: dec!(1062.00),
            paid_amount: dec!(1062.00),
            payment_mode: PaymentMode::Cash,
            status: VoucherStatus::Finalized,
            notes: "".into(),
            items: Vec::new(),
            split_payment: None,
            created_at: Utc::now().naive_utc(),
        };

        let entries = generate_ledger_entries(&voucher).unwrap();
        assert!(verify_ledger_balance(&entries).is_ok());
    }
}
