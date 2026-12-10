import { app } from 'electron';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';
import { count, eq } from 'drizzle-orm';
import { createDrizzleNodeSqlite, NodeSqliteDatabase } from './sqliteCompat';
import { DEFAULT_FIRM_SETTINGS, type StorageLocations } from '../../shared/types';

let sqlite: NodeSqliteDatabase | null = null;
let dbInstance: BetterSQLite3Database<typeof schema> | null = null;

interface StorageConfig {
  dataDir?: string;
  backupDir?: string;
}

function getStorageConfigPath(): string {
  return join(app.getPath('userData'), 'storage-config.json');
}

function readStorageConfig(): StorageConfig {
  try {
    const cfgPath = getStorageConfigPath();
    if (existsSync(cfgPath)) {
      return JSON.parse(readFileSync(cfgPath, 'utf8')) as StorageConfig;
    }
  } catch {
    // ignore malformed storage config
  }
  return {};
}

function writeStorageConfig(cfg: StorageConfig): void {
  const userData = app.getPath('userData');
  if (!existsSync(userData)) mkdirSync(userData, { recursive: true });
  writeFileSync(getStorageConfigPath(), JSON.stringify(cfg, null, 2), 'utf8');
}

export function getDbPath(): string {
  const cfg = readStorageConfig();
  const dataDir = cfg.dataDir || app.getPath('userData');
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  return join(dataDir, 'nikibill.db');
}

export function getBackupDir(): string {
  const cfg = readStorageConfig();
  const backupDir = cfg.backupDir || join(app.getPath('userData'), 'auto-backups');
  if (!existsSync(backupDir)) mkdirSync(backupDir, { recursive: true });
  return backupDir;
}

export function getStorageLocations(): StorageLocations {
  const dbPath = getDbPath();
  return {
    dataDir: dirname(dbPath),
    dbPath,
    backupDir: getBackupDir()
  };
}

export function setStorageBackupDir(newDir: string): StorageLocations {
  if (!existsSync(newDir)) mkdirSync(newDir, { recursive: true });
  const cfg = readStorageConfig();
  writeStorageConfig({ ...cfg, backupDir: newDir });
  return getStorageLocations();
}

export async function setStorageDataDir(newDir: string): Promise<StorageLocations> {
  if (!existsSync(newDir)) mkdirSync(newDir, { recursive: true });
  const currentDb = getDbPath();
  const targetDb = join(newDir, 'nikibill.db');
  if (currentDb !== targetDb) {
    if (sqlite) {
      await sqlite.backup(targetDb);
    } else if (existsSync(currentDb)) {
      copyFileSync(currentDb, targetDb);
    }
  }
  const cfg = readStorageConfig();
  writeStorageConfig({ ...cfg, dataDir: newDir });
  return {
    dataDir: newDir,
    dbPath: targetDb,
    backupDir: getBackupDir()
  };
}

export function restoreDatabaseFromFile(sourcePath: string): void {
  if (!existsSync(sourcePath)) {
    throw new Error('Selected backup file does not exist.');
  }
  const targetDb = getDbPath();
  if (sqlite) {
    try {
      sqlite.close();
    } catch {
      // ignore close error
    }
    sqlite = null;
    dbInstance = null;
  }
  copyFileSync(sourcePath, targetDb);
}

