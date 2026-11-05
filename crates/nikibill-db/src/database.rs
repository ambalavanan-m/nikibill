use std::path::Path;
use std::str::FromStr;
use std::sync::Arc;

use chrono::{NaiveDate, NaiveDateTime, Utc};
use parking_lot::Mutex;
use rusqlite::{params, Connection};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use serde::{Deserialize, Serialize};

use nikibill_core::*;
use crate::error::DbError;
use crate::schema::apply_migrations;

#[derive(Clone)]
pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PartyAging {
    pub party_id: String,
    pub current_0_30: Decimal,
    pub days_31_60: Decimal,
    pub days_61_90: Decimal,
    pub days_90_plus: Decimal,
    pub total_outstanding: Decimal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AccountBalance {
    pub account_code: String,
    pub account_name: String,
    pub debit: Decimal,
    pub credit: Decimal,
    pub net_balance: Decimal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DayBookReport {
    pub date: NaiveDate,
    pub total_sales: Decimal,
    pub total_purchases: Decimal,
    pub total_expenses: Decimal,
    pub total_cash_in: Decimal,
    pub total_cash_out: Decimal,
    pub vouchers: Vec<Voucher>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ProfitAndLossReport {
    pub revenue_from_sales: Decimal,
    pub other_operating_income: Decimal,
    pub total_income: Decimal,
    pub cost_of_goods_sold: Decimal,
    pub operating_expenses: Decimal,
    pub total_expenses: Decimal,
    pub net_profit: Decimal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BalanceSheetReport {
    pub total_assets: Decimal,
    pub total_liabilities: Decimal,
    pub total_equity: Decimal,
    pub is_balanced: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct StockValuationRow {
    pub item_id: String,
    pub sku: String,
    pub name: String,
    pub current_stock: Decimal,
    pub purchase_rate: Decimal,
    pub retail_rate: Decimal,
    pub valuation_cost: Decimal,
    pub valuation_retail: Decimal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CashDrawerSession {
    pub id: String,
    pub session_date: NaiveDate,
    pub opening_cash: Decimal,
    pub cash_sales: Decimal,
    pub cash_expenses: Decimal,
    pub cash_deposits: Decimal,
    pub closing_cash: Decimal,
    pub status: String,
    pub opened_at: NaiveDateTime,
    pub closed_at: Option<NaiveDateTime>,
}

fn parse_decimal(s: &str) -> Decimal {
    Decimal::from_str(s.trim()).unwrap_or(dec!(0))
}

fn parse_date(s: &str) -> NaiveDate {
    NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d")
        .unwrap_or_else(|_| Utc::now().date_naive())
}

fn parse_datetime(s: &str) -> NaiveDateTime {
    NaiveDateTime::parse_from_str(s.trim(), "%Y-%m-%d %H:%M:%S")
        .unwrap_or_else(|_| Utc::now().naive_utc())
}

impl Database {
    pub fn open_in_memory() -> Result<Self, DbError> {
        let conn = Connection::open_in_memory()?;
        apply_migrations(&conn)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    pub fn open(path: impl AsRef<Path>) -> Result<Self, DbError> {
        let conn = Connection::open(path)?;
        apply_migrations(&conn)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    pub fn backup(&self, dest_path: impl AsRef<Path>) -> Result<(), DbError> {
        let conn = self.conn.lock();
        let mut dest_conn = Connection::open(dest_path)?;
        let backup = rusqlite::backup::Backup::new(&conn, &mut dest_conn)?;
        backup.run_to_completion(5, std::time::Duration::from_millis(100), None)?;
        Ok(())
    }

    pub fn restore(&self, source_path: impl AsRef<Path>) -> Result<(), DbError> {
        let mut conn = self.conn.lock();
        let source_conn = Connection::open(source_path)?;
        let backup = rusqlite::backup::Backup::new(&source_conn, &mut conn)?;
        backup.run_to_completion(5, std::time::Duration::from_millis(100), None)?;
        Ok(())
    }

    // --- Company Profile ---
    pub fn get_company_profile(&self) -> Result<CompanyProfile, DbError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare("SELECT key, value FROM company_settings")?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?;

        let mut profile = CompanyProfile::default();
        for r in rows {
            let (k, v) = r?;
            match k.as_str() {
                "business_name" => profile.business_name = v,
                "trade_name" => profile.trade_name = v,
                "gstin" => profile.gstin = v,
                "pan" => profile.pan = v,
                "state_code" => profile.state_code = v,
                "address" => profile.address = v,
                "phone" => profile.phone = v,
                "email" => profile.email = v,
                "upi_id" => profile.upi_id = v,
                "bank_name" => profile.bank_name = v,
                "bank_account_no" => profile.bank_account_no = v,
                "bank_ifsc" => profile.bank_ifsc = v,
                "invoice_terms" => profile.invoice_terms = v,
                "thermal_footer" => profile.thermal_footer = v,
                _ => {}
            }
        }
        Ok(profile)
    }

    pub fn save_company_profile(&self, profile: &CompanyProfile) -> Result<(), DbError> {
        let mut conn = self.conn.lock();
        let tx = conn.transaction()?;
        let pairs = [
            ("business_name", &profile.business_name),
            ("trade_name", &profile.trade_name),
            ("gstin", &profile.gstin),
            ("pan", &profile.pan),
            ("state_code", &profile.state_code),
            ("address", &profile.address),
            ("phone", &profile.phone),
            ("email", &profile.email),
            ("upi_id", &profile.upi_id),
            ("bank_name", &profile.bank_name),
            ("bank_account_no", &profile.bank_account_no),
            ("bank_ifsc", &profile.bank_ifsc),
            ("invoice_terms", &profile.invoice_terms),
            ("thermal_footer", &profile.thermal_footer),
        ];
        for (k, v) in pairs {
            tx.execute(
                "INSERT OR REPLACE INTO company_settings (key, value) VALUES (?1, ?2)",
                params![k, v],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    // --- Parties ---
    pub fn insert_party(&self, p: &Party) -> Result<(), DbError> {
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO parties (id, name, party_type, phone, email, gstin, pan, billing_address, shipping_address, state_code, credit_limit, opening_balance, current_balance, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                p.id,
                p.name,
                p.party_type.to_string(),
                p.phone,
                p.email,
                p.gstin,
                p.pan,
                p.billing_address,
                p.shipping_address,
                p.state_code,
                p.credit_limit.to_string(),
                p.opening_balance.to_string(),
                p.current_balance.to_string(),
                p.created_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            ],
        )?;
        Ok(())
    }

    pub fn update_party(&self, p: &Party) -> Result<(), DbError> {
        let conn = self.conn.lock();
        conn.execute(
            "UPDATE parties SET name=?1, party_type=?2, phone=?3, email=?4, gstin=?5, pan=?6, billing_address=?7, shipping_address=?8, state_code=?9, credit_limit=?10, opening_balance=?11, current_balance=?12
             WHERE id=?13",
            params![
                p.name,
                p.party_type.to_string(),
                p.phone,
                p.email,
                p.gstin,
                p.pan,
                p.billing_address,
                p.shipping_address,
                p.state_code,
                p.credit_limit.to_string(),
                p.opening_balance.to_string(),
                p.current_balance.to_string(),
                p.id,
            ],
        )?;
        Ok(())
    }

    pub fn get_party(&self, id: &str) -> Result<Option<Party>, DbError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, name, party_type, phone, email, gstin, pan, billing_address, shipping_address, state_code, credit_limit, opening_balance, current_balance, created_at FROM parties WHERE id=?1",
        )?;
        let mut rows = stmt.query(params![id])?;
        if let Some(row) = rows.next()? {
            let p_type_str: String = row.get(2)?;
            let p_type = PartyType::from_str(&p_type_str).unwrap_or(PartyType::Customer);
            Ok(Some(Party {
                id: row.get(0)?,
                name: row.get(1)?,
                party_type: p_type,
                phone: row.get(3)?,
                email: row.get(4)?,
                gstin: row.get(5)?,
                pan: row.get(6)?,
                billing_address: row.get(7)?,
                shipping_address: row.get(8)?,
                state_code: row.get(9)?,
                credit_limit: parse_decimal(&row.get::<_, String>(10)?),
                opening_balance: parse_decimal(&row.get::<_, String>(11)?),
                current_balance: parse_decimal(&row.get::<_, String>(12)?),
                created_at: parse_datetime(&row.get::<_, String>(13)?),
            }))
        } else {
            Ok(None)
        }
    }

    pub fn list_parties(&self, party_type: Option<PartyType>, query: &str) -> Result<Vec<Party>, DbError> {
        let conn = self.conn.lock();
        let q = format!("%{}%", query.trim());

        let map_row = |row: &rusqlite::Row| -> Result<Party, rusqlite::Error> {
            let pt_s: String = row.get(2)?;
            Ok(Party {
                id: row.get(0)?,
                name: row.get(1)?,
                party_type: PartyType::from_str(&pt_s).unwrap_or(PartyType::Customer),
                phone: row.get(3)?,
                email: row.get(4)?,
                gstin: row.get(5)?,
                pan: row.get(6)?,
                billing_address: row.get(7)?,
                shipping_address: row.get(8)?,
                state_code: row.get(9)?,
                credit_limit: parse_decimal(&row.get::<_, String>(10)?),
                opening_balance: parse_decimal(&row.get::<_, String>(11)?),
                current_balance: parse_decimal(&row.get::<_, String>(12)?),
                created_at: parse_datetime(&row.get::<_, String>(13)?),
            })
        };

        let mut result = Vec::new();
        if let Some(t) = party_type {
            let mut stmt = conn.prepare(
                "SELECT id, name, party_type, phone, email, gstin, pan, billing_address, shipping_address, state_code, credit_limit, opening_balance, current_balance, created_at FROM parties WHERE (party_type=?1 OR party_type='Both') AND (name LIKE ?2 OR phone LIKE ?2 OR gstin LIKE ?2) ORDER BY name ASC",
            )?;
            let rows = stmt.query_map(params![t.to_string(), q], map_row)?;
            for r in rows {
                result.push(r?);
            }
        } else {
            let mut stmt = conn.prepare(
                "SELECT id, name, party_type, phone, email, gstin, pan, billing_address, shipping_address, state_code, credit_limit, opening_balance, current_balance, created_at FROM parties WHERE name LIKE ?1 OR phone LIKE ?1 OR gstin LIKE ?1 ORDER BY name ASC",
            )?;
            let rows = stmt.query_map(params![q], map_row)?;
            for r in rows {
                result.push(r?);
            }
        }

        Ok(result)
    }

    pub fn get_party_aging(&self, party_id: &str) -> Result<PartyAging, DbError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT voucher_date, grand_total, paid_amount FROM vouchers WHERE party_id=?1 AND status='Finalized'",
        )?;
        let rows = stmt.query_map(params![party_id], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })?;

        let today = Utc::now().date_naive();
        let mut c0_30 = dec!(0);
        let mut c31_60 = dec!(0);
        let mut c61_90 = dec!(0);
        let mut c90_plus = dec!(0);
        let mut total = dec!(0);

        for r in rows {
            let (d_str, tot_str, paid_str) = r?;
            let v_date = parse_date(&d_str);
            let tot = parse_decimal(&tot_str);
            let paid = parse_decimal(&paid_str);
            let due = tot - paid;
            if due <= dec!(0) {
                continue;
            }

            let days = (today - v_date).num_days();
            if days <= 30 {
                c0_30 += due;
            } else if days <= 60 {
                c31_60 += due;
            } else if days <= 90 {
                c61_90 += due;
            } else {
                c90_plus += due;
            }
            total += due;
        }

        Ok(PartyAging {
            party_id: party_id.to_string(),
            current_0_30: c0_30,
            days_31_60: c31_60,
            days_61_90: c61_90,
            days_90_plus: c90_plus,
            total_outstanding: total,
        })
    }

    // --- Items ---
    pub fn insert_item(&self, item: &Item) -> Result<(), DbError> {
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO items (id, sku, barcode, name, hsn_sac, category, primary_uom, purchase_price, retail_price, wholesale_price, mrp, tax_rate_pct, cess_pct, min_stock_alert, current_stock, track_batches, track_serials, is_active, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
            params![
                item.id,
                item.sku,
                item.barcode,
                item.name,
                item.hsn_sac,
                item.category,
                item.primary_uom,
                item.purchase_price.to_string(),
                item.retail_price.to_string(),
                item.wholesale_price.to_string(),
                item.mrp.to_string(),
                item.tax_rate_pct.to_string(),
                item.cess_pct.to_string(),
                item.min_stock_alert.to_string(),
                item.current_stock.to_string(),
                if item.track_batches { 1 } else { 0 },
                if item.track_serials { 1 } else { 0 },
                if item.is_active { 1 } else { 0 },
                item.created_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            ],
        )?;
        Ok(())
    }

    pub fn update_item(&self, item: &Item) -> Result<(), DbError> {
        let conn = self.conn.lock();
        conn.execute(
            "UPDATE items SET sku=?1, barcode=?2, name=?3, hsn_sac=?4, category=?5, primary_uom=?6, purchase_price=?7, retail_price=?8, wholesale_price=?9, mrp=?10, tax_rate_pct=?11, cess_pct=?12, min_stock_alert=?13, current_stock=?14, track_batches=?15, track_serials=?16, is_active=?17
             WHERE id=?18",
            params![
                item.sku,
                item.barcode,
                item.name,
                item.hsn_sac,
                item.category,
                item.primary_uom,
                item.purchase_price.to_string(),
                item.retail_price.to_string(),
                item.wholesale_price.to_string(),
                item.mrp.to_string(),
                item.tax_rate_pct.to_string(),
                item.cess_pct.to_string(),
                item.min_stock_alert.to_string(),
                item.current_stock.to_string(),
                if item.track_batches { 1 } else { 0 },
                if item.track_serials { 1 } else { 0 },
                if item.is_active { 1 } else { 0 },
                item.id,
            ],
        )?;
        Ok(())
    }

    pub fn get_item(&self, id: &str) -> Result<Option<Item>, DbError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, sku, barcode, name, hsn_sac, category, primary_uom, purchase_price, retail_price, wholesale_price, mrp, tax_rate_pct, cess_pct, min_stock_alert, current_stock, track_batches, track_serials, is_active, created_at FROM items WHERE id=?1",
        )?;
        let mut rows = stmt.query(params![id])?;
        if let Some(row) = rows.next()? {
            Ok(Some(Item {
                id: row.get(0)?,
                sku: row.get(1)?,
                barcode: row.get(2)?,
                name: row.get(3)?,
                hsn_sac: row.get(4)?,
                category: row.get(5)?,
                primary_uom: row.get(6)?,
                purchase_price: parse_decimal(&row.get::<_, String>(7)?),
                retail_price: parse_decimal(&row.get::<_, String>(8)?),
                wholesale_price: parse_decimal(&row.get::<_, String>(9)?),
                mrp: parse_decimal(&row.get::<_, String>(10)?),
                tax_rate_pct: parse_decimal(&row.get::<_, String>(11)?),
                cess_pct: parse_decimal(&row.get::<_, String>(12)?),
                min_stock_alert: parse_decimal(&row.get::<_, String>(13)?),
                current_stock: parse_decimal(&row.get::<_, String>(14)?),
                track_batches: row.get::<_, i32>(15)? == 1,
                track_serials: row.get::<_, i32>(16)? == 1,
                is_active: row.get::<_, i32>(17)? == 1,
                created_at: parse_datetime(&row.get::<_, String>(18)?),
            }))
        } else {
            Ok(None)
        }
    }

    pub fn find_item_by_barcode_or_sku(&self, code: &str) -> Result<Option<Item>, DbError> {
        let conn = self.conn.lock();
        let trimmed = code.trim();
        let mut stmt = conn.prepare(
            "SELECT id, sku, barcode, name, hsn_sac, category, primary_uom, purchase_price, retail_price, wholesale_price, mrp, tax_rate_pct, cess_pct, min_stock_alert, current_stock, track_batches, track_serials, is_active, created_at FROM items WHERE barcode=?1 OR sku=?1",
        )?;
        let mut rows = stmt.query(params![trimmed])?;
        if let Some(row) = rows.next()? {
            Ok(Some(Item {
                id: row.get(0)?,
                sku: row.get(1)?,
                barcode: row.get(2)?,
                name: row.get(3)?,
                hsn_sac: row.get(4)?,
                category: row.get(5)?,
                primary_uom: row.get(6)?,
                purchase_price: parse_decimal(&row.get::<_, String>(7)?),
                retail_price: parse_decimal(&row.get::<_, String>(8)?),
                wholesale_price: parse_decimal(&row.get::<_, String>(9)?),
                mrp: parse_decimal(&row.get::<_, String>(10)?),
                tax_rate_pct: parse_decimal(&row.get::<_, String>(11)?),
                cess_pct: parse_decimal(&row.get::<_, String>(12)?),
                min_stock_alert: parse_decimal(&row.get::<_, String>(13)?),
                current_stock: parse_decimal(&row.get::<_, String>(14)?),
                track_batches: row.get::<_, i32>(15)? == 1,
                track_serials: row.get::<_, i32>(16)? == 1,
                is_active: row.get::<_, i32>(17)? == 1,
                created_at: parse_datetime(&row.get::<_, String>(18)?),
            }))
        } else {
            Ok(None)
        }
    }

    pub fn list_items(&self, search: &str) -> Result<Vec<Item>, DbError> {
        let conn = self.conn.lock();
        let q = format!("%{}%", search.trim());
        let mut stmt = conn.prepare(
            "SELECT id, sku, barcode, name, hsn_sac, category, primary_uom, purchase_price, retail_price, wholesale_price, mrp, tax_rate_pct, cess_pct, min_stock_alert, current_stock, track_batches, track_serials, is_active, created_at
             FROM items WHERE is_active=1 AND (name LIKE ?1 OR barcode LIKE ?1 OR sku LIKE ?1 OR category LIKE ?1) ORDER BY name ASC",
        )?;
        let rows = stmt.query_map(params![q], |row| {
            Ok(Item {
                id: row.get(0)?,
                sku: row.get(1)?,
                barcode: row.get(2)?,
                name: row.get(3)?,
                hsn_sac: row.get(4)?,
                category: row.get(5)?,
                primary_uom: row.get(6)?,
                purchase_price: parse_decimal(&row.get::<_, String>(7)?),
                retail_price: parse_decimal(&row.get::<_, String>(8)?),
                wholesale_price: parse_decimal(&row.get::<_, String>(9)?),
                mrp: parse_decimal(&row.get::<_, String>(10)?),
                tax_rate_pct: parse_decimal(&row.get::<_, String>(11)?),
                cess_pct: parse_decimal(&row.get::<_, String>(12)?),
                min_stock_alert: parse_decimal(&row.get::<_, String>(13)?),
                current_stock: parse_decimal(&row.get::<_, String>(14)?),
                track_batches: row.get::<_, i32>(15)? == 1,
                track_serials: row.get::<_, i32>(16)? == 1,
                is_active: row.get::<_, i32>(17)? == 1,
                created_at: parse_datetime(&row.get::<_, String>(18)?),
            })
        })?;

        let mut items = Vec::new();
        for r in rows {
            items.push(r?);
        }
        Ok(items)
    }

    pub fn list_low_stock_items(&self) -> Result<Vec<Item>, DbError> {
        let all = self.list_items("")?;
        Ok(all.into_iter().filter(|i| i.current_stock <= i.min_stock_alert).collect())
    }

    // --- Batches ---
    pub fn insert_batch(&self, b: &ItemBatch) -> Result<(), DbError> {
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO item_batches (id, item_id, batch_number, mfg_date, expiry_date, stock_qty, purchase_rate, mrp)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                b.id,
                b.item_id,
                b.batch_number,
                b.mfg_date.map(|d| d.format("%Y-%m-%d").to_string()),
                b.expiry_date.format("%Y-%m-%d").to_string(),
                b.stock_qty.to_string(),
                b.purchase_rate.to_string(),
                b.mrp.to_string(),
            ],
        )?;
        Ok(())
    }

    pub fn list_batches_for_item(&self, item_id: &str) -> Result<Vec<ItemBatch>, DbError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, item_id, batch_number, mfg_date, expiry_date, stock_qty, purchase_rate, mrp FROM item_batches WHERE item_id=?1 ORDER BY expiry_date ASC",
        )?;
        let rows = stmt.query_map(params![item_id], |row| {
            let mfg: Option<String> = row.get(3)?;
            Ok(ItemBatch {
                id: row.get(0)?,
                item_id: row.get(1)?,
                batch_number: row.get(2)?,
                mfg_date: mfg.map(|m| parse_date(&m)),
                expiry_date: parse_date(&row.get::<_, String>(4)?),
                stock_qty: parse_decimal(&row.get::<_, String>(5)?),
                purchase_rate: parse_decimal(&row.get::<_, String>(6)?),
                mrp: parse_decimal(&row.get::<_, String>(7)?),
            })
        })?;

        let mut batches = Vec::new();
        for r in rows {
            batches.push(r?);
        }
        Ok(batches)
    }

    pub fn list_expiring_batches(&self, days_threshold: i64) -> Result<Vec<(Item, ItemBatch)>, DbError> {
        let conn = self.conn.lock();
        let target_date = (Utc::now().date_naive() + chrono::Duration::days(days_threshold))
            .format("%Y-%m-%d")
            .to_string();

        let mut stmt = conn.prepare(
            "SELECT b.id, b.item_id, b.batch_number, b.mfg_date, b.expiry_date, b.stock_qty, b.purchase_rate, b.mrp
             FROM item_batches b WHERE b.expiry_date <= ?1 AND b.stock_qty > 0 ORDER BY b.expiry_date ASC",
        )?;
        let rows = stmt.query_map(params![target_date], |row| {
            let mfg: Option<String> = row.get(3)?;
            Ok(ItemBatch {
                id: row.get(0)?,
                item_id: row.get(1)?,
                batch_number: row.get(2)?,
                mfg_date: mfg.map(|m| parse_date(&m)),
                expiry_date: parse_date(&row.get::<_, String>(4)?),
                stock_qty: parse_decimal(&row.get::<_, String>(5)?),
                purchase_rate: parse_decimal(&row.get::<_, String>(6)?),
                mrp: parse_decimal(&row.get::<_, String>(7)?),
            })
        })?;

        let mut batches = Vec::new();
        for r in rows {
            batches.push(r?);
        }
        drop(stmt);
        drop(conn);

        let mut result = Vec::new();
        for batch in batches {
            if let Some(item) = self.get_item(&batch.item_id)? {
                result.push((item, batch));
            }
        }
        Ok(result)
    }

    // --- Vouchers & Atomic Invoicing ---
    pub fn get_next_voucher_number(&self, v_type: VoucherType) -> Result<String, DbError> {
        let conn = self.conn.lock();
        let prefix = v_type.code_prefix();
        let mut stmt = conn.prepare(
            "SELECT voucher_number FROM vouchers WHERE voucher_number LIKE ?1 ORDER BY created_at DESC LIMIT 1",
        )?;
        let like_query = format!("{}-%", prefix);
        let mut rows = stmt.query(params![like_query])?;
        if let Some(row) = rows.next()? {
            let last_num_str: String = row.get(0)?;
            if let Some(tail) = last_num_str.split('-').next_back()
                && let Ok(num) = tail.parse::<u64>()
            {
                return Ok(format!("{}-{:05}", prefix, num + 1));
            }
        }
        Ok(format!("{}-00001", prefix))
    }

    pub fn create_voucher_atomic(&self, v: &Voucher) -> Result<(), DbError> {
        let mut conn = self.conn.lock();
        let tx = conn.transaction()?;

        // 1. Insert Voucher
        let split_json = v.split_payment.as_ref().map(|s| serde_json::to_string(s).unwrap_or_default());
        tx.execute(
            "INSERT INTO vouchers (id, voucher_type, voucher_number, reference_number, party_id, voucher_date, due_date, subtotal, discount_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, round_off, grand_total, paid_amount, payment_mode, status, notes, split_payment_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)",
            params![
                v.id,
                v.voucher_type.to_string(),
                v.voucher_number,
                v.reference_number,
                v.party_id,
                v.voucher_date.format("%Y-%m-%d").to_string(),
                v.due_date.map(|d| d.format("%Y-%m-%d").to_string()),
                v.subtotal.to_string(),
                v.discount_amount.to_string(),
                v.cgst_amount.to_string(),
                v.sgst_amount.to_string(),
                v.igst_amount.to_string(),
                v.cess_amount.to_string(),
                v.round_off.to_string(),
                v.grand_total.to_string(),
                v.paid_amount.to_string(),
                v.payment_mode.to_string(),
                v.status.to_string(),
                v.notes,
                split_json,
                v.created_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            ],
        )?;

        // 2. Insert line items and adjust inventory stock
        for item in &v.items {
            let serials_json = serde_json::to_string(&item.serial_numbers).unwrap_or_else(|_| "[]".to_string());
            tx.execute(
                "INSERT INTO voucher_items (id, voucher_id, item_id, item_name, hsn_sac, batch_id, serial_numbers_json, quantity, uom, unit_price, discount_pct, taxable_value, tax_rate_pct, cgst_amount, sgst_amount, igst_amount, cess_amount, total)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
                params![
                    item.id,
                    v.id,
                    item.item_id,
                    item.item_name,
                    item.hsn_sac,
                    item.batch_id,
                    serials_json,
                    item.quantity.to_string(),
                    item.uom,
                    item.unit_price.to_string(),
                    item.discount_pct.to_string(),
                    item.taxable_value.to_string(),
                    item.tax_rate_pct.to_string(),
                    item.cgst_amount.to_string(),
                    item.sgst_amount.to_string(),
                    item.igst_amount.to_string(),
                    item.cess_amount.to_string(),
                    item.total.to_string(),
                ],
            )?;

            // Adjust stock if finalized
            if v.status == VoucherStatus::Finalized {
                let stock_delta = match v.voucher_type {
                    VoucherType::SalesTaxInvoice | VoucherType::BillOfSupply | VoucherType::DebitNote => -item.quantity,
                    VoucherType::PurchaseBill | VoucherType::CreditNote => item.quantity,
                    _ => dec!(0),
                };

                if stock_delta != dec!(0) {
                    let mut s_stmt = tx.prepare("SELECT current_stock FROM items WHERE id=?1")?;
                    let cur_str: String = s_stmt.query_row(params![item.item_id], |row| row.get(0))?;
                    drop(s_stmt);
                    let new_stock = parse_decimal(&cur_str) + stock_delta;
                    tx.execute(
                        "UPDATE items SET current_stock=?1 WHERE id=?2",
                        params![new_stock.to_string(), item.item_id],
                    )?;

                    // If batch was specified, update batch stock
                    if let Some(b_id) = &item.batch_id {
                        let mut b_stmt = tx.prepare("SELECT stock_qty FROM item_batches WHERE id=?1")?;
                        let b_cur_str: String = b_stmt.query_row(params![b_id], |row| row.get(0))?;
                        drop(b_stmt);
                        let b_new_stock = parse_decimal(&b_cur_str) + stock_delta;
                        tx.execute(
                            "UPDATE item_batches SET stock_qty=?1 WHERE id=?2",
                            params![b_new_stock.to_string(), b_id],
                        )?;
                    }
                }
            }
        }

        // 3. Post double-entry balanced ledger entries
        if v.status == VoucherStatus::Finalized {
            let entries = generate_ledger_entries(v)?;
            for e in entries {
                tx.execute(
                    "INSERT INTO ledger_entries (id, voucher_id, account_code, party_id, entry_date, debit, credit, narration)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                    params![
                        e.id,
                        e.voucher_id,
                        e.account_code,
                        e.party_id,
                        e.entry_date.format("%Y-%m-%d").to_string(),
                        e.debit.to_string(),
                        e.credit.to_string(),
                        e.narration,
                    ],
                )?;
            }

            // 4. Update Party Balance
            if let Some(party_id) = &v.party_id {
                let delta = match v.voucher_type {
                    VoucherType::SalesTaxInvoice | VoucherType::BillOfSupply => v.grand_total - v.paid_amount,
                    VoucherType::CreditNote => -(v.grand_total - v.paid_amount),
                    VoucherType::PurchaseBill => -(v.grand_total - v.paid_amount),
                    VoucherType::DebitNote => v.grand_total - v.paid_amount,
                    _ => dec!(0),
                };

                if delta != dec!(0) {
                    let mut p_stmt = tx.prepare("SELECT current_balance, credit_limit FROM parties WHERE id=?1")?;
                    let (cur_bal_str, cred_lim_str): (String, String) =
                        p_stmt.query_row(params![party_id], |row| Ok((row.get(0)?, row.get(1)?)))?;
                    drop(p_stmt);

                    let cur_bal = parse_decimal(&cur_bal_str);
                    let cred_lim = parse_decimal(&cred_lim_str);
                    let new_bal = cur_bal + delta;

                    // Check credit limit for customer credit sales
                    if cred_lim > dec!(0) && new_bal > cred_lim {
                        return Err(DbError::Core(CoreError::CreditLimitExceeded {
                            limit: cred_lim.to_string(),
                            current_balance: cur_bal.to_string(),
                            attempted: delta.to_string(),
                        }));
                    }

                    tx.execute(
                        "UPDATE parties SET current_balance=?1 WHERE id=?2",
                        params![new_bal.to_string(), party_id],
                    )?;
                }
            }
        }

        tx.commit()?;
        Ok(())
    }

    pub fn get_voucher(&self, id: &str) -> Result<Option<Voucher>, DbError> {
        let conn = self.conn.lock();
        let voucher_meta = {
            let mut stmt = conn.prepare(
                "SELECT id, voucher_type, voucher_number, reference_number, party_id, voucher_date, due_date, subtotal, discount_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, round_off, grand_total, paid_amount, payment_mode, status, notes, split_payment_json, created_at
                 FROM vouchers WHERE id=?1",
            )?;
            let mut rows = stmt.query(params![id])?;
            if let Some(row) = rows.next()? {
                let v_type_str: String = row.get(1)?;
                let due_date_str: Option<String> = row.get(6)?;
                let p_mode_str: String = row.get(16)?;
                let status_str: String = row.get(17)?;
                let split_json: Option<String> = row.get(19)?;

                Some((
                    row.get::<_, String>(0)?,
                    v_type_str,
                    row.get::<_, String>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, Option<String>>(4)?,
                    parse_date(&row.get::<_, String>(5)?),
                    due_date_str.map(|d| parse_date(&d)),
                    parse_decimal(&row.get::<_, String>(7)?),
                    parse_decimal(&row.get::<_, String>(8)?),
                    parse_decimal(&row.get::<_, String>(9)?),
                    parse_decimal(&row.get::<_, String>(10)?),
                    parse_decimal(&row.get::<_, String>(11)?),
                    parse_decimal(&row.get::<_, String>(12)?),
                    parse_decimal(&row.get::<_, String>(13)?),
                    parse_decimal(&row.get::<_, String>(14)?),
                    parse_decimal(&row.get::<_, String>(15)?),
                    PaymentMode::from_str(&p_mode_str).unwrap_or(PaymentMode::Cash),
                    VoucherStatus::from_str(&status_str).unwrap_or(VoucherStatus::Finalized),
                    row.get::<_, String>(18)?,
                    split_json.and_then(|sj| serde_json::from_str::<SplitPayment>(&sj).ok()),
                    parse_datetime(&row.get::<_, String>(20)?),
                ))
            } else {
                None
            }
        };

        if let Some((
            v_id,
            v_type_str,
            voucher_number,
            reference_number,
            party_id,
            voucher_date,
            due_date,
            subtotal,
            discount_amount,
            cgst_amount,
            sgst_amount,
            igst_amount,
            cess_amount,
            round_off,
            grand_total,
            paid_amount,
            payment_mode,
            status,
            notes,
            split_payment,
            created_at,
        )) = voucher_meta
        {
            let mut i_stmt = conn.prepare(
                "SELECT id, voucher_id, item_id, item_name, hsn_sac, batch_id, serial_numbers_json, quantity, uom, unit_price, discount_pct, taxable_value, tax_rate_pct, cgst_amount, sgst_amount, igst_amount, cess_amount, total
                 FROM voucher_items WHERE voucher_id=?1",
            )?;
            let item_rows = i_stmt.query_map(params![v_id], |i_row| {
                let serials_raw: String = i_row.get(6)?;
                let serials: Vec<String> = serde_json::from_str(&serials_raw).unwrap_or_default();
                Ok(VoucherItem {
                    id: i_row.get(0)?,
                    voucher_id: i_row.get(1)?,
                    item_id: i_row.get(2)?,
                    item_name: i_row.get(3)?,
                    hsn_sac: i_row.get(4)?,
                    batch_id: i_row.get(5)?,
                    serial_numbers: serials,
                    quantity: parse_decimal(&i_row.get::<_, String>(7)?),
                    uom: i_row.get(8)?,
                    unit_price: parse_decimal(&i_row.get::<_, String>(9)?),
                    discount_pct: parse_decimal(&i_row.get::<_, String>(10)?),
                    taxable_value: parse_decimal(&i_row.get::<_, String>(11)?),
                    tax_rate_pct: parse_decimal(&i_row.get::<_, String>(12)?),
                    cgst_amount: parse_decimal(&i_row.get::<_, String>(13)?),
                    sgst_amount: parse_decimal(&i_row.get::<_, String>(14)?),
                    igst_amount: parse_decimal(&i_row.get::<_, String>(15)?),
                    cess_amount: parse_decimal(&i_row.get::<_, String>(16)?),
                    total: parse_decimal(&i_row.get::<_, String>(17)?),
                })
            })?;

            let mut items = Vec::new();
            for ir in item_rows {
                items.push(ir?);
            }

            Ok(Some(Voucher {
                id: v_id,
                voucher_type: VoucherType::from_str(&v_type_str).unwrap_or(VoucherType::SalesTaxInvoice),
                voucher_number,
                reference_number,
                party_id,
                voucher_date,
                due_date,
                subtotal,
                discount_amount,
                cgst_amount,
                sgst_amount,
                igst_amount,
                cess_amount,
                round_off,
                grand_total,
                paid_amount,
                payment_mode,
                status,
                notes,
                items,
                split_payment,
                created_at,
            }))
        } else {
            Ok(None)
        }
    }

    pub fn list_vouchers(&self, v_type: Option<VoucherType>, limit: usize) -> Result<Vec<Voucher>, DbError> {
        let conn = self.conn.lock();
        let sql = match v_type {
            Some(_) => "SELECT id FROM vouchers WHERE voucher_type=?1 ORDER BY created_at DESC LIMIT ?2",
            None => "SELECT id FROM vouchers ORDER BY created_at DESC LIMIT ?1",
        };
        let mut stmt = conn.prepare(sql)?;
        let ids: Vec<String> = if let Some(vt) = v_type {
            let rows = stmt.query_map(params![vt.to_string(), limit as i64], |row| row.get::<_, String>(0))?;
            let mut list = Vec::new();
            for r in rows {
                list.push(r?);
            }
            list
        } else {
            let rows = stmt.query_map(params![limit as i64], |row| row.get::<_, String>(0))?;
            let mut list = Vec::new();
            for r in rows {
                list.push(r?);
            }
            list
        };

        drop(stmt);
        drop(conn);

        let mut vouchers = Vec::new();
        for id in ids {
            if let Some(v) = self.get_voucher(&id)? {
                vouchers.push(v);
            }
        }
        Ok(vouchers)
    }

    pub fn convert_estimate_to_invoice(&self, estimate_id: &str) -> Result<Voucher, DbError> {
        let estimate = self.get_voucher(estimate_id)?.ok_or_else(|| DbError::NotFound {
            entity: "voucher",
            id: estimate_id.to_string(),
        })?;

        let new_inv_number = self.get_next_voucher_number(VoucherType::SalesTaxInvoice)?;
        let new_inv_id = format!("INV_{}", Utc::now().timestamp_nanos_opt().unwrap_or(0));

        let invoice = Voucher {
            id: new_inv_id,
            voucher_type: VoucherType::SalesTaxInvoice,
            voucher_number: new_inv_number,
            reference_number: Some(estimate.voucher_number.clone()),
            party_id: estimate.party_id.clone(),
            voucher_date: Utc::now().date_naive(),
            due_date: estimate.due_date,
            subtotal: estimate.subtotal,
            discount_amount: estimate.discount_amount,
            cgst_amount: estimate.cgst_amount,
            sgst_amount: estimate.sgst_amount,
            igst_amount: estimate.igst_amount,
            cess_amount: estimate.cess_amount,
            round_off: estimate.round_off,
            grand_total: estimate.grand_total,
            paid_amount: estimate.paid_amount,
            payment_mode: estimate.payment_mode,
            status: VoucherStatus::Finalized,
            notes: format!("Converted from Estimate {}", estimate.voucher_number),
            items: estimate.items.clone(),
            split_payment: estimate.split_payment.clone(),
            created_at: Utc::now().naive_utc(),
        };

        self.create_voucher_atomic(&invoice)?;

        // Mark estimate as Converted
        let conn = self.conn.lock();
        conn.execute(
            "UPDATE vouchers SET status='Converted' WHERE id=?1",
            params![estimate_id],
        )?;

        Ok(invoice)
    }

    // --- Expenses & Incomes ---
    pub fn insert_expense(&self, e: &Expense) -> Result<(), DbError> {
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO expenses (id, voucher_number, category, amount, tax_rate_pct, tax_amount, payment_mode, notes, expense_date, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                e.id,
                e.voucher_number,
                e.category,
                e.amount.to_string(),
                e.tax_rate_pct.to_string(),
                e.tax_amount.to_string(),
                e.payment_mode.to_string(),
                e.notes,
                e.expense_date.format("%Y-%m-%d").to_string(),
                e.created_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            ],
        )?;
        Ok(())
    }

    pub fn list_expenses(&self, from: NaiveDate, to: NaiveDate) -> Result<Vec<Expense>, DbError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, voucher_number, category, amount, tax_rate_pct, tax_amount, payment_mode, notes, expense_date, created_at
             FROM expenses WHERE expense_date BETWEEN ?1 AND ?2 ORDER BY expense_date DESC",
        )?;
        let rows = stmt.query_map(
            params![from.format("%Y-%m-%d").to_string(), to.format("%Y-%m-%d").to_string()],
            |row| {
                let p_mode_str: String = row.get(6)?;
                Ok(Expense {
                    id: row.get(0)?,
                    voucher_number: row.get(1)?,
                    category: row.get(2)?,
                    amount: parse_decimal(&row.get::<_, String>(3)?),
                    tax_rate_pct: parse_decimal(&row.get::<_, String>(4)?),
                    tax_amount: parse_decimal(&row.get::<_, String>(5)?),
                    payment_mode: PaymentMode::from_str(&p_mode_str).unwrap_or(PaymentMode::Cash),
                    notes: row.get(7)?,
                    expense_date: parse_date(&row.get::<_, String>(8)?),
                    created_at: parse_datetime(&row.get::<_, String>(9)?),
                })
            },
        )?;

        let mut result = Vec::new();
        for r in rows {
            result.push(r?);
        }
        Ok(result)
    }

    pub fn insert_other_income(&self, inc: &OtherIncome) -> Result<(), DbError> {
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO other_incomes (id, voucher_number, category, amount, payment_mode, notes, income_date, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                inc.id,
                inc.voucher_number,
                inc.category,
                inc.amount.to_string(),
                inc.payment_mode.to_string(),
                inc.notes,
                inc.income_date.format("%Y-%m-%d").to_string(),
                inc.created_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            ],
        )?;
        Ok(())
    }

    pub fn list_other_incomes(&self, from: NaiveDate, to: NaiveDate) -> Result<Vec<OtherIncome>, DbError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, voucher_number, category, amount, payment_mode, notes, income_date, created_at
             FROM other_incomes WHERE income_date BETWEEN ?1 AND ?2 ORDER BY income_date DESC",
        )?;
        let rows = stmt.query_map(
            params![from.format("%Y-%m-%d").to_string(), to.format("%Y-%m-%d").to_string()],
            |row| {
                let p_mode_str: String = row.get(4)?;
                Ok(OtherIncome {
                    id: row.get(0)?,
                    voucher_number: row.get(1)?,
                    category: row.get(2)?,
                    amount: parse_decimal(&row.get::<_, String>(3)?),
                    payment_mode: PaymentMode::from_str(&p_mode_str).unwrap_or(PaymentMode::Cash),
                    notes: row.get(5)?,
                    income_date: parse_date(&row.get::<_, String>(6)?),
                    created_at: parse_datetime(&row.get::<_, String>(7)?),
                })
            },
        )?;

        let mut result = Vec::new();
        for r in rows {
            result.push(r?);
        }
        Ok(result)
    }

    // --- Cash Drawer Session ---
    pub fn get_or_open_daily_cash_drawer(
        &self,
        date: NaiveDate,
        opening_cash: Decimal,
    ) -> Result<CashDrawerSession, DbError> {
        let conn = self.conn.lock();
        let date_str = date.format("%Y-%m-%d").to_string();
        let mut stmt = conn.prepare(
            "SELECT id, session_date, opening_cash, cash_sales, cash_expenses, cash_deposits, closing_cash, status, opened_at, closed_at FROM cash_drawer_sessions WHERE session_date=?1",
        )?;
        let mut rows = stmt.query(params![date_str])?;
        if let Some(row) = rows.next()? {
            let cl_at: Option<String> = row.get(9)?;
            Ok(CashDrawerSession {
                id: row.get(0)?,
                session_date: parse_date(&row.get::<_, String>(1)?),
                opening_cash: parse_decimal(&row.get::<_, String>(2)?),
                cash_sales: parse_decimal(&row.get::<_, String>(3)?),
                cash_expenses: parse_decimal(&row.get::<_, String>(4)?),
                cash_deposits: parse_decimal(&row.get::<_, String>(5)?),
                closing_cash: parse_decimal(&row.get::<_, String>(6)?),
                status: row.get(7)?,
                opened_at: parse_datetime(&row.get::<_, String>(8)?),
                closed_at: cl_at.map(|c| parse_datetime(&c)),
            })
        } else {
            drop(rows);
            drop(stmt);
            let id = format!("SHIFT_{}", date_str);
            let now = Utc::now().naive_utc();
            conn.execute(
                "INSERT INTO cash_drawer_sessions (id, session_date, opening_cash, cash_sales, cash_expenses, cash_deposits, closing_cash, status, opened_at)
                 VALUES (?1, ?2, ?3, '0.00', '0.00', '0.00', '0.00', 'Open', ?4)",
                params![id, date_str, opening_cash.to_string(), now.format("%Y-%m-%d %H:%M:%S").to_string()],
            )?;

            Ok(CashDrawerSession {
                id,
                session_date: date,
                opening_cash,
                cash_sales: dec!(0),
                cash_expenses: dec!(0),
                cash_deposits: dec!(0),
                closing_cash: dec!(0),
                status: "Open".to_string(),
                opened_at: now,
                closed_at: None,
            })
        }
    }

    pub fn close_cash_drawer(&self, session_id: &str, closing_cash: Decimal) -> Result<(), DbError> {
        let conn = self.conn.lock();
        let now = Utc::now().naive_utc();
        conn.execute(
            "UPDATE cash_drawer_sessions SET closing_cash=?1, status='Closed', closed_at=?2 WHERE id=?3",
            params![closing_cash.to_string(), now.format("%Y-%m-%d %H:%M:%S").to_string(), session_id],
        )?;
        Ok(())
    }

    // --- Reports & Statements ---
    pub fn get_day_book(&self, date: NaiveDate) -> Result<DayBookReport, DbError> {
        let conn = self.conn.lock();
        let date_str = date.format("%Y-%m-%d").to_string();

        let mut stmt = conn.prepare(
            "SELECT id FROM vouchers WHERE voucher_date=?1 AND status='Finalized' ORDER BY created_at ASC",
        )?;
        let rows = stmt.query_map(params![date_str], |row| row.get::<_, String>(0))?;
        let mut ids = Vec::new();
        for r in rows {
            ids.push(r?);
        }
        drop(stmt);
        drop(conn);

        let mut vouchers = Vec::new();
        let mut total_sales = dec!(0);
        let mut total_purchases = dec!(0);
        let mut total_cash_in = dec!(0);
        let mut total_cash_out = dec!(0);

        for id in ids {
            if let Some(v) = self.get_voucher(&id)? {
                if v.voucher_type.is_sales_type() {
                    total_sales += v.grand_total;
                    if v.payment_mode == PaymentMode::Cash {
                        total_cash_in += v.paid_amount;
                    }
                } else if v.voucher_type == VoucherType::PurchaseBill {
                    total_purchases += v.grand_total;
                    if v.payment_mode == PaymentMode::Cash {
                        total_cash_out += v.paid_amount;
                    }
                }
                vouchers.push(v);
            }
        }

        let expenses = self.list_expenses(date, date)?;
        let mut total_expenses = dec!(0);
        for e in expenses {
            total_expenses += e.amount;
            if e.payment_mode == PaymentMode::Cash {
                total_cash_out += e.amount;
            }
        }

        Ok(DayBookReport {
            date,
            total_sales,
            total_purchases,
            total_expenses,
            total_cash_in,
            total_cash_out,
            vouchers,
        })
    }

    pub fn get_trial_balance(&self, as_of: NaiveDate) -> Result<Vec<AccountBalance>, DbError> {
        let conn = self.conn.lock();
        let as_of_str = as_of.format("%Y-%m-%d").to_string();

        let mut stmt = conn.prepare(
            "SELECT account_code, SUM(CAST(debit AS NUMERIC)), SUM(CAST(credit AS NUMERIC))
             FROM ledger_entries WHERE entry_date <= ?1 GROUP BY account_code ORDER BY account_code ASC",
        )?;
        let rows = stmt.query_map(params![as_of_str], |row| {
            let code: String = row.get(0)?;
            let dr: f64 = row.get(1)?;
            let cr: f64 = row.get(2)?;
            let dr_dec = Decimal::from_str(&format!("{:.2}", dr)).unwrap_or(dec!(0));
            let cr_dec = Decimal::from_str(&format!("{:.2}", cr)).unwrap_or(dec!(0));
            let net = dr_dec - cr_dec;
            Ok(AccountBalance {
                account_code: code.clone(),
                account_name: account_name(&code).to_string(),
                debit: dr_dec,
                credit: cr_dec,
                net_balance: net,
            })
        })?;

        let mut balances = Vec::new();
        for r in rows {
            balances.push(r?);
        }
        Ok(balances)
    }

    pub fn get_profit_and_loss(&self, from: NaiveDate, to: NaiveDate) -> Result<ProfitAndLossReport, DbError> {
        let conn = self.conn.lock();
        let from_str = from.format("%Y-%m-%d").to_string();
        let to_str = to.format("%Y-%m-%d").to_string();

        // Revenue from Sales (Account 4001)
        let mut s_stmt = conn.prepare(
            "SELECT COALESCE(SUM(CAST(credit AS NUMERIC) - CAST(debit AS NUMERIC)), 0)
             FROM ledger_entries WHERE account_code='4001' AND entry_date BETWEEN ?1 AND ?2",
        )?;
        let sales_f: f64 = s_stmt.query_row(params![from_str, to_str], |r| r.get(0))?;
        let sales = Decimal::from_str(&format!("{:.2}", sales_f)).unwrap_or(dec!(0));

        // Other Income (Account 4002 + other_incomes table)
        let mut oi_stmt = conn.prepare(
            "SELECT COALESCE(SUM(CAST(amount AS NUMERIC)), 0) FROM other_incomes WHERE income_date BETWEEN ?1 AND ?2",
        )?;
        let oi_f: f64 = oi_stmt.query_row(params![from_str, to_str], |r| r.get(0))?;
        let other_income = Decimal::from_str(&format!("{:.2}", oi_f)).unwrap_or(dec!(0));

        // COGS / Purchases (Account 5001)
        let mut pur_stmt = conn.prepare(
            "SELECT COALESCE(SUM(CAST(debit AS NUMERIC) - CAST(credit AS NUMERIC)), 0)
             FROM ledger_entries WHERE account_code='5001' AND entry_date BETWEEN ?1 AND ?2",
        )?;
        let pur_f: f64 = pur_stmt.query_row(params![from_str, to_str], |r| r.get(0))?;
        let cogs = Decimal::from_str(&format!("{:.2}", pur_f)).unwrap_or(dec!(0));

        // Operating Expenses (Account 5002 + expenses table)
        let mut exp_stmt = conn.prepare(
            "SELECT COALESCE(SUM(CAST(amount AS NUMERIC)), 0) FROM expenses WHERE expense_date BETWEEN ?1 AND ?2",
        )?;
        let exp_f: f64 = exp_stmt.query_row(params![from_str, to_str], |r| r.get(0))?;
        let operating_exp = Decimal::from_str(&format!("{:.2}", exp_f)).unwrap_or(dec!(0));

        let total_income = sales + other_income;
        let total_expenses = cogs + operating_exp;
        let net_profit = total_income - total_expenses;

        Ok(ProfitAndLossReport {
            revenue_from_sales: sales,
            other_operating_income: other_income,
            total_income,
            cost_of_goods_sold: cogs,
            operating_expenses: operating_exp,
            total_expenses,
            net_profit,
        })
    }

    pub fn get_balance_sheet(&self, as_of: NaiveDate) -> Result<BalanceSheetReport, DbError> {
        let tb = self.get_trial_balance(as_of)?;
        let mut assets = dec!(0);
        let mut liabilities = dec!(0);
        let mut equity = dec!(0);

        for acc in tb {
            if acc.account_code.starts_with('1') {
                // Asset account: normal balance is Debit
                assets += acc.debit - acc.credit;
            } else if acc.account_code.starts_with('2') {
                // Liability account: normal balance is Credit
                liabilities += acc.credit - acc.debit;
            } else if acc.account_code.starts_with('3') {
                // Equity account: normal balance is Credit
                equity += acc.credit - acc.debit;
            }
        }

        let is_balanced = (assets - (liabilities + equity)).abs() < dec!(1.00);

        Ok(BalanceSheetReport {
            total_assets: assets,
            total_liabilities: liabilities,
            total_equity: equity,
            is_balanced,
        })
    }

    pub fn get_stock_valuation(&self) -> Result<Vec<StockValuationRow>, DbError> {
        let items = self.list_items("")?;
        let mut rows = Vec::new();
        for i in items {
            let val_cost = (i.current_stock * i.purchase_price).round_dp(2);
            let val_retail = (i.current_stock * i.retail_price).round_dp(2);
            rows.push(StockValuationRow {
                item_id: i.id,
                sku: i.sku,
                name: i.name,
                current_stock: i.current_stock,
                purchase_rate: i.purchase_price,
                retail_rate: i.retail_price,
                valuation_cost: val_cost,
                valuation_retail: val_retail,
            });
        }
        Ok(rows)
    }

    // --- Demo Data Seeder ---
    pub fn seed_demo_data(&self) -> Result<(), DbError> {
        let now = Utc::now().naive_utc();
        let today = Utc::now().date_naive();

        // 1. Seed Company Profile
        self.save_company_profile(&CompanyProfile::default())?;

        // 2. Seed Parties
        let p1 = Party {
            id: "PARTY_001".into(),
            name: "Rajesh Trading Co.".into(),
            party_type: PartyType::Customer,
            phone: "+91 9820011223".into(),
            email: "rajesh@rajeshtrading.in".into(),
            gstin: "27AABCU9603R1ZM".into(),
            pan: "AABCU9603R".into(),
            billing_address: "12, APMC Market, Vashi, Navi Mumbai, MH - 400703".into(),
            shipping_address: "12, APMC Market, Vashi, Navi Mumbai, MH - 400703".into(),
            state_code: "27".into(),
            credit_limit: dec!(100000),
            opening_balance: dec!(0),
            current_balance: dec!(0),
            created_at: now,
        };
        let p2 = Party {
            id: "PARTY_002".into(),
            name: "Sharma General Store".into(),
            party_type: PartyType::Customer,
            phone: "+91 9833344556".into(),
            email: "sharma@store.com".into(),
            gstin: "27BAPPG1234F1Z5".into(),
            pan: "BAPPG1234F".into(),
            billing_address: "Shop 4, Linking Road, Bandra West, Mumbai, MH - 400050".into(),
            shipping_address: "Shop 4, Linking Road, Bandra West, Mumbai, MH - 400050".into(),
            state_code: "27".into(),
            credit_limit: dec!(50000),
            opening_balance: dec!(0),
            current_balance: dec!(0),
            created_at: now,
        };
        let p3 = Party {
            id: "PARTY_003".into(),
            name: "Bengal Tech Supplies Ltd".into(),
            party_type: PartyType::Supplier,
            phone: "+91 9830099887".into(),
            email: "sales@bengaltech.com".into(),
            gstin: "19AAECB1234B1Z2".into(),
            pan: "AAECB1234B".into(),
            billing_address: "Salt Lake Sector V, Kolkata, WB - 700091".into(),
            shipping_address: "Salt Lake Sector V, Kolkata, WB - 700091".into(),
            state_code: "19".into(), // Inter-State supplier
            credit_limit: dec!(200000),
            opening_balance: dec!(0),
            current_balance: dec!(0),
            created_at: now,
        };

        self.insert_party(&p1)?;
        self.insert_party(&p2)?;
        self.insert_party(&p3)?;

        // 3. Seed Items
        let items = [
            Item {
                id: "ITEM_001".into(),
                sku: "SKU-OIL-1L".into(),
                barcode: "890103000001".into(),
                name: "Fortune Sunlite Refined Sunflower Oil 1L".into(),
                hsn_sac: "1512".into(),
                category: "Groceries".into(),
                primary_uom: "PACK".into(),
                purchase_price: dec!(125.00),
                retail_price: dec!(155.00),
                wholesale_price: dec!(140.00),
                mrp: dec!(165.00),
                tax_rate_pct: dec!(5.00),
                cess_pct: dec!(0.00),
                min_stock_alert: dec!(20.00),
                current_stock: dec!(150.00),
                track_batches: true,
                track_serials: false,
                is_active: true,
                created_at: now,
            },
            Item {
                id: "ITEM_002".into(),
                sku: "SKU-BASMATI-5KG".into(),
                barcode: "890103000002".into(),
                name: "India Gate Classic Basmati Rice 5kg".into(),
                hsn_sac: "1006".into(),
                category: "Groceries".into(),
                primary_uom: "PACK".into(),
                purchase_price: dec!(480.00),
                retail_price: dec!(620.00),
                wholesale_price: dec!(560.00),
                mrp: dec!(675.00),
                tax_rate_pct: dec!(5.00),
                cess_pct: dec!(0.00),
                min_stock_alert: dec!(15.00),
                current_stock: dec!(80.00),
                track_batches: true,
                track_serials: false,
                is_active: true,
                created_at: now,
            },
            Item {
                id: "ITEM_003".into(),
                sku: "SKU-PARLE-G".into(),
                barcode: "890103000003".into(),
                name: "Parle-G Gold Biscuits 100g".into(),
                hsn_sac: "1905".into(),
                category: "FMCG".into(),
                primary_uom: "PCS".into(),
                purchase_price: dec!(8.20),
                retail_price: dec!(10.00),
                wholesale_price: dec!(9.00),
                mrp: dec!(10.00),
                tax_rate_pct: dec!(18.00),
                cess_pct: dec!(0.00),
                min_stock_alert: dec!(50.00),
                current_stock: dec!(500.00),
                track_batches: false,
                track_serials: false,
                is_active: true,
                created_at: now,
            },
            Item {
                id: "ITEM_004".into(),
                sku: "SKU-USB-C-CABLE".into(),
                barcode: "890103000004".into(),
                name: "Fast Charge Braided USB-C Cable 1.5m".into(),
                hsn_sac: "8544".into(),
                category: "Electronics".into(),
                primary_uom: "PCS".into(),
                purchase_price: dec!(120.00),
                retail_price: dec!(299.00),
                wholesale_price: dec!(220.00),
                mrp: dec!(499.00),
                tax_rate_pct: dec!(18.00),
                cess_pct: dec!(0.00),
                min_stock_alert: dec!(10.00),
                current_stock: dec!(45.00),
                track_batches: false,
                track_serials: true,
                is_active: true,
                created_at: now,
            },
            Item {
                id: "ITEM_005".into(),
                sku: "SKU-COTTON-TSHIRT".into(),
                barcode: "890103000005".into(),
                name: "Pure Combed Cotton Round Neck T-Shirt".into(),
                hsn_sac: "6109".into(),
                category: "Apparel".into(),
                primary_uom: "PCS".into(),
                purchase_price: dec!(190.00),
                retail_price: dec!(499.00),
                wholesale_price: dec!(350.00),
                mrp: dec!(799.00),
                tax_rate_pct: dec!(5.00),
                cess_pct: dec!(0.00),
                min_stock_alert: dec!(8.00),
                current_stock: dec!(60.00),
                track_batches: false,
                track_serials: false,
                is_active: true,
                created_at: now,
            },
        ];

        for item in &items {
            self.insert_item(item)?;
        }

        // 4. Seed Batches
        let batch1 = ItemBatch {
            id: "BATCH_001".into(),
            item_id: "ITEM_001".into(),
            batch_number: "LOT-2026-A1".into(),
            mfg_date: Some(today - chrono::Duration::days(30)),
            expiry_date: today + chrono::Duration::days(330),
            stock_qty: dec!(150.00),
            purchase_rate: dec!(125.00),
            mrp: dec!(165.00),
        };
        let batch2 = ItemBatch {
            id: "BATCH_002".into(),
            item_id: "ITEM_002".into(),
            batch_number: "RICE-OCT-B9".into(),
            mfg_date: Some(today - chrono::Duration::days(15)),
            expiry_date: today + chrono::Duration::days(700),
            stock_qty: dec!(80.00),
            purchase_rate: dec!(480.00),
            mrp: dec!(675.00),
        };
        self.insert_batch(&batch1)?;
        self.insert_batch(&batch2)?;

        // 5. Seed Initial Invoices
        let inv_line1 = VoucherItem {
            id: "VI_001".into(),
            voucher_id: "INV_DEMO_001".into(),
            item_id: "ITEM_001".into(),
            item_name: "Fortune Sunlite Refined Sunflower Oil 1L".into(),
            hsn_sac: "1512".into(),
            batch_id: Some("BATCH_001".into()),
            serial_numbers: Vec::new(),
            quantity: dec!(2.000),
            uom: "PACK".into(),
            unit_price: dec!(155.00),
            discount_pct: dec!(0.00),
            taxable_value: dec!(310.00),
            tax_rate_pct: dec!(5.00),
            cgst_amount: dec!(7.75),
            sgst_amount: dec!(7.75),
            igst_amount: dec!(0.00),
            cess_amount: dec!(0.00),
            total: dec!(325.50),
        };

        let demo_inv = Voucher {
            id: "INV_DEMO_001".into(),
            voucher_type: VoucherType::SalesTaxInvoice,
            voucher_number: "INV-00001".into(),
            reference_number: None,
            party_id: Some("PARTY_001".into()),
            voucher_date: today,
            due_date: Some(today + chrono::Duration::days(15)),
            subtotal: dec!(310.00),
            discount_amount: dec!(0.00),
            cgst_amount: dec!(7.75),
            sgst_amount: dec!(7.75),
            igst_amount: dec!(0.00),
            cess_amount: dec!(0.00),
            round_off: dec!(0.50),
            grand_total: dec!(326.00),
            paid_amount: dec!(326.00),
            payment_mode: PaymentMode::Cash,
            status: VoucherStatus::Finalized,
            notes: "Walk-in cash sale with GST invoice".into(),
            items: vec![inv_line1],
            split_payment: None,
            created_at: now,
        };

        self.create_voucher_atomic(&demo_inv)?;

        // 6. Seed an Expense
        let exp = Expense {
            id: "EXP_001".into(),
            voucher_number: "EXP-00001".into(),
            category: "Utilities".into(),
            amount: dec!(1500.00),
            tax_rate_pct: dec!(18.00),
            tax_amount: dec!(270.00),
            payment_mode: PaymentMode::UPI,
            notes: "Monthly high-speed optical fiber internet".into(),
            expense_date: today,
            created_at: now,
        };
        self.insert_expense(&exp)?;

        // 7. Seed Cash Drawer
        self.get_or_open_daily_cash_drawer(today, dec!(5000.00))?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_in_memory_db_seeding_and_queries() {
        let db = Database::open_in_memory().unwrap();
        db.seed_demo_data().unwrap();

        let items = db.list_items("").unwrap();
        assert_eq!(items.len(), 5);

        let parties = db.list_parties(None, "").unwrap();
        assert_eq!(parties.len(), 3);

        let p1 = db.get_party("PARTY_001").unwrap().unwrap();
        assert_eq!(p1.name, "Rajesh Trading Co.");

        let item1 = db.find_item_by_barcode_or_sku("890103000001").unwrap().unwrap();
        assert_eq!(item1.name, "Fortune Sunlite Refined Sunflower Oil 1L");

        let vouchers = db.list_vouchers(None, 10).unwrap();
        assert!(!vouchers.is_empty());
        assert_eq!(vouchers[0].voucher_number, "INV-00001");
    }
}
