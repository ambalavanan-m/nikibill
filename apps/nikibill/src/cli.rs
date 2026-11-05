use std::path::PathBuf;
use std::str::FromStr;
use chrono::{Datelike, Utc};
use clap::{Parser, Subcommand};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;

use nikibill_core::*;
use nikibill_db::Database;
use nikibill_hardware::{ScaleConfig, ScaleReader};
use nikibill_ocr::InvoiceTextParser;
use nikibill_reports::{compile_gstr1, compile_gstr3b, TallyXmlExporter};

#[derive(Parser, Debug)]
#[command(name = "craftpos")]
#[command(about = "CraftPOS Enterprise Billing, POS, Inventory & Accounting ERP", long_about = None)]
pub struct CliArgs {
    #[command(subcommand)]
    pub command: Option<CliCommand>,

    #[arg(long, global = true, help = "Custom SQLite database file path")]
    pub db: Option<PathBuf>,
}

#[derive(Subcommand, Debug)]
pub enum CliCommand {
    #[command(about = "Initialize and migrate SQLite database")]
    InitDb,

    #[command(about = "Seed realistic retail/wholesale demo master data")]
    SeedDemo,

    #[command(about = "List item master catalog")]
    ItemList {
        #[arg(short, long, default_value = "", help = "Search query filter")]
        search: String,
    },

    #[command(about = "Add new item master record")]
    ItemAdd {
        #[arg(long)]
        name: String,
        #[arg(long)]
        retail_price: String,
        #[arg(long, default_value = "0.00")]
        purchase_price: String,
        #[arg(long, default_value = "0.00")]
        mrp: String,
        #[arg(long, default_value = "18.00")]
        tax_rate: String,
        #[arg(long, default_value = "9983")]
        hsn: String,
        #[arg(long, default_value = "")]
        barcode: String,
    },

    #[command(about = "List customer and vendor parties")]
    PartyList,

    #[command(about = "List finalized vouchers and invoices")]
    InvoiceList {
        #[arg(short, long, default_value_t = 20)]
        limit: usize,
    },

    #[command(about = "Compile and export official GSTR-1 JSON report")]
    ReportGstr1 {
        #[arg(short, long)]
        year: Option<i32>,
        #[arg(short, long)]
        month: Option<u32>,
        #[arg(short, long)]
        out: Option<PathBuf>,
    },

    #[command(about = "View GSTR-3B tax return summary")]
    ReportGstr3b {
        #[arg(short, long)]
        year: Option<i32>,
        #[arg(short, long)]
        month: Option<u32>,
    },

    #[command(about = "View Profit and Loss (P&L) statement")]
    ReportPl,

    #[command(about = "View Balance Sheet")]
    ReportBalanceSheet,

    #[command(about = "View Day Book")]
    ReportDayBook,

    #[command(about = "Export Tally ERP 9 / TallyPrime XML import file")]
    ReportTally {
        #[arg(short, long, default_value = "tally_import.xml")]
        out: PathBuf,
    },

    #[command(about = "Backup SQLite database")]
    Backup {
        #[arg(short, long, default_value = "craftpos_backup.db")]
        out: PathBuf,
    },

    #[command(about = "Scan paper receipt text with OCR engine")]
    OcrScan {
        #[arg(short, long)]
        text: String,
        #[arg(long)]
        save_draft: bool,
    },

    #[command(about = "Test weighing scale RS-232 COM port reading")]
    ScaleTest {
        #[arg(short, long, default_value = "COM1")]
        port: String,
    },
}

