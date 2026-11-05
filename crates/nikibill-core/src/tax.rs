use rust_decimal::Decimal;
use rust_decimal::RoundingStrategy;
use rust_decimal_macros::dec;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum TaxJurisdiction {
    /// Intra-state: Seller and Buyer in same state -> 50% CGST + 50% SGST
    IntraState,
    /// Inter-state: Seller and Buyer in different states -> 100% IGST
    InterState,
    /// Non-taxable, Exempt, or Export with Letter of Undertaking (LUT)
    ZeroRated,
}

impl TaxJurisdiction {
    pub fn determine(seller_state: &str, buyer_state: &str) -> Self {
        let seller = seller_state.trim();
        let buyer = buyer_state.trim();
        if buyer.is_empty() || seller.eq_ignore_ascii_case(buyer) {
            TaxJurisdiction::IntraState
        } else {
            TaxJurisdiction::InterState
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct LineTaxBreakdown {
    pub gross_amount: Decimal,
    pub discount_amount: Decimal,
    pub taxable_value: Decimal,
    pub cgst_rate: Decimal,
    pub cgst_amount: Decimal,
    pub sgst_rate: Decimal,
    pub sgst_amount: Decimal,
    pub igst_rate: Decimal,
    pub igst_amount: Decimal,
    pub cess_rate: Decimal,
    pub cess_amount: Decimal,
    pub total_tax: Decimal,
    pub line_total: Decimal,
}

pub fn round_financial(val: Decimal) -> Decimal {
    val.round_dp_with_strategy(2, RoundingStrategy::MidpointNearestEven)
}

pub fn round_to_integer(val: Decimal) -> Decimal {
    val.round_dp_with_strategy(0, RoundingStrategy::MidpointNearestEven)
}

pub fn calculate_line_tax(
    quantity: Decimal,
    unit_price: Decimal,
    discount_pct: Decimal,
    tax_rate_pct: Decimal,
    cess_pct: Decimal,
    jurisdiction: TaxJurisdiction,
) -> LineTaxBreakdown {
    let gross = quantity * unit_price;
    let discount = round_financial(gross * (discount_pct / dec!(100)));
    let taxable = gross - discount;

    let (cgst_r, cgst_a, sgst_r, sgst_a, igst_r, igst_a) = match jurisdiction {
        TaxJurisdiction::IntraState => {
            let half_rate = tax_rate_pct / dec!(2);
            let tax_each = round_financial(taxable * (half_rate / dec!(100)));
            (half_rate, tax_each, half_rate, tax_each, dec!(0), dec!(0))
        }
        TaxJurisdiction::InterState => {
            let igst_tax = round_financial(taxable * (tax_rate_pct / dec!(100)));
            (dec!(0), dec!(0), dec!(0), dec!(0), tax_rate_pct, igst_tax)
        }
        TaxJurisdiction::ZeroRated => (
            dec!(0),
            dec!(0),
            dec!(0),
            dec!(0),
            dec!(0),
            dec!(0),
        ),
    };

    let cess_a = if cess_pct > dec!(0) {
        round_financial(taxable * (cess_pct / dec!(100)))
    } else {
        dec!(0)
    };

    let total_tax = cgst_a + sgst_a + igst_a + cess_a;
    let line_total = taxable + total_tax;

    LineTaxBreakdown {
        gross_amount: gross,
        discount_amount: discount,
        taxable_value: taxable,
        cgst_rate: cgst_r,
        cgst_amount: cgst_a,
        sgst_rate: sgst_r,
        sgst_amount: sgst_a,
        igst_rate: igst_r,
        igst_amount: igst_a,
        cess_rate: cess_pct,
        cess_amount: cess_a,
        total_tax,
        line_total,
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct VoucherTaxSummary {
    pub subtotal: Decimal,
    pub total_discount: Decimal,
    pub total_taxable: Decimal,
    pub cgst_total: Decimal,
    pub sgst_total: Decimal,
    pub igst_total: Decimal,
    pub cess_total: Decimal,
    pub total_tax: Decimal,
    pub unrounded_grand_total: Decimal,
    pub round_off: Decimal,
    pub grand_total: Decimal,
}

pub fn summarize_voucher_taxes(
    lines: &[LineTaxBreakdown],
    additional_discount: Decimal,
) -> VoucherTaxSummary {
    let mut subtotal = dec!(0);
    let mut total_discount = additional_discount;
    let mut total_taxable = dec!(0);
    let mut cgst_total = dec!(0);
    let mut sgst_total = dec!(0);
    let mut igst_total = dec!(0);
    let mut cess_total = dec!(0);

    for line in lines {
        subtotal += line.gross_amount;
        total_discount += line.discount_amount;
        total_taxable += line.taxable_value;
        cgst_total += line.cgst_amount;
        sgst_total += line.sgst_amount;
        igst_total += line.igst_amount;
        cess_total += line.cess_amount;
    }

    let total_tax = cgst_total + sgst_total + igst_total + cess_total;
    let unrounded = total_taxable + total_tax - additional_discount;
    let rounded = round_to_integer(unrounded);
    let round_off = rounded - unrounded;

    VoucherTaxSummary {
        subtotal: round_financial(subtotal),
        total_discount: round_financial(total_discount),
        total_taxable: round_financial(total_taxable),
        cgst_total: round_financial(cgst_total),
        sgst_total: round_financial(sgst_total),
        igst_total: round_financial(igst_total),
        cess_total: round_financial(cess_total),
        total_tax: round_financial(total_tax),
        unrounded_grand_total: round_financial(unrounded),
        round_off: round_financial(round_off),
        grand_total: rounded,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_intrastate_tax_split() {
        let b = calculate_line_tax(
            dec!(2),
            dec!(500),
            dec!(10), // 10% discount -> 1000 - 100 = 900
            dec!(18), // 18% GST -> 9% CGST (81.00) + 9% SGST (81.00)
            dec!(0),
            TaxJurisdiction::IntraState,
        );

        assert_eq!(b.taxable_value, dec!(900.00));
        assert_eq!(b.cgst_amount, dec!(81.00));
        assert_eq!(b.sgst_amount, dec!(81.00));
        assert_eq!(b.igst_amount, dec!(0.00));
        assert_eq!(b.line_total, dec!(1062.00));
    }

    #[test]
    fn test_interstate_igst() {
        let b = calculate_line_tax(
            dec!(1),
            dec!(1000),
            dec!(0),
            dec!(18),
            dec!(0),
            TaxJurisdiction::InterState,
        );

        assert_eq!(b.cgst_amount, dec!(0.00));
        assert_eq!(b.sgst_amount, dec!(0.00));
        assert_eq!(b.igst_amount, dec!(180.00));
        assert_eq!(b.line_total, dec!(1180.00));
    }
}
