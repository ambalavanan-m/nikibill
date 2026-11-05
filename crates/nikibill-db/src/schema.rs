use rusqlite::Connection;
use crate::error::DbError;

pub const INIT_SQL: &str = r#"
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;

-- 1. Parties (Customers & Suppliers)
CREATE TABLE IF NOT EXISTS parties (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    party_type TEXT NOT NULL CHECK(party_type IN ('Customer', 'Supplier', 'Both')),
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    gstin TEXT NOT NULL DEFAULT '',
    pan TEXT NOT NULL DEFAULT '',
    billing_address TEXT NOT NULL DEFAULT '',
    shipping_address TEXT NOT NULL DEFAULT '',
    state_code TEXT NOT NULL DEFAULT '27',
    credit_limit TEXT NOT NULL DEFAULT '0.00',
    opening_balance TEXT NOT NULL DEFAULT '0.00',
    current_balance TEXT NOT NULL DEFAULT '0.00',
    created_at TEXT NOT NULL
);

-- 2. Items Master
CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    sku TEXT UNIQUE,
    barcode TEXT UNIQUE,
    name TEXT NOT NULL,
    hsn_sac TEXT NOT NULL DEFAULT '9983',
    category TEXT NOT NULL DEFAULT 'General',
    primary_uom TEXT NOT NULL DEFAULT 'PCS',
    purchase_price TEXT NOT NULL DEFAULT '0.00',
    retail_price TEXT NOT NULL DEFAULT '0.00',
    wholesale_price TEXT NOT NULL DEFAULT '0.00',
    mrp TEXT NOT NULL DEFAULT '0.00',
    tax_rate_pct TEXT NOT NULL DEFAULT '18.00',
    cess_pct TEXT NOT NULL DEFAULT '0.00',
    min_stock_alert TEXT NOT NULL DEFAULT '5.000',
    current_stock TEXT NOT NULL DEFAULT '0.000',
    track_batches INTEGER NOT NULL DEFAULT 0,
    track_serials INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

-- 3. Batches & Expiry (Perishables, Groceries, Pharma)
CREATE TABLE IF NOT EXISTS item_batches (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    batch_number TEXT NOT NULL,
    mfg_date TEXT,
    expiry_date TEXT NOT NULL,
    stock_qty TEXT NOT NULL DEFAULT '0.000',
    purchase_rate TEXT NOT NULL DEFAULT '0.00',
    mrp TEXT NOT NULL DEFAULT '0.00'
);

-- 4. Variants (Size, Color, Material)
CREATE TABLE IF NOT EXISTS item_variants (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    size TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '',
    material TEXT NOT NULL DEFAULT '',
    sku TEXT UNIQUE,
    barcode TEXT UNIQUE,
    price_adjustment TEXT NOT NULL DEFAULT '0.00'
);

-- 5. Invoices / Vouchers
CREATE TABLE IF NOT EXISTS vouchers (
    id TEXT PRIMARY KEY,
    voucher_type TEXT NOT NULL,
    voucher_number TEXT NOT NULL UNIQUE,
    reference_number TEXT,
    party_id TEXT REFERENCES parties(id),
    voucher_date TEXT NOT NULL,
    due_date TEXT,
    subtotal TEXT NOT NULL DEFAULT '0.00',
    discount_amount TEXT NOT NULL DEFAULT '0.00',
    cgst_amount TEXT NOT NULL DEFAULT '0.00',
    sgst_amount TEXT NOT NULL DEFAULT '0.00',
    igst_amount TEXT NOT NULL DEFAULT '0.00',
    cess_amount TEXT NOT NULL DEFAULT '0.00',
    round_off TEXT NOT NULL DEFAULT '0.00',
    grand_total TEXT NOT NULL DEFAULT '0.00',
    paid_amount TEXT NOT NULL DEFAULT '0.00',
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    status TEXT NOT NULL DEFAULT 'Finalized',
    notes TEXT NOT NULL DEFAULT '',
    split_payment_json TEXT,
    created_at TEXT NOT NULL
);

-- 6. Voucher Line Items
CREATE TABLE IF NOT EXISTS voucher_items (
    id TEXT PRIMARY KEY,
    voucher_id TEXT NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL REFERENCES items(id),
    item_name TEXT NOT NULL,
    hsn_sac TEXT NOT NULL,
    batch_id TEXT REFERENCES item_batches(id),
    serial_numbers_json TEXT NOT NULL DEFAULT '[]',
    quantity TEXT NOT NULL,
    uom TEXT NOT NULL DEFAULT 'PCS',
    unit_price TEXT NOT NULL,
    discount_pct TEXT NOT NULL DEFAULT '0.00',
    taxable_value TEXT NOT NULL,
    tax_rate_pct TEXT NOT NULL,
    cgst_amount TEXT NOT NULL DEFAULT '0.00',
    sgst_amount TEXT NOT NULL DEFAULT '0.00',
    igst_amount TEXT NOT NULL DEFAULT '0.00',
    cess_amount TEXT NOT NULL DEFAULT '0.00',
    total TEXT NOT NULL
);

