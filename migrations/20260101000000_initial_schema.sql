-- ===================================================================
-- NikiBill Database Schema - Production Migration
-- SQLite with WAL mode, foreign keys enabled
-- ===================================================================

PRAGMA foreign_keys = ON;

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 2. CATEGORIES
CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    hsn_code TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

-- 3. PRODUCTS
-- product_type: 'simple', 'variant', 'meter', 'quantity'
CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT UNIQUE NOT NULL,
    barcode TEXT,
    category_id TEXT NOT NULL,
    brand TEXT,
    product_type TEXT NOT NULL DEFAULT 'simple',
    unit TEXT NOT NULL DEFAULT 'PCS',
    purchase_price REAL NOT NULL DEFAULT 0.0,
    selling_price REAL NOT NULL DEFAULT 0.0,
    mrp REAL NOT NULL DEFAULT 0.0,
    gst_rate REAL NOT NULL DEFAULT 5.0,
    hsn_code TEXT NOT NULL DEFAULT '6203',
    current_stock REAL NOT NULL DEFAULT 0.0,
    min_stock REAL NOT NULL DEFAULT 5.0,
    description TEXT,
    image_url TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE RESTRICT
);

-- 4. PRODUCT_VARIANTS
CREATE TABLE IF NOT EXISTS product_variants (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    sku TEXT UNIQUE NOT NULL,
    barcode TEXT,
    size TEXT,
    color TEXT,
    pattern TEXT,
    purchase_price REAL NOT NULL DEFAULT 0.0,
    selling_price REAL NOT NULL DEFAULT 0.0,
    mrp REAL NOT NULL DEFAULT 0.0,
    current_stock REAL NOT NULL DEFAULT 0.0,
    min_stock REAL NOT NULL DEFAULT 2.0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 5. INVENTORY_BALANCES
CREATE TABLE IF NOT EXISTS inventory_balances (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    variant_id TEXT,
    current_stock REAL NOT NULL DEFAULT 0.0,
    reserved_stock REAL NOT NULL DEFAULT 0.0,
    last_updated TEXT NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY(variant_id) REFERENCES product_variants(id) ON DELETE CASCADE
);

-- 6. STOCK_MOVEMENTS
-- movement_type: 'initial', 'purchase', 'sale', 'sale_return', 'adjustment_add', 'adjustment_sub', 'damage'
CREATE TABLE IF NOT EXISTS stock_movements (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    variant_id TEXT,
    movement_type TEXT NOT NULL,
    quantity REAL NOT NULL,
    balance_after REAL NOT NULL,
    unit_price REAL NOT NULL DEFAULT 0.0,
    reference_type TEXT,
    reference_id TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE RESTRICT,
    FOREIGN KEY(variant_id) REFERENCES product_variants(id) ON DELETE SET NULL
);

-- 7. CUSTOMERS
CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    city TEXT,
    state TEXT NOT NULL DEFAULT 'Tamil Nadu',
    state_code TEXT NOT NULL DEFAULT '33',
    gstin TEXT,
    opening_balance REAL NOT NULL DEFAULT 0.0,
    current_balance REAL NOT NULL DEFAULT 0.0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

-- 8. SUPPLIERS
CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    address TEXT,
    city TEXT,
    state TEXT NOT NULL DEFAULT 'Tamil Nadu',
    state_code TEXT NOT NULL DEFAULT '33',
    gstin TEXT,
    opening_balance REAL NOT NULL DEFAULT 0.0,
    current_balance REAL NOT NULL DEFAULT 0.0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

-- 9. TAX_RATES
CREATE TABLE IF NOT EXISTS tax_rates (
    id TEXT PRIMARY KEY,
    rate_percent REAL NOT NULL UNIQUE,
    name TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
);

-- 10. INVOICES
CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT UNIQUE NOT NULL,
    invoice_date TEXT NOT NULL,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    customer_phone TEXT,
    customer_gstin TEXT,
    customer_state TEXT NOT NULL DEFAULT 'Tamil Nadu',
    customer_state_code TEXT NOT NULL DEFAULT '33',
    place_of_supply TEXT NOT NULL DEFAULT 'Tamil Nadu',
    subtotal REAL NOT NULL DEFAULT 0.0,
    discount_amount REAL NOT NULL DEFAULT 0.0,
    taxable_amount REAL NOT NULL DEFAULT 0.0,
    cgst_amount REAL NOT NULL DEFAULT 0.0,
    sgst_amount REAL NOT NULL DEFAULT 0.0,
    igst_amount REAL NOT NULL DEFAULT 0.0,
    round_off REAL NOT NULL DEFAULT 0.0,
    grand_total REAL NOT NULL DEFAULT 0.0,
    paid_amount REAL NOT NULL DEFAULT 0.0,
    balance_amount REAL NOT NULL DEFAULT 0.0,
    payment_status TEXT NOT NULL DEFAULT 'paid', -- 'paid', 'partial', 'unpaid'
    payment_mode TEXT NOT NULL DEFAULT 'cash', -- 'cash', 'upi', 'card', 'split', 'credit'
    notes TEXT,
    is_returned INTEGER NOT NULL DEFAULT 0,
    created_by TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE SET NULL
);

