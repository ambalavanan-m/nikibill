use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct UomUnit {
    pub code: String, // PCS, BOX, PACK, KG, GM, MTR, LTR
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct UomConversionRule {
    pub from_uom: String,
    pub to_uom: String,
    pub factor: Decimal, // e.g. 1 BOX = 10 PACK -> factor = 10
}

impl UomConversionRule {
    pub fn new(from_uom: &str, to_uom: &str, factor: Decimal) -> Self {
        Self {
            from_uom: from_uom.trim().to_uppercase(),
            to_uom: to_uom.trim().to_uppercase(),
            factor,
        }
    }

    pub fn convert_quantity(&self, qty: Decimal, target_uom: &str) -> Option<Decimal> {
        let target = target_uom.trim().to_uppercase();
        if target == self.to_uom {
            Some(qty * self.factor)
        } else if target == self.from_uom {
            if self.factor.is_zero() {
                None
            } else {
                Some((qty / self.factor).round_dp(4))
            }
        } else {
            None
        }
    }
}

pub fn standard_uoms() -> Vec<UomUnit> {
    vec![
        UomUnit { code: "PCS".into(), name: "Pieces".into() },
        UomUnit { code: "BOX".into(), name: "Box".into() },
        UomUnit { code: "PACK".into(), name: "Pack".into() },
        UomUnit { code: "KG".into(), name: "Kilogram".into() },
        UomUnit { code: "GM".into(), name: "Gram".into() },
        UomUnit { code: "MTR".into(), name: "Meter".into() },
        UomUnit { code: "LTR".into(), name: "Liter".into() },
        UomUnit { code: "CAN".into(), name: "Can".into() },
        UomUnit { code: "ROLL".into(), name: "Roll".into() },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal_macros::dec;

    #[test]
    fn test_uom_conversion() {
        let rule = UomConversionRule::new("BOX", "PCS", dec!(100));
        assert_eq!(rule.convert_quantity(dec!(2), "PCS"), Some(dec!(200)));
        assert_eq!(rule.convert_quantity(dec!(250), "BOX"), Some(dec!(2.5)));
    }
}
