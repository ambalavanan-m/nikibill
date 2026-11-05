use chrono::NaiveDate;
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use serde::{Deserialize, Serialize};

use nikibill_db::Database;
use crate::error::ReportError;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CashFlowStatement {
    pub period_from: NaiveDate,
    pub period_to: NaiveDate,
    pub operating_cash_flow: Decimal,
    pub investing_cash_flow: Decimal,
    pub financing_cash_flow: Decimal,
    pub net_change_in_cash: Decimal,
    pub opening_cash_and_bank: Decimal,
    pub closing_cash_and_bank: Decimal,
}

pub fn generate_cash_flow_statement(
    db: &Database,
    from: NaiveDate,
    to: NaiveDate,
) -> Result<CashFlowStatement, ReportError> {
    let pl = db.get_profit_and_loss(from, to)?;

    // Simplified direct cash flow representation:
    // Operating Cash Flow = Net Profit + Non-cash adjustments
    let operating_cf = pl.net_profit;
    let investing_cf = dec!(0);
    let financing_cf = dec!(0);
    let net_change = operating_cf + investing_cf + financing_cf;

    let tb = db.get_trial_balance(to)?;
    let mut closing_cash_bank = dec!(0);
    for acc in tb {
        if acc.account_code == "1001" || acc.account_code == "1002" {
            closing_cash_bank += acc.debit - acc.credit;
        }
    }
    let opening_cash_bank = closing_cash_bank - net_change;

    Ok(CashFlowStatement {
        period_from: from,
        period_to: to,
        operating_cash_flow: operating_cf,
        investing_cash_flow: investing_cf,
        financing_cash_flow: financing_cf,
        net_change_in_cash: net_change,
        opening_cash_and_bank: opening_cash_bank,
        closing_cash_and_bank: closing_cash_bank,
    })
}

pub fn export_stock_valuation_csv(db: &Database) -> Result<String, ReportError> {
    let rows = db.get_stock_valuation()?;
    let mut csv = String::from("SKU,Item Name,Current Stock,Purchase Rate,Retail Rate,Cost Valuation,Retail Valuation\n");
    for r in rows {
        csv.push_str(&format!(
            r#""{}","{}",{:.3},{:.2},{:.2},{:.2},{:.2}
"#,
            r.sku, r.name, r.current_stock, r.purchase_rate, r.retail_rate, r.valuation_cost, r.valuation_retail
        ));
    }
    Ok(csv)
}

pub fn export_receivables_aging_csv(db: &Database) -> Result<String, ReportError> {
    let parties = db.list_parties(Some(nikibill_core::PartyType::Customer), "")?;
    let mut csv = String::from("Party Name,Phone,GSTIN,0-30 Days,31-60 Days,61-90 Days,90+ Days,Total Due\n");
    for p in parties {
        let aging = db.get_party_aging(&p.id)?;
        if aging.total_outstanding > dec!(0) {
            csv.push_str(&format!(
                r#""{}","{}","{}",{:.2},{:.2},{:.2},{:.2},{:.2}
"#,
                p.name, p.phone, p.gstin, aging.current_0_30, aging.days_31_60, aging.days_61_90, aging.days_90_plus, aging.total_outstanding
            ));
        }
    }
    Ok(csv)
}