-- 11. INVOICE_ITEMS
CREATE TABLE IF NOT EXISTS invoice_items (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    variant_id TEXT,
    item_name TEXT NOT NULL,
    product_code TEXT NOT NULL,
    sku TEXT,
    hsn_code TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'PCS',
    unit_price REAL NOT NULL,
    discount_amount REAL NOT NULL DEFAULT 0.0,
    taxable_amount REAL NOT NULL,
    gst_rate REAL NOT NULL,
    cgst_amount REAL NOT NULL DEFAULT 0.0,
    sgst_amount REAL NOT NULL DEFAULT 0.0,
    igst_amount REAL NOT NULL DEFAULT 0.0,
    total_amount REAL NOT NULL,
    FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE RESTRICT,
    FOREIGN KEY(variant_id) REFERENCES product_variants(id) ON DELETE SET NULL
);

-- 12. INVOICE_PAYMENTS
CREATE TABLE IF NOT EXISTS invoice_payments (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL,
    payment_mode TEXT NOT NULL,
    amount REAL NOT NULL,
    reference_no TEXT,
    payment_date TEXT NOT NULL,
    notes TEXT,
    FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

-- 13. PURCHASES
CREATE TABLE IF NOT EXISTS purchases (
    id TEXT PRIMARY KEY,
    purchase_number TEXT UNIQUE NOT NULL,
    invoice_number TEXT,
    purchase_date TEXT NOT NULL,
    supplier_id TEXT NOT NULL,
    supplier_name TEXT NOT NULL,
    supplier_gstin TEXT,
    subtotal REAL NOT NULL DEFAULT 0.0,
    discount_amount REAL NOT NULL DEFAULT 0.0,
    taxable_amount REAL NOT NULL DEFAULT 0.0,
    cgst_amount REAL NOT NULL DEFAULT 0.0,
    sgst_amount REAL NOT NULL DEFAULT 0.0,
    igst_amount REAL NOT NULL DEFAULT 0.0,
    grand_total REAL NOT NULL DEFAULT 0.0,
    paid_amount REAL NOT NULL DEFAULT 0.0,
    balance_amount REAL NOT NULL DEFAULT 0.0,
    payment_status TEXT NOT NULL DEFAULT 'paid',
    notes TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT
);

-- 14. PURCHASE_ITEMS
CREATE TABLE IF NOT EXISTS purchase_items (
    id TEXT PRIMARY KEY,
    purchase_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    variant_id TEXT,
    item_name TEXT NOT NULL,
    hsn_code TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'PCS',
    unit_price REAL NOT NULL,
    taxable_amount REAL NOT NULL,
    gst_rate REAL NOT NULL,
    cgst_amount REAL NOT NULL DEFAULT 0.0,
    sgst_amount REAL NOT NULL DEFAULT 0.0,
    igst_amount REAL NOT NULL DEFAULT 0.0,
    total_amount REAL NOT NULL,
    FOREIGN KEY(purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE RESTRICT,
    FOREIGN KEY(variant_id) REFERENCES product_variants(id) ON DELETE SET NULL
);

-- 15. PURCHASE_PAYMENTS
CREATE TABLE IF NOT EXISTS purchase_payments (
    id TEXT PRIMARY KEY,
    purchase_id TEXT NOT NULL,
    payment_mode TEXT NOT NULL,
    amount REAL NOT NULL,
    reference_no TEXT,
    payment_date TEXT NOT NULL,
    notes TEXT,
    FOREIGN KEY(purchase_id) REFERENCES purchases(id) ON DELETE CASCADE
);

-- 16. RETURNS
CREATE TABLE IF NOT EXISTS returns (
    id TEXT PRIMARY KEY,
    return_number TEXT UNIQUE NOT NULL,
    invoice_id TEXT NOT NULL,
    return_date TEXT NOT NULL,
    customer_id TEXT,
    subtotal REAL NOT NULL DEFAULT 0.0,
    cgst_amount REAL NOT NULL DEFAULT 0.0,
    sgst_amount REAL NOT NULL DEFAULT 0.0,
    igst_amount REAL NOT NULL DEFAULT 0.0,
    grand_total REAL NOT NULL DEFAULT 0.0,
    refund_amount REAL NOT NULL DEFAULT 0.0,
    refund_mode TEXT NOT NULL DEFAULT 'cash',
    reason TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE RESTRICT,
    FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE SET NULL
);

-- 17. RETURN_ITEMS
CREATE TABLE IF NOT EXISTS return_items (
    id TEXT PRIMARY KEY,
    return_id TEXT NOT NULL,
    invoice_item_id TEXT,
    product_id TEXT NOT NULL,
    variant_id TEXT,
    item_name TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit_price REAL NOT NULL,
    gst_rate REAL NOT NULL,
    total_amount REAL NOT NULL,
    condition TEXT NOT NULL DEFAULT 'good',
    restock_status INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY(return_id) REFERENCES returns(id) ON DELETE CASCADE,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE RESTRICT,
    FOREIGN KEY(variant_id) REFERENCES product_variants(id) ON DELETE SET NULL
);

-- 18. EXPENSES
CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    expense_date TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    amount REAL NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'cash',
    receipt_reference TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
);

-- 19. CUSTOMER_PAYMENTS
CREATE TABLE IF NOT EXISTS customer_payments (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    payment_date TEXT NOT NULL,
    amount REAL NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'cash',
    reference_no TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE RESTRICT
);

-- 20. SUPPLIER_PAYMENTS
CREATE TABLE IF NOT EXISTS supplier_payments (
    id TEXT PRIMARY KEY,
    supplier_id TEXT NOT NULL,
    payment_date TEXT NOT NULL,
    amount REAL NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'cash',
    reference_no TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT
);

-- 21. SETTINGS
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 22. SHOP_PROFILE
CREATE TABLE IF NOT EXISTS shop_profile (
    id TEXT PRIMARY KEY,
    shop_name TEXT NOT NULL,
    tagline TEXT,
    proprietor_name TEXT,
    phone TEXT NOT NULL,
    alternate_phone TEXT,
    email TEXT,
    address_line1 TEXT NOT NULL,
    address_line2 TEXT,
    city TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'Tamil Nadu',
    state_code TEXT NOT NULL DEFAULT '33',
    pincode TEXT NOT NULL,
    gstin TEXT,
    pan TEXT,
    bank_name TEXT,
    bank_account_no TEXT,
    bank_ifsc TEXT,
    bank_branch TEXT,
    upi_id TEXT,
    invoice_footer_note TEXT,
    terms_conditions TEXT,
    updated_at TEXT NOT NULL
);

-- 23. PRINTER_SETTINGS
CREATE TABLE IF NOT EXISTS printer_settings (
    id TEXT PRIMARY KEY,
    printer_type TEXT NOT NULL DEFAULT 'thermal_80mm', -- 'thermal_80mm', 'a4_laser'
    selected_printer TEXT,
    auto_print INTEGER NOT NULL DEFAULT 1,
    paper_width INTEGER NOT NULL DEFAULT 80,
    print_copies INTEGER NOT NULL DEFAULT 1,
    show_preview INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
);

-- 24. INVOICE_SEQUENCES
CREATE TABLE IF NOT EXISTS invoice_sequences (
    fiscal_year TEXT PRIMARY KEY,
    current_number INTEGER NOT NULL DEFAULT 0,
    prefix TEXT NOT NULL DEFAULT 'NB'
);

-- 25. BACKUP_HISTORY
CREATE TABLE IF NOT EXISTS backup_history (
    id TEXT PRIMARY KEY,
    backup_path TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    backup_type TEXT NOT NULL DEFAULT 'manual', -- 'manual', 'automatic'
    status TEXT NOT NULL DEFAULT 'success',
    notes TEXT,
    created_at TEXT NOT NULL
);

-- 26. AUDIT_LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    details TEXT,
    ip_or_machine TEXT,
    created_at TEXT NOT NULL
);

