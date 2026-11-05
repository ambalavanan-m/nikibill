use chrono::Datelike;
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use serde::{Deserialize, Serialize};

use nikibill_core::*;
use nikibill_db::Database;
use crate::error::ReportError;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Gstr3bSummary {
    pub gstin: String,
    pub ret_period: String, // MMYYYY
    pub outward_supplies: OutwardSuppliesSection,
    pub eligible_itc: EligibleItcSection,
    pub net_tax_payable: TaxBreakdownSummary,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct OutwardSuppliesSection {
    pub taxable_value: Decimal,
    pub igst: Decimal,
    pub cgst: Decimal,
    pub sgst: Decimal,
    pub cess: Decimal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct EligibleItcSection {
    pub all_other_itc_taxable: Decimal,
    pub igst: Decimal,
    pub cgst: Decimal,
    pub sgst: Decimal,
    pub cess: Decimal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TaxBreakdownSummary {
    pub igst: Decimal,
    pub cgst: Decimal,
    pub sgst: Decimal,
    pub cess: Decimal,
    pub total: Decimal,
}

pub fn compile_gstr3b(
    db: &Database,
    year: i32,
    month: u32,
) -> Result<Gstr3bSummary, ReportError> {
    let company = db.get_company_profile()?;
    let ret_period = format!("{:02}{:04}", month, year);

    let all_vouchers = db.list_vouchers(None, 5000)?;
    let target_vouchers: Vec<Voucher> = all_vouchers
        .into_iter()
        .filter(|v| {
            v.voucher_date.year() == year
                && v.voucher_date.month() == month
                && v.status == VoucherStatus::Finalized
        })
        .collect();

    let mut out_taxable = dec!(0);
    let mut out_igst = dec!(0);
    let mut out_cgst = dec!(0);
    let mut out_sgst = dec!(0);
    let mut out_cess = dec!(0);

    let mut itc_taxable = dec!(0);
    let mut itc_igst = dec!(0);
    let mut itc_cgst = dec!(0);
    let mut itc_sgst = dec!(0);
    let mut itc_cess = dec!(0);

    for v in target_vouchers {
        if v.voucher_type == VoucherType::SalesTaxInvoice || v.voucher_type == VoucherType::BillOfSupply {
            out_taxable += v.subtotal - v.discount_amount;
            out_igst += v.igst_amount;
            out_cgst += v.cgst_amount;
            out_sgst += v.sgst_amount;
            out_cess += v.cess_amount;
        } else if v.voucher_type == VoucherType::PurchaseBill {
            itc_taxable += v.subtotal - v.discount_amount;
            itc_igst += v.igst_amount;
            itc_cgst += v.cgst_amount;
            itc_sgst += v.sgst_amount;
            itc_cess += v.cess_amount;
        } else if v.voucher_type == VoucherType::CreditNote {
            // Reduces outward supplies
            out_taxable -= v.subtotal - v.discount_amount;
            out_igst -= v.igst_amount;
            out_cgst -= v.cgst_amount;
            out_sgst -= v.sgst_amount;
            out_cess -= v.cess_amount;
        } else if v.voucher_type == VoucherType::DebitNote {
            // Reduces purchase ITC
            itc_taxable -= v.subtotal - v.discount_amount;
            itc_igst -= v.igst_amount;
            itc_cgst -= v.cgst_amount;
            itc_sgst -= v.sgst_amount;
            itc_cess -= v.cess_amount;
        }
    }

    // Net tax payable = Outward Tax - Eligible ITC (saturating at 0 for cash payment, excess ITC carried forward)
    let net_igst = (out_igst - itc_igst).max(dec!(0));
    let net_cgst = (out_cgst - itc_cgst).max(dec!(0));
    let net_sgst = (out_sgst - itc_sgst).max(dec!(0));
    let net_cess = (out_cess - itc_cess).max(dec!(0));
    let total_net = net_igst + net_cgst + net_sgst + net_cess;

    Ok(Gstr3bSummary {
        gstin: company.gstin,
        ret_period,
        outward_supplies: OutwardSuppliesSection {
            taxable_value: out_taxable,
            igst: out_igst,
            cgst: out_cgst,
            sgst: out_sgst,
            cess: out_cess,
        },
        eligible_itc: EligibleItcSection {
            all_other_itc_taxable: itc_taxable,
            igst: itc_igst,
            cgst: itc_cgst,
            sgst: itc_sgst,
            cess: itc_cess,
        },
        net_tax_payable: TaxBreakdownSummary {
            igst: net_igst,
            cgst: net_cgst,
            sgst: net_sgst,
            cess: net_cess,
            total: total_net,
        },
    })
}
