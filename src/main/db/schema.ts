import { sqliteTable, integer, text, real } from 'drizzle-orm/sqlite-core';

export const companies = sqliteTable('companies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  legalName: text('legal_name').notNull().default(''),
  gstin: text('gstin').notNull().default(''),
  pan: text('pan').notNull().default(''),
  stateCode: text('state_code').notNull().default('27'),
  stateName: text('state_name').notNull().default('Maharashtra'),
  address: text('address').notNull().default(''),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  upiId: text('upi_id').notNull().default(''),
  bankName: text('bank_name').notNull().default(''),
  bankAccount: text('bank_account').notNull().default(''),
  bankIfsc: text('bank_ifsc').notNull().default(''),
  financialYearStart: text('financial_year_start').notNull().default('2026-04-01'),
  financialYearEnd: text('financial_year_end').notNull().default('2027-03-31'),
  invoicePrefix: text('invoice_prefix').notNull().default('INV'),
  defaultTemplate: text('default_template').notNull().default('MODERN_A4'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull()
});

export const staffUsers = sqliteTable('staff_users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  username: text('username').notNull(),
  role: text('role').notNull().default('CASHIER'), // ADMIN | CASHIER | ACCOUNTANT
  pin: text('pin').notNull().default('1234'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull()
});

export const parties = sqliteTable('parties', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  type: text('type').notNull().default('CUSTOMER'), // CUSTOMER | SUPPLIER | BOTH
  groupName: text('group_name').notNull().default('General'),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  gstin: text('gstin').notNull().default(''),
  stateCode: text('state_code').notNull().default('27'),
  billingAddress: text('billing_address').notNull().default(''),
  shippingAddress: text('shipping_address').notNull().default(''),
  openingBalance: real('opening_balance').notNull().default(0),
  creditLimit: real('credit_limit').notNull().default(0),
  currentBalance: real('current_balance').notNull().default(0), // +ve receivable, -ve payable
  createdAt: text('created_at').notNull()
});

export const items = sqliteTable('items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  type: text('type').notNull().default('PRODUCT'), // PRODUCT | SERVICE
  sku: text('sku').notNull().default(''),
  barcode: text('barcode').notNull().default(''),
  hsnSac: text('hsn_sac').notNull().default(''),
  category: text('category').notNull().default('General'),
  baseUnit: text('base_unit').notNull().default('PCS'),
  secondaryUnit: text('secondary_unit').notNull().default(''),
  conversionRate: real('conversion_rate').notNull().default(1),
  salePrice: real('sale_price').notNull().default(0),
  wholesalePrice: real('wholesale_price').notNull().default(0),
  purchasePrice: real('purchase_price').notNull().default(0),
  mrp: real('mrp').notNull().default(0),
  taxRate: real('tax_rate').notNull().default(18),
  cessRate: real('cess_rate').notNull().default(0),
  taxInclusive: integer('tax_inclusive', { mode: 'boolean' }).notNull().default(false),
  stockQty: real('stock_qty').notNull().default(0),
  minStockAlert: real('min_stock_alert').notNull().default(5),
  batchNo: text('batch_no').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  createdAt: text('created_at').notNull()
});