-- ===================================================================
-- INDEXES FOR MAXIMUM QUERY PERFORMANCE
-- ===================================================================

CREATE INDEX IF NOT EXISTS idx_products_code ON products(code);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_type ON products(product_type);
CREATE INDEX IF NOT EXISTS idx_variants_sku ON product_variants(sku);
CREATE INDEX IF NOT EXISTS idx_variants_barcode ON product_variants(barcode);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_product ON inventory_balances(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_variant ON inventory_balances(variant_id);
CREATE INDEX IF NOT EXISTS idx_movements_product ON stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_movements_date ON stock_movements(created_at);
CREATE INDEX IF NOT EXISTS idx_invoices_number ON invoices(invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_product ON invoice_items(product_id);
CREATE INDEX IF NOT EXISTS idx_purchases_number ON purchases(purchase_number);
CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(purchase_date);
CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
CREATE INDEX IF NOT EXISTS idx_returns_invoice ON returns(invoice_id);

-- ===================================================================
-- SEED DEFAULT TAX RATES & DEFAULT SHOP DATA
-- ===================================================================

INSERT OR IGNORE INTO tax_rates (id, rate_percent, name, is_default, is_active) VALUES
('tr_0', 0.0, 'GST 0% (Exempted)', 0, 1),
('tr_5', 5.0, 'GST 5% (Fabrics & Apparels < ₹1000)', 1, 1),
('tr_12', 12.0, 'GST 12% (Apparels > ₹1000)', 0, 1),
('tr_18', 18.0, 'GST 18% (Synthetic / Ready-to-wear)', 0, 1),
('tr_28', 28.0, 'GST 28% (Luxury items)', 0, 1);

INSERT OR IGNORE INTO shop_profile (
    id, shop_name, tagline, proprietor_name, phone, alternate_phone, email,
    address_line1, address_line2, city, state, state_code, pincode,
    gstin, pan, bank_name, bank_account_no, bank_ifsc, bank_branch, upi_id,
    invoice_footer_note, terms_conditions, updated_at
) VALUES (
    'default',
    'Niki Textiles & Readymades',
    'Premium Wholesale & Retail Clothing',
    'Shop Owner',
    '9876543210',
    '044-24567890',
    'contact@nikitextiles.com',
    '124, Bazaar Street',
    'Near Clock Tower, Main Market',
    'Chennai',
    'Tamil Nadu',
    '33',
    '600001',
    '33AAAAA0000A1Z5',
    'AAAAA0000A',
    'State Bank of India',
    '123456789012',
    'SBIN0001234',
    'Commercial Branch',
    'nikitextiles@upi',
    'Thank you for shopping with us! Visit again.',
    '1. Goods once sold can be exchanged within 7 days with invoice.\n2. No cash refunds.\n3. Meter materials cut from thaan cannot be returned.\n4. Disputes subject to local jurisdiction.',
    '2026-10-31 00:00:00'
);

INSERT OR IGNORE INTO printer_settings (
    id, printer_type, selected_printer, auto_print, paper_width, print_copies, show_preview, updated_at
) VALUES (
    'default', 'thermal_80mm', 'Default Thermal Printer', 1, 80, 1, 1, '2026-10-31 00:00:00'
);

INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES
('app_currency', 'INR', '2026-10-31 00:00:00'),
('default_tax_inclusive', 'false', '2026-10-31 00:00:00'),
('barcode_scanner_auto_add', 'true', '2026-10-31 00:00:00'),
('round_off_invoice', 'true', '2026-10-31 00:00:00'),
('allow_negative_stock', 'false', '2026-10-31 00:00:00'),
('invoice_prefix', 'NB', '2026-10-31 00:00:00');