function ensureColumn(
  raw: NodeSqliteDatabase,
  tableName: string,
  colName: string,
  colDefSql: string
): void {
  const cols = raw.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === colName)) {
    raw.exec(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDefSql}`);
  }
}

export function ensureCompanyDefaults(
  db: BetterSQLite3Database<typeof schema>,
  companyId: number
): void {
  const now = new Date().toISOString();
  const existingGodowns = db
    .select()
    .from(schema.godowns)
    .where(eq(schema.godowns.companyId, companyId))
    .all();
  let mainGodownId: number;
  if (existingGodowns.length === 0) {
    const [g] = db
      .insert(schema.godowns)
      .values({
        companyId,
        name: 'Main Godown',
        code: 'MAIN',
        address: '',
        isDefault: true,
        createdAt: now
      })
      .returning()
      .all();
    mainGodownId = g.id;
  } else {
    mainGodownId = (existingGodowns.find((g) => g.isDefault) ?? existingGodowns[0]).id;
  }

  const existingUnits = db
    .select()
    .from(schema.itemUnits)
    .where(eq(schema.itemUnits.companyId, companyId))
    .all();
  if (existingUnits.length === 0) {
    db.insert(schema.itemUnits)
      .values([
        { companyId, name: 'PIECES', shortCode: 'PCS' },
        { companyId, name: 'METERS', shortCode: 'METERS' },
        { companyId, name: 'NUMBERS', shortCode: 'NUMBERS' },
        { companyId, name: 'BOX', shortCode: 'BOX' },
        { companyId, name: 'KILOGRAMS', shortCode: 'KG' },
        { companyId, name: 'PACKETS', shortCode: 'PKT' },
        { companyId, name: 'REAM', shortCode: 'REAM' }
      ])
      .run();
  }

  // Ensure every item has an item_godown_stock row for Main Godown if none exists
  const companyItems = db
    .select()
    .from(schema.items)
    .where(eq(schema.items.companyId, companyId))
    .all();
  const existingStocks = db
    .select()
    .from(schema.itemGodownStock)
    .where(eq(schema.itemGodownStock.companyId, companyId))
    .all();
  const stockItemSet = new Set(existingStocks.map((s) => s.itemId));
  for (const it of companyItems) {
    if (!stockItemSet.has(it.id)) {
      const targetGodown = it.godownId ?? mainGodownId;
      db.insert(schema.itemGodownStock)
        .values({
          companyId,
          itemId: it.id,
          godownId: targetGodown,
          qty: it.stockQty
        })
        .run();
      if (!it.godownId) {
        db.update(schema.items)
          .set({ godownId: targetGodown })
          .where(eq(schema.items.id, it.id))
          .run();
      }
    }
  }
}

export function initDatabase(): BetterSQLite3Database<typeof schema> {
  if (dbInstance) return dbInstance;

  const dbPath = getDbPath();
  sqlite = new NodeSqliteDatabase(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('cache_size = -16000');
  sqlite.pragma('temp_store = MEMORY');
  sqlite.pragma('busy_timeout = 5000');
  sqlite.pragma('wal_autocheckpoint = 1000');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      legal_name TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      pan TEXT NOT NULL DEFAULT '',
      state_code TEXT NOT NULL DEFAULT '27',
      state_name TEXT NOT NULL DEFAULT 'Maharashtra',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      upi_id TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      bank_account TEXT NOT NULL DEFAULT '',
      bank_ifsc TEXT NOT NULL DEFAULT '',
      financial_year_start TEXT NOT NULL DEFAULT '2026-04-01',
      financial_year_end TEXT NOT NULL DEFAULT '2027-03-31',
      invoice_prefix TEXT NOT NULL DEFAULT 'INV',
      default_template TEXT NOT NULL DEFAULT 'MODERN_A4',
      logo_data_url TEXT NOT NULL DEFAULT '',
      settings_json TEXT NOT NULL DEFAULT '{}',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      username TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'CASHIER',
      pin TEXT NOT NULL DEFAULT '1234',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS parties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'CUSTOMER',
      group_name TEXT NOT NULL DEFAULT 'General',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      state_code TEXT NOT NULL DEFAULT '27',
      billing_address TEXT NOT NULL DEFAULT '',
      shipping_address TEXT NOT NULL DEFAULT '',
      opening_balance REAL NOT NULL DEFAULT 0,
      credit_limit REAL NOT NULL DEFAULT 0,
      current_balance REAL NOT NULL DEFAULT 0,
      loyalty_points REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      reminder_days INTEGER NOT NULL DEFAULT 7,
      custom_field_1 TEXT NOT NULL DEFAULT '',
      custom_field_2 TEXT NOT NULL DEFAULT '',
      custom_field_3 TEXT NOT NULL DEFAULT '',
      custom_field_4 TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS godowns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      code TEXT NOT NULL DEFAULT 'MAIN',
      address TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS item_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS item_units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      short_code TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'PRODUCT',
      sku TEXT NOT NULL DEFAULT '',
      barcode TEXT NOT NULL DEFAULT '',
      hsn_sac TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      base_unit TEXT NOT NULL DEFAULT 'PCS',
      secondary_unit TEXT NOT NULL DEFAULT '',
      conversion_rate REAL NOT NULL DEFAULT 1,
      sale_price REAL NOT NULL DEFAULT 0,
      wholesale_price REAL NOT NULL DEFAULT 0,
      min_wholesale_qty REAL NOT NULL DEFAULT 1,
      purchase_price REAL NOT NULL DEFAULT 0,
      mrp REAL NOT NULL DEFAULT 0,
      mrp_discount_sale_pct REAL NOT NULL DEFAULT 0,
      mrp_discount_wholesale_pct REAL NOT NULL DEFAULT 0,
      sale_discount_value REAL NOT NULL DEFAULT 0,
      sale_discount_type TEXT NOT NULL DEFAULT 'PERCENT',
      tax_rate REAL NOT NULL DEFAULT 18,
      cess_rate REAL NOT NULL DEFAULT 0,
      tax_inclusive INTEGER NOT NULL DEFAULT 0,
      stock_qty REAL NOT NULL DEFAULT 0,
      min_stock_alert REAL NOT NULL DEFAULT 5,
      batch_no TEXT NOT NULL DEFAULT '',
      expiry_date TEXT NOT NULL DEFAULT '',
      mfg_date TEXT NOT NULL DEFAULT '',
      size TEXT NOT NULL DEFAULT '',
      model_no TEXT NOT NULL DEFAULT '',
      serial_no TEXT NOT NULL DEFAULT '',
      location_shelf TEXT NOT NULL DEFAULT '',
      opening_stock_date TEXT NOT NULL DEFAULT '',
      godown_id INTEGER,
      image_data_url TEXT NOT NULL DEFAULT '',
      online_store_enabled INTEGER NOT NULL DEFAULT 0,
      online_store_description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS item_godown_stock (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      godown_id INTEGER NOT NULL REFERENCES godowns(id) ON DELETE CASCADE,
      qty REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS stock_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      godown_id INTEGER,
      godown_name TEXT NOT NULL DEFAULT 'Main Godown',
      adjustment_type TEXT NOT NULL DEFAULT 'ADD',
      qty REAL NOT NULL DEFAULT 0,
      price_per_unit REAL NOT NULL DEFAULT 0,
      date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      voucher_type TEXT NOT NULL,
      voucher_no TEXT NOT NULL,
      voucher_date TEXT NOT NULL,
      invoice_time TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL DEFAULT '',
      party_id INTEGER REFERENCES parties(id) ON DELETE SET NULL,
      party_name TEXT NOT NULL,
      party_phone TEXT NOT NULL DEFAULT '',
      party_gstin TEXT NOT NULL DEFAULT '',
      billing_address TEXT NOT NULL DEFAULT '',
      shipping_address TEXT NOT NULL DEFAULT '',
      place_of_supply_code TEXT NOT NULL DEFAULT '27',
      godown_id INTEGER,
      godown_name TEXT NOT NULL DEFAULT 'Main Godown',
      salesman_id INTEGER,
      salesman_name TEXT NOT NULL DEFAULT '',
      payment_mode TEXT NOT NULL DEFAULT 'CASH',
      subtotal REAL NOT NULL DEFAULT 0,
      total_discount REAL NOT NULL DEFAULT 0,
      invoice_discount_percent REAL NOT NULL DEFAULT 0,
      invoice_discount_amount REAL NOT NULL DEFAULT 0,
      total_cgst REAL NOT NULL DEFAULT 0,
      total_sgst REAL NOT NULL DEFAULT 0,
      total_igst REAL NOT NULL DEFAULT 0,
      total_cess REAL NOT NULL DEFAULT 0,
      round_off REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      cash_amount REAL NOT NULL DEFAULT 0,
      upi_amount REAL NOT NULL DEFAULT 0,
      card_amount REAL NOT NULL DEFAULT 0,
      bank_amount REAL NOT NULL DEFAULT 0,
      balance_due REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PAID',
      notes TEXT NOT NULL DEFAULT '',
      terms_and_conditions TEXT NOT NULL DEFAULT '',
      reference_no TEXT NOT NULL DEFAULT '',
      converted_from_id INTEGER,
      custom_columns_json TEXT NOT NULL DEFAULT '[]',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      created_by TEXT NOT NULL DEFAULT 'Admin',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS voucher_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_id INTEGER NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
      item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      hsn_sac TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL DEFAULT 'PCS',
      qty REAL NOT NULL DEFAULT 1,
      free_qty REAL NOT NULL DEFAULT 0,
      mrp REAL NOT NULL DEFAULT 0,
      rate REAL NOT NULL DEFAULT 0,
      discount_percent REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 0,
      cess_rate REAL NOT NULL DEFAULT 0,
      tax_inclusive INTEGER NOT NULL DEFAULT 0,
      taxable_amount REAL NOT NULL DEFAULT 0,
      cgst_amount REAL NOT NULL DEFAULT 0,
      sgst_amount REAL NOT NULL DEFAULT 0,
      igst_amount REAL NOT NULL DEFAULT 0,
      cess_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      batch_no TEXT NOT NULL DEFAULT '',
      expiry_date TEXT NOT NULL DEFAULT '',
      mfg_date TEXT NOT NULL DEFAULT '',
      size TEXT NOT NULL DEFAULT '',
      model_no TEXT NOT NULL DEFAULT '',
      serial_no TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      custom_values_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      entry_date TEXT NOT NULL,
      account_name TEXT NOT NULL,
      party_id INTEGER REFERENCES parties(id) ON DELETE SET NULL,
      voucher_id INTEGER REFERENCES vouchers(id) ON DELETE CASCADE,
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      narration TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      expense_no TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      category TEXT NOT NULL,
      party_name TEXT NOT NULL DEFAULT '',
      party_gstin TEXT NOT NULL DEFAULT '',
      payment_mode TEXT NOT NULL DEFAULT 'CASH',
      amount REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 0,
      gst_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      is_itc_eligible INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cash_drawer_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      opened_by TEXT NOT NULL,
      opened_at TEXT NOT NULL,
      opening_cash REAL NOT NULL DEFAULT 0,
      cash_sales REAL NOT NULL DEFAULT 0,
      cash_expenses REAL NOT NULL DEFAULT 0,
      expected_cash REAL NOT NULL DEFAULT 0,
      counted_cash REAL,
      discrepancy REAL,
      closed_at TEXT,
      status TEXT NOT NULL DEFAULT 'OPEN',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS bank_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      account_name TEXT NOT NULL,
      bank_name TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      ifsc TEXT NOT NULL DEFAULT '',
      upi_id TEXT NOT NULL DEFAULT '',
      opening_balance REAL NOT NULL DEFAULT 0,
      current_balance REAL NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cheques (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      direction TEXT NOT NULL DEFAULT 'RECEIVED',
      party_name TEXT NOT NULL,
      cheque_no TEXT NOT NULL,
      bank_name TEXT NOT NULL DEFAULT '',
      cheque_date TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS loan_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      lender_name TEXT NOT NULL,
      account_number TEXT NOT NULL DEFAULT '',
      principal_amount REAL NOT NULL DEFAULT 0,
      interest_rate REAL NOT NULL DEFAULT 0,
      emi_amount REAL NOT NULL DEFAULT 0,
      balance_remaining REAL NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS salesmen (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      commission_pct REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS loyalty_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      party_id INTEGER NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
      party_name TEXT NOT NULL,
      points_delta REAL NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_name TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recycle_bin (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      display_name TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      deleted_by TEXT NOT NULL DEFAULT 'Admin',
      deleted_at TEXT NOT NULL
    );
  `);

  // Safe column migrations for existing databases
  ensureColumn(sqlite, 'companies', 'logo_data_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'companies', 'settings_json', "TEXT NOT NULL DEFAULT '{}'");

  ensureColumn(sqlite, 'parties', 'loyalty_points', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'parties', 'status', "TEXT NOT NULL DEFAULT 'ACTIVE'");
  ensureColumn(sqlite, 'parties', 'reminder_days', 'INTEGER NOT NULL DEFAULT 7');
  ensureColumn(sqlite, 'parties', 'custom_field_1', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'parties', 'custom_field_2', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'parties', 'custom_field_3', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'parties', 'custom_field_4', "TEXT NOT NULL DEFAULT ''");

  ensureColumn(sqlite, 'items', 'min_wholesale_qty', 'REAL NOT NULL DEFAULT 1');
  ensureColumn(sqlite, 'items', 'mrp_discount_sale_pct', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'items', 'mrp_discount_wholesale_pct', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'items', 'sale_discount_value', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'items', 'sale_discount_type', "TEXT NOT NULL DEFAULT 'PERCENT'");
  ensureColumn(sqlite, 'items', 'mfg_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'items', 'size', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'items', 'model_no', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'items', 'serial_no', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'items', 'location_shelf', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'items', 'opening_stock_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'items', 'godown_id', 'INTEGER');
  ensureColumn(sqlite, 'items', 'image_data_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'items', 'online_store_enabled', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'items', 'online_store_description', "TEXT NOT NULL DEFAULT ''");

  ensureColumn(sqlite, 'vouchers', 'invoice_time', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'vouchers', 'party_phone', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'vouchers', 'billing_address', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'vouchers', 'shipping_address', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'vouchers', 'godown_id', 'INTEGER');
  ensureColumn(sqlite, 'vouchers', 'godown_name', "TEXT NOT NULL DEFAULT 'Main Godown'");
  ensureColumn(sqlite, 'vouchers', 'salesman_id', 'INTEGER');
  ensureColumn(sqlite, 'vouchers', 'salesman_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'vouchers', 'invoice_discount_percent', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'vouchers', 'invoice_discount_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'vouchers', 'terms_and_conditions', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'vouchers', 'custom_columns_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(sqlite, 'vouchers', 'attachments_json', "TEXT NOT NULL DEFAULT '[]'");

  ensureColumn(sqlite, 'voucher_items', 'free_qty', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'voucher_items', 'mrp', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(sqlite, 'voucher_items', 'batch_no', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'voucher_items', 'expiry_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'voucher_items', 'mfg_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'voucher_items', 'size', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'voucher_items', 'model_no', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'voucher_items', 'serial_no', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'voucher_items', 'description', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(sqlite, 'voucher_items', 'custom_values_json', "TEXT NOT NULL DEFAULT '{}'");

  dbInstance = createDrizzleNodeSqlite(sqlite, schema);
  seedDefaultData(dbInstance);

  // Ensure defaults (Main Godown, Units, Godown Stock mappings) for all companies
  const allCompanies = dbInstance.select().from(schema.companies).all();
  for (const c of allCompanies) {
    ensureCompanyDefaults(dbInstance, c.id);
  }

  return dbInstance;
}

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (!dbInstance) return initDatabase();
  return dbInstance;
}

export function getRawSqlite(): NodeSqliteDatabase {
  if (!sqlite) initDatabase();
  return sqlite!;
}

function seedDefaultData(db: BetterSQLite3Database<typeof schema>) {
  const [{ value }] = db.select({ value: count() }).from(schema.companies).all();
  if (value > 0) return;

  const now = new Date().toISOString();
  const [company] = db
    .insert(schema.companies)
    .values({
      name: 'NikiMart Retail & Wholesale',
      legalName: 'NikiMart Enterprises Pvt Ltd',
      gstin: '27AABCU9603R1ZM',
      pan: 'AABCU9603R',
      stateCode: '27',
      stateName: 'Maharashtra',
      address: '42 MG Road, Fort, Mumbai - 400001',
      phone: '+91 98200 11223',
      email: 'billing@nikimart.in',
      upiId: 'nikimart@upi',
      bankName: 'HDFC Bank',
      bankAccount: '50200048192011',
      bankIfsc: 'HDFC0000001',
      financialYearStart: '2026-04-01',
      financialYearEnd: '2027-03-31',
      invoicePrefix: 'NM',
      defaultTemplate: 'MODERN_A4',
      logoDataUrl: '',
      settingsJson: JSON.stringify(DEFAULT_FIRM_SETTINGS),
      isActive: true,
      createdAt: now
    })
    .returning()
    .all();

  db.insert(schema.staffUsers)
    .values([
      {
        companyId: company.id,
        name: 'Owner',
        username: 'owner',
        role: 'OWNER',
        pin: '1234',
        isActive: true,
        createdAt: now
      }
    ])
    .run();

  db.insert(schema.bankAccounts)
    .values({
      companyId: company.id,
      accountName: 'HDFC Current A/c',
      bankName: 'HDFC Bank',
      accountNumber: '50200048192011',
      ifsc: 'HDFC0000001',
      upiId: 'nikimart@upi',
      openingBalance: 125000,
      currentBalance: 125000,
      isDefault: true,
      createdAt: now
    })
    .run();

  db.insert(schema.parties)
    .values([
      {
        companyId: company.id,
        name: 'Cash Customer (Walk-in)',
        type: 'CUSTOMER',
        groupName: 'Retail',
        phone: '',
        email: '',
        gstin: '',
        stateCode: '27',
        billingAddress: 'Counter Sale',
        shippingAddress: 'Counter Sale',
        openingBalance: 0,
        creditLimit: 0,
        currentBalance: 0,
        createdAt: now
      },
      {
        companyId: company.id,
        name: 'Shree Ganesh Traders',
        type: 'CUSTOMER',
        groupName: 'Wholesale',
        phone: '9876543210',
        email: 'orders@ganeshtraders.in',
        gstin: '27AAACG1234F1Z5',
        stateCode: '27',
        billingAddress: '18 APMC Market, Vashi, Navi Mumbai',
        shippingAddress: '18 APMC Market, Vashi, Navi Mumbai',
        openingBalance: 14500,
        creditLimit: 100000,
        currentBalance: 14500,
        createdAt: now
      },
      {
        companyId: company.id,
        name: 'Metro FMCG Distributors',
        type: 'SUPPLIER',
        groupName: 'Distributors',
        phone: '9811122334',
        email: 'ap@metrofmcg.in',
        gstin: '29AABCM5678K1Z2',
        stateCode: '29',
        billingAddress: 'Peenya Industrial Area, Bengaluru',
        shippingAddress: 'Peenya Industrial Area, Bengaluru',
        openingBalance: -28000,
        creditLimit: 250000,
        currentBalance: -28000,
        createdAt: now
      }
    ])
    .run();

  db.insert(schema.items)
    .values([
      {
        companyId: company.id,
        name: 'Tata Sampann Toor Dal 1kg',
        type: 'PRODUCT',
        sku: 'GRO-101',
        barcode: '8904043901015',
        hsnSac: '0713',
        category: 'Groceries',
        baseUnit: 'PKT',
        secondaryUnit: 'BOX',
        conversionRate: 10,
        salePrice: 175,
        wholesalePrice: 162,
        purchasePrice: 145,
        mrp: 195,
        taxRate: 5,
        cessRate: 0,
        taxInclusive: true,
        stockQty: 84,
        minStockAlert: 15,
        batchNo: 'B26-11',
        expiryDate: '2027-06-30',
        createdAt: now
      },
      {
        companyId: company.id,
        name: 'Logitech MX Master 3S Mouse',
        type: 'PRODUCT',
        sku: 'ELC-204',
        barcode: '097855177391',
        hsnSac: '8471',
        category: 'Electronics',
        baseUnit: 'PCS',
        secondaryUnit: '',
        conversionRate: 1,
        salePrice: 8995,
        wholesalePrice: 8400,
        purchasePrice: 7600,
        mrp: 10995,
        taxRate: 18,
        cessRate: 0,
        taxInclusive: false,
        stockQty: 12,
        minStockAlert: 3,
        batchNo: '',
        expiryDate: '',
        createdAt: now
      },
      {
        companyId: company.id,
        name: 'A4 JK Copier Paper (500 Sheets)',
        type: 'PRODUCT',
        sku: 'STN-055',
        barcode: '8901765001122',
        hsnSac: '4802',
        category: 'Stationery',
        baseUnit: 'REAM',
        secondaryUnit: 'BOX',
        conversionRate: 5,
        salePrice: 280,
        wholesalePrice: 255,
        purchasePrice: 225,
        mrp: 320,
        taxRate: 12,
        cessRate: 0,
        taxInclusive: false,
        stockQty: 4,
        minStockAlert: 10,
        batchNo: '',
        expiryDate: '',
        createdAt: now
      },
      {
        companyId: company.id,
        name: 'GST Accounting & Filing Service',
        type: 'SERVICE',
        sku: 'SRV-001',
        barcode: '',
        hsnSac: '9982',
        category: 'Services',
        baseUnit: 'NOS',
        secondaryUnit: '',
        conversionRate: 1,
        salePrice: 1500,
        wholesalePrice: 1500,
        purchasePrice: 0,
        mrp: 1500,
        taxRate: 18,
        cessRate: 0,
        taxInclusive: false,
        stockQty: 0,
        minStockAlert: 0,
        batchNo: '',
        expiryDate: '',
        createdAt: now
      }
    ])
    .run();
}