pub fn handle_cli_command(cmd: CliCommand, db: &Database) -> Result<(), Box<dyn std::error::Error>> {
    let today = Utc::now().date_naive();

    match cmd {
        CliCommand::InitDb => {
            println!("✅ SQLite database schema initialized successfully in WAL mode.");
        }
        CliCommand::SeedDemo => {
            db.seed_demo_data()?;
            println!("✅ Demo data (Company, Customers, Suppliers, FMCG/Grocery Items, Batches) seeded successfully.");
        }
        CliCommand::ItemList { search } => {
            let items = db.list_items(&search)?;
            println!("\n{:<14} {:<16} {:<36} {:<10} {:<10}", "SKU", "Barcode", "Name", "Stock", "Retail ₹");
            println!("{}", "-".repeat(90));
            for i in items {
                println!("{:<14} {:<16} {:<36} {:<10} ₹{:<10.2}", i.sku, i.barcode, i.name, i.current_stock, i.retail_price);
            }
        }
        CliCommand::ItemAdd { name, retail_price, purchase_price, mrp, tax_rate, hsn, barcode } => {
            let item = Item {
                id: format!("ITEM_{}", Utc::now().timestamp_nanos_opt().unwrap_or(0)),
                sku: format!("SKU-{}", Utc::now().timestamp_millis()),
                barcode: if barcode.is_empty() { format!("890{:09}", Utc::now().timestamp_millis() % 1_000_000_000) } else { barcode },
                name: name.clone(),
                hsn_sac: hsn,
                category: "General".into(),
                primary_uom: "PCS".into(),
                purchase_price: Decimal::from_str(&purchase_price).unwrap_or(dec!(0)),
                retail_price: Decimal::from_str(&retail_price).unwrap_or(dec!(0)),
                wholesale_price: Decimal::from_str(&retail_price).unwrap_or(dec!(0)),
                mrp: Decimal::from_str(&mrp).unwrap_or(dec!(0)),
                tax_rate_pct: Decimal::from_str(&tax_rate).unwrap_or(dec!(18)),
                cess_pct: dec!(0),
                min_stock_alert: dec!(5),
                current_stock: dec!(0),
                track_batches: false,
                track_serials: false,
                is_active: true,
                created_at: Utc::now().naive_utc(),
            };
            db.insert_item(&item)?;
            println!("✅ Item created: {} (SKU: {}, Barcode: {})", item.name, item.sku, item.barcode);
        }
        CliCommand::PartyList => {
            let parties = db.list_parties(None, "")?;
            println!("\n{:<26} {:<10} {:<16} {:<18} {:<12}", "Name", "Type", "Phone", "GSTIN", "Balance ₹");
            println!("{}", "-".repeat(85));
            for p in parties {
                println!("{:<26} {:<10} {:<16} {:<18} ₹{:<12.2}", p.name, p.party_type, p.phone, p.gstin, p.current_balance);
            }
        }
        CliCommand::InvoiceList { limit } => {
            let vouchers = db.list_vouchers(None, limit)?;
            println!("\n{:<14} {:<16} {:<12} {:<12} {:<12}", "Voucher #", "Type", "Date", "Mode", "Total ₹");
            println!("{}", "-".repeat(70));
            for v in vouchers {
                println!("{:<14} {:<16} {:<12} {:<12} ₹{:<12.2}", v.voucher_number, v.voucher_type, v.voucher_date.format("%d-%m-%Y"), v.payment_mode, v.grand_total);
            }
        }
        CliCommand::ReportGstr1 { year, month, out } => {
            let y = year.unwrap_or(today.year());
            let m = month.unwrap_or(today.month());
            let gstr1 = compile_gstr1(db, y, m)?;
            let json = serde_json::to_string_pretty(&gstr1)?;
            if let Some(dest) = out {
                std::fs::write(&dest, &json)?;
                println!("✅ Exported GSTR-1 JSON to: {}", dest.display());
            } else {
                println!("{}", json);
            }
        }
        CliCommand::ReportGstr3b { year, month } => {
            let y = year.unwrap_or(today.year());
            let m = month.unwrap_or(today.month());
            let g3b = compile_gstr3b(db, y, m)?;
            println!("\n=== GSTR-3B Tax Return Summary (Period: {}) ===", g3b.ret_period);
            println!("GSTIN: {}", g3b.gstin);
            println!("Outward Taxable Value: ₹{:.2}", g3b.outward_supplies.taxable_value);
            println!("  Output CGST: ₹{:.2} | Output SGST: ₹{:.2} | Output IGST: ₹{:.2}", g3b.outward_supplies.cgst, g3b.outward_supplies.sgst, g3b.outward_supplies.igst);
            println!("Eligible Input Tax Credit (ITC):");
            println!("  Input CGST:  ₹{:.2} | Input SGST:  ₹{:.2} | Input IGST:  ₹{:.2}", g3b.eligible_itc.cgst, g3b.eligible_itc.sgst, g3b.eligible_itc.igst);
            println!("Net GST Payable to Government: ₹{:.2}", g3b.net_tax_payable.total);
        }
        CliCommand::ReportPl => {
            let start = today.with_day(1).unwrap_or(today);
            let pl = db.get_profit_and_loss(start, today)?;
            println!("\n=== Profit and Loss Statement ({} to {}) ===", start, today);
            println!("Sales Revenue:         ₹{:.2}", pl.revenue_from_sales);
            println!("Other Income:          ₹{:.2}", pl.other_operating_income);
            println!("Total Income:          ₹{:.2}", pl.total_income);
            println!("Cost of Goods Sold:    ₹{:.2}", pl.cost_of_goods_sold);
            println!("Operating Expenses:    ₹{:.2}", pl.operating_expenses);
            println!("Total Expenses:        ₹{:.2}", pl.total_expenses);
            println!("----------------------------------------");
            println!("NET PROFIT:            ₹{:.2}", pl.net_profit);
        }
        CliCommand::ReportBalanceSheet => {
            let bs = db.get_balance_sheet(today)?;
            println!("\n=== Balance Sheet as of {} ===", today);
            println!("Total Assets:      ₹{:.2}", bs.total_assets);
            println!("Total Liabilities: ₹{:.2}", bs.total_liabilities);
            println!("Total Equity:      ₹{:.2}", bs.total_equity);
            println!("Balanced Status:   {}", if bs.is_balanced { "✅ BALANCED" } else { "⚠️ DISCREPANCY" });
        }
        CliCommand::ReportDayBook => {
            let book = db.get_day_book(today)?;
            println!("\n=== Day Book for {} ===", today);
            println!("Total Sales:     ₹{:.2}", book.total_sales);
            println!("Total Purchases: ₹{:.2}", book.total_purchases);
            println!("Cash Collected:  ₹{:.2}", book.total_cash_in);
            println!("Cash Payouts:    ₹{:.2}", book.total_cash_out);
            println!("Transactions:    {}", book.vouchers.len());
        }
        CliCommand::ReportTally { out } => {
            let vouchers = db.list_vouchers(None, 500)?;
            let xml = TallyXmlExporter::export_sales_vouchers_xml(db, &vouchers)?;
            std::fs::write(&out, xml)?;
            println!("✅ Exported Tally ERP 9 / TallyPrime XML to: {}", out.display());
        }
        CliCommand::Backup { out } => {
            db.backup(&out)?;
            println!("✅ Successfully created SQLite database backup at: {}", out.display());
        }
        CliCommand::OcrScan { text, save_draft } => {
            let extracted = InvoiceTextParser::parse(&text);
            println!("\n=== Offline OCR Invoice Extraction Result ===");
            println!("Vendor:      {}", extracted.vendor_name);
            println!("GSTIN:       {}", extracted.vendor_gstin.as_deref().unwrap_or("NA"));
            println!("Invoice No:  {}", extracted.invoice_number);
            println!("Date:        {}", extracted.invoice_date.format("%d-%m-%Y"));
            println!("Line Items ({}):", extracted.items.len());
            for item in &extracted.items {
                println!("  - {:<28} Qty: {:<4} Rate: ₹{:<8.2} Total: ₹{:<8.2}", item.description, item.quantity, item.unit_price, item.total_amount);
            }
            println!("Subtotal:    ₹{:.2}", extracted.subtotal);
            println!("CGST / SGST: ₹{:.2} / ₹{:.2}", extracted.cgst, extracted.sgst);
            println!("Grand Total: ₹{:.2}", extracted.grand_total);

            if save_draft {
                let draft = InvoiceTextParser::to_draft_purchase_bill(&extracted);
                db.create_voucher_atomic(&draft)?;
                println!("✅ Saved draft purchase bill into database: {}", draft.voucher_number);
            }
        }
        CliCommand::ScaleTest { port } => {
            let reader = ScaleReader::new(ScaleConfig {
                port_name: port.clone(),
                baud_rate: 9600,
                timeout_ms: 500,
            });
            match reader.read_weight() {
                Ok(w) => println!("✅ Read from {} scale: {} kg", port, w),
                Err(e) => {
                    let mock = ScaleReader::read_mock_weight(dec!(1.500));
                    println!("⚠️ Scale port error: {}. Simulated fallback weight: {} kg", e, mock);
                }
            }
        }
    }

    Ok(())
}
