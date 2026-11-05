use std::collections::HashMap;
use chrono::Datelike;
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use serde::{Deserialize, Serialize};

use nikibill_core::*;
use nikibill_db::Database;
use crate::error::ReportError;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Gstr1Payload {
    pub gstin: String,
    pub fp: String, // MMYYYY e.g. "112026"
    pub gt: Decimal,
    pub cur_gt: Decimal,
    pub b2b: Vec<B2bInvoiceGroup>,
    pub b2cl: Vec<B2clInvoiceDetails>,
    pub b2cs: Vec<B2csSummary>,
    pub cdnr: Vec<CdnrGroup>,
    pub hsn: HsnSummarySection,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct B2bInvoiceGroup {
    pub ctin: String, // Customer GSTIN
    pub inv: Vec<B2bInvoiceDetails>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct B2bInvoiceDetails {
    pub inum: String,
    pub idt: String, // "DD-MM-YYYY"
    pub val: Decimal,
    pub pos: String, // Place of supply 2-digit state code
    pub rchrg: String, // "N" or "Y"
    pub inv_typ: String, // "R" for Regular
    pub itms: Vec<GstRateItem>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct B2clInvoiceDetails {
    pub pos: String,
    pub inum: String,
    pub idt: String,
    pub val: Decimal,
    pub itms: Vec<GstRateItem>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct GstRateItem {
    pub num: u32,
    pub itm_det: RateItemBreakdown,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RateItemBreakdown {
    pub rt: Decimal, // Rate e.g. 18.0
    pub txval: Decimal,
    pub iamt: Decimal,
    pub camt: Decimal,
    pub samt: Decimal,
    pub csamt: Decimal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct B2csSummary {
    pub sply_ty: String, // "INTRA" or "INTER"
    pub pos: String,
    pub rt: Decimal,
    pub txval: Decimal,
    pub camt: Decimal,
    pub samt: Decimal,
    pub iamt: Decimal,
    pub csamt: Decimal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CdnrGroup {
    pub ctin: String,
    pub nt: Vec<CdnrDetails>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CdnrDetails {
    pub nt_num: String,
    pub nt_dt: String,
    pub typ: String, // "C" for Credit, "D" for Debit
    pub inum: String,
    pub idt: String,
    pub val: Decimal,
    pub pos: String,
    pub itms: Vec<GstRateItem>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct HsnSummarySection {
    pub data: Vec<HsnSummaryRecord>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct HsnSummaryRecord {
    pub num: u32,
    pub hsn_sc: String,
    pub desc: String,
    pub uqc: String,
    pub qty: Decimal,
    pub val: Decimal,
    pub txval: Decimal,
    pub iamt: Decimal,
    pub camt: Decimal,
    pub samt: Decimal,
    pub csamt: Decimal,
}

pub fn compile_gstr1(
    db: &Database,
    year: i32,
    month: u32,
) -> Result<Gstr1Payload, ReportError> {
    let company = db.get_company_profile()?;
    let fp = format!("{:02}{:04}", month, year);

    // Fetch all finalized vouchers for the target month
    let all_vouchers = db.list_vouchers(None, 5000)?;
    let target_vouchers: Vec<Voucher> = all_vouchers
        .into_iter()
        .filter(|v| {
            v.voucher_date.year() == year
                && v.voucher_date.month() == month
                && v.status == VoucherStatus::Finalized
        })
        .collect();

    let mut b2b_map: HashMap<String, Vec<B2bInvoiceDetails>> = HashMap::new();
    let mut b2cl_list: Vec<B2clInvoiceDetails> = Vec::new();
    // B2CS grouped by (pos, rate, is_inter)
    let mut b2cs_map: HashMap<(String, String, bool), RateItemBreakdown> = HashMap::new();
    let mut cdnr_map: HashMap<String, Vec<CdnrDetails>> = HashMap::new();
    // HSN grouped by hsn_code
    let mut hsn_map: HashMap<String, HsnSummaryRecord> = HashMap::new();

    let mut gross_turnover = dec!(0);

    for v in target_vouchers {
        let is_sales = v.voucher_type == VoucherType::SalesTaxInvoice || v.voucher_type == VoucherType::BillOfSupply;
        let is_return = v.voucher_type == VoucherType::CreditNote;

        if !is_sales && !is_return {
            continue;
        }

        gross_turnover += v.grand_total;

        let party = if let Some(p_id) = &v.party_id {
            db.get_party(p_id)?
        } else {
            None
        };

        let party_gstin = party.as_ref().map(|p| p.gstin.trim()).unwrap_or("");
        let has_valid_gstin = !party_gstin.is_empty() && validate_gstin(party_gstin).is_ok();
        let party_state = party.as_ref().map(|p| p.state_code.trim()).unwrap_or(&company.state_code);
        let pos = if party_state.is_empty() { company.state_code.clone() } else { party_state.to_string() };
        let is_inter = pos != company.state_code;

        // Group line items by tax rate for the voucher
        let mut rate_items_map: HashMap<String, RateItemBreakdown> = HashMap::new();
        for item in &v.items {
            let rt_key = item.tax_rate_pct.to_string();
            let entry = rate_items_map.entry(rt_key).or_insert(RateItemBreakdown {
                rt: item.tax_rate_pct,
                txval: dec!(0),
                iamt: dec!(0),
                camt: dec!(0),
                samt: dec!(0),
                csamt: dec!(0),
            });
            entry.txval += item.taxable_value;
            entry.iamt += item.igst_amount;
            entry.camt += item.cgst_amount;
            entry.samt += item.sgst_amount;
            entry.csamt += item.cess_amount;

            // HSN table aggregation
            let hsn_entry = hsn_map.entry(item.hsn_sac.clone()).or_insert(HsnSummaryRecord {
                num: 0,
                hsn_sc: item.hsn_sac.clone(),
                desc: item.item_name.clone(),
                uqc: item.uom.clone(),
                qty: dec!(0),
                val: dec!(0),
                txval: dec!(0),
                iamt: dec!(0),
                camt: dec!(0),
                samt: dec!(0),
                csamt: dec!(0),
            });
            hsn_entry.qty += item.quantity;
            hsn_entry.val += item.total;
            hsn_entry.txval += item.taxable_value;
            hsn_entry.iamt += item.igst_amount;
            hsn_entry.camt += item.cgst_amount;
            hsn_entry.samt += item.sgst_amount;
            hsn_entry.csamt += item.cess_amount;
        }

        let itms: Vec<GstRateItem> = rate_items_map
            .into_values()
            .enumerate()
            .map(|(i, breakdown)| GstRateItem {
                num: (i + 1) as u32,
                itm_det: breakdown,
            })
            .collect();

        let idt = v.voucher_date.format("%d-%m-%Y").to_string();

        if is_sales {
            if has_valid_gstin {
                // B2B
                let b2b_inv = B2bInvoiceDetails {
                    inum: v.voucher_number.clone(),
                    idt,
                    val: v.grand_total,
                    pos: pos.clone(),
                    rchrg: "N".into(),
                    inv_typ: "R".into(),
                    itms,
                };
                b2b_map.entry(party_gstin.to_string()).or_default().push(b2b_inv);
            } else if is_inter && v.grand_total > dec!(250000) {
                // B2CL (Inter-state unregistered > 2.5 Lakhs)
                b2cl_list.push(B2clInvoiceDetails {
                    pos,
                    inum: v.voucher_number.clone(),
                    idt,
                    val: v.grand_total,
                    itms,
                });
            } else {
                // B2CS
                for itm in itms {
                    let key = (pos.clone(), itm.itm_det.rt.to_string(), is_inter);
                    let entry = b2cs_map.entry(key).or_insert(RateItemBreakdown {
                        rt: itm.itm_det.rt,
                        txval: dec!(0),
                        iamt: dec!(0),
                        camt: dec!(0),
                        samt: dec!(0),
                        csamt: dec!(0),
                    });
                    entry.txval += itm.itm_det.txval;
                    entry.iamt += itm.itm_det.iamt;
                    entry.camt += itm.itm_det.camt;
                    entry.samt += itm.itm_det.samt;
                    entry.csamt += itm.itm_det.csamt;
                }
            }
        } else if is_return && has_valid_gstin {
            // CDNR
            let cdnr_det = CdnrDetails {
                nt_num: v.voucher_number.clone(),
                nt_dt: idt.clone(),
                typ: "C".into(),
                inum: v.reference_number.clone().unwrap_or_else(|| "NA".into()),
                idt,
                val: v.grand_total,
                pos,
                itms,
            };
            cdnr_map.entry(party_gstin.to_string()).or_default().push(cdnr_det);
        }
    }

    // Transform B2B Map to List
    let b2b: Vec<B2bInvoiceGroup> = b2b_map
        .into_iter()
        .map(|(ctin, inv)| B2bInvoiceGroup { ctin, inv })
        .collect();

    // Transform B2CS Map to List
    let b2cs: Vec<B2csSummary> = b2cs_map
        .into_iter()
        .map(|((pos, _, is_inter), b)| B2csSummary {
            sply_ty: if is_inter { "INTER".into() } else { "INTRA".into() },
            pos,
            rt: b.rt,
            txval: b.txval,
            camt: b.camt,
            samt: b.samt,
            iamt: b.iamt,
            csamt: b.csamt,
        })
        .collect();

    // Transform CDNR Map to List
    let cdnr: Vec<CdnrGroup> = cdnr_map
        .into_iter()
        .map(|(ctin, nt)| CdnrGroup { ctin, nt })
        .collect();

    // Transform HSN Map to List
    let hsn_data: Vec<HsnSummaryRecord> = hsn_map
        .into_values()
        .enumerate()
        .map(|(i, mut record)| {
            record.num = (i + 1) as u32;
            record
        })
        .collect();

    Ok(Gstr1Payload {
        gstin: company.gstin,
        fp,
        gt: gross_turnover,
        cur_gt: gross_turnover,
        b2b,
        b2cl: b2cl_list,
        b2cs,
        cdnr,
        hsn: HsnSummarySection { data: hsn_data },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_compile_gstr1_empty() {
        let db = Database::open_in_memory().unwrap();
        db.seed_demo_data().unwrap();
        let payload = compile_gstr1(&db, 2026, 11).unwrap();
        assert_eq!(payload.fp, "112026");
        assert!(!payload.gstin.is_empty());
    }
}