-- 7. Double-Entry General Ledger
CREATE TABLE IF NOT EXISTS ledger_entries (
    id TEXT PRIMARY KEY,
    voucher_id TEXT REFERENCES vouchers(id) ON DELETE CASCADE,
    account_code TEXT NOT NULL,
    party_id TEXT REFERENCES parties(id),
    entry_date TEXT NOT NULL,
    debit TEXT NOT NULL DEFAULT '0.00',
    credit TEXT NOT NULL DEFAULT '0.00',
    narration TEXT NOT NULL DEFAULT ''
);

-- 8. Expenses
CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    voucher_number TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    amount TEXT NOT NULL,
    tax_rate_pct TEXT NOT NULL DEFAULT '0.00',
    tax_amount TEXT NOT NULL DEFAULT '0.00',
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    notes TEXT NOT NULL DEFAULT '',
    expense_date TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- 9. Other Income
CREATE TABLE IF NOT EXISTS other_incomes (
    id TEXT PRIMARY KEY,
    voucher_number TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    amount TEXT NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    notes TEXT NOT NULL DEFAULT '',
    income_date TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- 10. Stock Adjustments (Damages, Write-offs)
CREATE TABLE IF NOT EXISTS stock_adjustments (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES items(id),
    batch_id TEXT REFERENCES item_batches(id),
    adjustment_type TEXT NOT NULL,
    quantity_delta TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    adjustment_date TEXT NOT NULL
);

-- 11. Bill of Materials (BOM)
CREATE TABLE IF NOT EXISTS bom_headers (
    id TEXT PRIMARY KEY,
    finished_item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    output_quantity TEXT NOT NULL DEFAULT '1.000'
);

CREATE TABLE IF NOT EXISTS bom_components (
    id TEXT PRIMARY KEY,
    bom_id TEXT NOT NULL REFERENCES bom_headers(id) ON DELETE CASCADE,
    component_item_id TEXT NOT NULL REFERENCES items(id),
    quantity TEXT NOT NULL,
    waste_pct TEXT NOT NULL DEFAULT '0.00'
);

-- 12. Counter Cash Drawer Shifts
CREATE TABLE IF NOT EXISTS cash_drawer_sessions (
    id TEXT PRIMARY KEY,
    session_date TEXT NOT NULL,
    opening_cash TEXT NOT NULL DEFAULT '0.00',
    cash_sales TEXT NOT NULL DEFAULT '0.00',
    cash_expenses TEXT NOT NULL DEFAULT '0.00',
    cash_deposits TEXT NOT NULL DEFAULT '0.00',
    closing_cash TEXT NOT NULL DEFAULT '0.00',
    status TEXT NOT NULL DEFAULT 'Open', -- Open, Closed
    opened_at TEXT NOT NULL,
    closed_at TEXT
);

-- 13. Company Profile Settings
CREATE TABLE IF NOT EXISTS company_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- Indices for rapid counter billing and searches
CREATE INDEX IF NOT EXISTS idx_items_barcode ON items(barcode);
CREATE INDEX IF NOT EXISTS idx_items_sku ON items(sku);
CREATE INDEX IF NOT EXISTS idx_items_name ON items(name);
CREATE INDEX IF NOT EXISTS idx_parties_phone ON parties(phone);
CREATE INDEX IF NOT EXISTS idx_parties_gstin ON parties(gstin);
CREATE INDEX IF NOT EXISTS idx_vouchers_date ON vouchers(voucher_date);
CREATE INDEX IF NOT EXISTS idx_vouchers_type ON vouchers(voucher_type);
CREATE INDEX IF NOT EXISTS idx_vouchers_party ON vouchers(party_id);
CREATE INDEX IF NOT EXISTS idx_ledger_date ON ledger_entries(entry_date);
CREATE INDEX IF NOT EXISTS idx_ledger_acc ON ledger_entries(account_code);
CREATE INDEX IF NOT EXISTS idx_ledger_party ON ledger_entries(party_id);
"#;

pub fn apply_migrations(conn: &Connection) -> Result<(), DbError> {
    conn.execute_batch(INIT_SQL)?;
    Ok(())
}
