use chrono::Datelike;
use rust_decimal::Decimal;
use nikibill_core::*;
use nikibill_db::Database;
use crate::error::ReportError;

pub struct TallyXmlExporter;

impl TallyXmlExporter {
    pub fn export_sales_vouchers_xml(
        db: &Database,
        vouchers: &[Voucher],
    ) -> Result<String, ReportError> {
        let mut xml = String::from(
            r#"<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>CraftPOS Store</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
"#,
        );

        for v in vouchers {
            if !v.voucher_type.is_sales_type() || v.status != VoucherStatus::Finalized {
                continue;
            }

            let tally_date = format!(
                "{:04}{:02}{:02}",
                v.voucher_date.year(),
                v.voucher_date.month(),
                v.voucher_date.day()
            );

            let party_name = if let Some(p_id) = &v.party_id {
                if let Ok(Some(party)) = db.get_party(p_id) {
                    party.name
                } else {
                    "Cash Customer".to_string()
                }
            } else {
                "Cash Customer".to_string()
            };

            let vch_type = if v.voucher_type == VoucherType::CreditNote {
                "Credit Note"
            } else {
                "Sales"
            };

            xml.push_str(&format!(
                r#"        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="{}" ACTION="Create">
            <DATE>{}</DATE>
            <VOUCHERTYPENAME>{}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>{}</VOUCHERNUMBER>
            <PARTYLEDGERNAME>{}</PARTYLEDGERNAME>
            <PERSISTEDVIEW>Invoice View</PERSISTEDVIEW>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>{}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-{:.2}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Sales Account</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>{:.2}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
"#,
                vch_type,
                tally_date,
                vch_type,
                v.voucher_number,
                party_name,
                party_name,
                v.grand_total,
                v.subtotal - v.discount_amount
            ));

            if v.cgst_amount > Decimal::ZERO {
                xml.push_str(&format!(
                    r#"            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Output CGST</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>{:.2}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
"#,
                    v.cgst_amount
                ));
            }

            if v.sgst_amount > Decimal::ZERO {
                xml.push_str(&format!(
                    r#"            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Output SGST</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>{:.2}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
"#,
                    v.sgst_amount
                ));
            }

            if v.igst_amount > Decimal::ZERO {
                xml.push_str(&format!(
                    r#"            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Output IGST</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>{:.2}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
"#,
                    v.igst_amount
                ));
            }

            if v.round_off != Decimal::ZERO {
                let sign = if v.round_off > Decimal::ZERO { "No" } else { "Yes" };
                xml.push_str(&format!(
                    r#"            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Round Off</LEDGERNAME>
              <ISDEEMEDPOSITIVE>{}</ISDEEMEDPOSITIVE>
              <AMOUNT>{:.2}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
"#,
                    sign,
                    v.round_off.abs()
                ));
            }

            xml.push_str("          </VOUCHER>\n        </TALLYMESSAGE>\n");
        }

        xml.push_str(
            r#"      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>"#,
        );

        Ok(xml)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tally_xml_export() {
        let db = Database::open_in_memory().unwrap();
        db.seed_demo_data().unwrap();
        let vouchers = db.list_vouchers(None, 10).unwrap();
        let xml = TallyXmlExporter::export_sales_vouchers_xml(&db, &vouchers).unwrap();
        assert!(xml.contains("<ENVELOPE>"));
        assert!(xml.contains("<TALLYMESSAGE"));
        assert!(xml.contains("<VOUCHERNUMBER>INV-00001</VOUCHERNUMBER>"));
    }
}