export const vouchers = sqliteTable('vouchers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  voucherType: text('voucher_type').notNull(),
  voucherNo: text('voucher_no').notNull(),
  voucherDate: text('voucher_date').notNull(),
  dueDate: text('due_date').notNull().default(''),
  partyId: integer('party_id').references(() => parties.id, { onDelete: 'set null' }),
  partyName: text('party_name').notNull(),
  partyGstin: text('party_gstin').notNull().default(''),
  placeOfSupplyCode: text('place_of_supply_code').notNull().default('27'),
  paymentMode: text('payment_mode').notNull().default('CASH'),
  subtotal: real('subtotal').notNull().default(0),
  totalDiscount: real('total_discount').notNull().default(0),
  totalCgst: real('total_cgst').notNull().default(0),
  totalSgst: real('total_sgst').notNull().default(0),
  totalIgst: real('total_igst').notNull().default(0),
  totalCess: real('total_cess').notNull().default(0),
  roundOff: real('round_off').notNull().default(0),
  grandTotal: real('grand_total').notNull().default(0),
  paidAmount: real('paid_amount').notNull().default(0),
  cashAmount: real('cash_amount').notNull().default(0),
  upiAmount: real('upi_amount').notNull().default(0),
  cardAmount: real('card_amount').notNull().default(0),
  bankAmount: real('bank_amount').notNull().default(0),
  balanceDue: real('balance_due').notNull().default(0),
  status: text('status').notNull().default('PAID'),
  notes: text('notes').notNull().default(''),
  referenceNo: text('reference_no').notNull().default(''),
  convertedFromId: integer('converted_from_id'),
  createdBy: text('created_by').notNull().default('Admin'),
  createdAt: text('created_at').notNull()
});

export const voucherItems = sqliteTable('voucher_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  voucherId: integer('voucher_id')
    .notNull()
    .references(() => vouchers.id, { onDelete: 'cascade' }),
  itemId: integer('item_id').references(() => items.id, { onDelete: 'set null' }),
  itemName: text('item_name').notNull(),
  hsnSac: text('hsn_sac').notNull().default(''),
  unit: text('unit').notNull().default('PCS'),
  qty: real('qty').notNull().default(1),
  rate: real('rate').notNull().default(0),
  discountPercent: real('discount_percent').notNull().default(0),
  discountAmount: real('discount_amount').notNull().default(0),
  taxRate: real('tax_rate').notNull().default(0),
  cessRate: real('cess_rate').notNull().default(0),
  taxInclusive: integer('tax_inclusive', { mode: 'boolean' }).notNull().default(false),
  taxableAmount: real('taxable_amount').notNull().default(0),
  cgstAmount: real('cgst_amount').notNull().default(0),
  sgstAmount: real('sgst_amount').notNull().default(0),
  igstAmount: real('igst_amount').notNull().default(0),
  cessAmount: real('cess_amount').notNull().default(0),
  lineTotal: real('line_total').notNull().default(0)
});

export const ledgerEntries = sqliteTable('ledger_entries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  entryDate: text('entry_date').notNull(),
  accountName: text('account_name').notNull(),
  partyId: integer('party_id').references(() => parties.id, { onDelete: 'set null' }),
  voucherId: integer('voucher_id').references(() => vouchers.id, { onDelete: 'cascade' }),
  debit: real('debit').notNull().default(0),
  credit: real('credit').notNull().default(0),
  narration: text('narration').notNull().default(''),
  createdAt: text('created_at').notNull()
});

export const expenses = sqliteTable('expenses', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  expenseNo: text('expense_no').notNull(),
  expenseDate: text('expense_date').notNull(),
  category: text('category').notNull(),
  partyName: text('party_name').notNull().default(''),
  partyGstin: text('party_gstin').notNull().default(''),
  paymentMode: text('payment_mode').notNull().default('CASH'),
  amount: real('amount').notNull().default(0),
  gstRate: real('gst_rate').notNull().default(0),
  gstAmount: real('gst_amount').notNull().default(0),
  totalAmount: real('total_amount').notNull().default(0),
  isItcEligible: integer('is_itc_eligible', { mode: 'boolean' }).notNull().default(false),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull()
});

export const cashDrawerSessions = sqliteTable('cash_drawer_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  openedBy: text('opened_by').notNull(),
  openedAt: text('opened_at').notNull(),
  openingCash: real('opening_cash').notNull().default(0),
  cashSales: real('cash_sales').notNull().default(0),
  cashExpenses: real('cash_expenses').notNull().default(0),
  expectedCash: real('expected_cash').notNull().default(0),
  countedCash: real('counted_cash'),
  discrepancy: real('discrepancy'),
  closedAt: text('closed_at'),
  status: text('status').notNull().default('OPEN'),
  notes: text('notes').notNull().default('')
});
