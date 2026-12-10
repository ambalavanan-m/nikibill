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
  logoDataUrl: text('logo_data_url').notNull().default(''),
  settingsJson: text('settings_json').notNull().default('{}'),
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
  currentBalance: real('current_balance').notNull().default(0),
  loyaltyPoints: real('loyalty_points').notNull().default(0),
  status: text('status').notNull().default('ACTIVE'),
  reminderDays: integer('reminder_days').notNull().default(7),
  customField1: text('custom_field_1').notNull().default(''),
  customField2: text('custom_field_2').notNull().default(''),
  customField3: text('custom_field_3').notNull().default(''),
  customField4: text('custom_field_4').notNull().default(''),
  createdAt: text('created_at').notNull()
});

export const godowns = sqliteTable('godowns', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  code: text('code').notNull().default('MAIN'),
  address: text('address').notNull().default(''),
  isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull()
});

export const itemCategories = sqliteTable('item_categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull()
});

export const itemUnits = sqliteTable('item_units', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  shortCode: text('short_code').notNull()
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
  minWholesaleQty: real('min_wholesale_qty').notNull().default(1),
  purchasePrice: real('purchase_price').notNull().default(0),
  mrp: real('mrp').notNull().default(0),
  mrpDiscountSalePct: real('mrp_discount_sale_pct').notNull().default(0),
  mrpDiscountWholesalePct: real('mrp_discount_wholesale_pct').notNull().default(0),
  saleDiscountValue: real('sale_discount_value').notNull().default(0),
  saleDiscountType: text('sale_discount_type').notNull().default('PERCENT'),
  taxRate: real('tax_rate').notNull().default(18),
  cessRate: real('cess_rate').notNull().default(0),
  taxInclusive: integer('tax_inclusive', { mode: 'boolean' }).notNull().default(false),
  stockQty: real('stock_qty').notNull().default(0),
  minStockAlert: real('min_stock_alert').notNull().default(5),
  batchNo: text('batch_no').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  mfgDate: text('mfg_date').notNull().default(''),
  size: text('size').notNull().default(''),
  modelNo: text('model_no').notNull().default(''),
  serialNo: text('serial_no').notNull().default(''),
  locationShelf: text('location_shelf').notNull().default(''),
  openingStockDate: text('opening_stock_date').notNull().default(''),
  godownId: integer('godown_id'),
  imageDataUrl: text('image_data_url').notNull().default(''),
  onlineStoreEnabled: integer('online_store_enabled', { mode: 'boolean' }).notNull().default(false),
  onlineStoreDescription: text('online_store_description').notNull().default(''),
  createdAt: text('created_at').notNull()
});

export const itemGodownStock = sqliteTable('item_godown_stock', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  itemId: integer('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),
  godownId: integer('godown_id')
    .notNull()
    .references(() => godowns.id, { onDelete: 'cascade' }),
  qty: real('qty').notNull().default(0)
});

export const stockAdjustments = sqliteTable('stock_adjustments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  itemId: integer('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),
  godownId: integer('godown_id'),
  godownName: text('godown_name').notNull().default('Main Godown'),
  adjustmentType: text('adjustment_type').notNull().default('ADD'), // ADD | REDUCE | TRANSFER
  qty: real('qty').notNull().default(0),
  pricePerUnit: real('price_per_unit').notNull().default(0),
  date: text('date').notNull(),
  notes: text('notes').notNull().default(''),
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
  invoiceTime: text('invoice_time').notNull().default(''),
  dueDate: text('due_date').notNull().default(''),
  partyId: integer('party_id').references(() => parties.id, { onDelete: 'set null' }),
  partyName: text('party_name').notNull(),
  partyPhone: text('party_phone').notNull().default(''),
  partyGstin: text('party_gstin').notNull().default(''),
  billingAddress: text('billing_address').notNull().default(''),
  shippingAddress: text('shipping_address').notNull().default(''),
  placeOfSupplyCode: text('place_of_supply_code').notNull().default('27'),
  godownId: integer('godown_id'),
  godownName: text('godown_name').notNull().default('Main Godown'),
  salesmanId: integer('salesman_id'),
  salesmanName: text('salesman_name').notNull().default(''),
  paymentMode: text('payment_mode').notNull().default('CASH'),
  subtotal: real('subtotal').notNull().default(0),
  totalDiscount: real('total_discount').notNull().default(0),
  invoiceDiscountPercent: real('invoice_discount_percent').notNull().default(0),
  invoiceDiscountAmount: real('invoice_discount_amount').notNull().default(0),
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
  termsAndConditions: text('terms_and_conditions').notNull().default(''),
  referenceNo: text('reference_no').notNull().default(''),
  convertedFromId: integer('converted_from_id'),
  customColumnsJson: text('custom_columns_json').notNull().default('[]'),
  attachmentsJson: text('attachments_json').notNull().default('[]'),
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
  freeQty: real('free_qty').notNull().default(0),
  mrp: real('mrp').notNull().default(0),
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
  lineTotal: real('line_total').notNull().default(0),
  batchNo: text('batch_no').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  mfgDate: text('mfg_date').notNull().default(''),
  size: text('size').notNull().default(''),
  modelNo: text('model_no').notNull().default(''),
  serialNo: text('serial_no').notNull().default(''),
  description: text('description').notNull().default(''),
  customValuesJson: text('custom_values_json').notNull().default('{}')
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

export const bankAccounts = sqliteTable('bank_accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  accountName: text('account_name').notNull(),
  bankName: text('bank_name').notNull().default(''),
  accountNumber: text('account_number').notNull().default(''),
  ifsc: text('ifsc').notNull().default(''),
  upiId: text('upi_id').notNull().default(''),
  openingBalance: real('opening_balance').notNull().default(0),
  currentBalance: real('current_balance').notNull().default(0),
  isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull()
});

export const cheques = sqliteTable('cheques', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  direction: text('direction').notNull().default('RECEIVED'), // RECEIVED | ISSUED
  partyName: text('party_name').notNull(),
  chequeNo: text('cheque_no').notNull(),
  bankName: text('bank_name').notNull().default(''),
  chequeDate: text('cheque_date').notNull(),
  amount: real('amount').notNull().default(0),
  status: text('status').notNull().default('PENDING'), // PENDING | CLEARED | BOUNCED
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull()
});

export const loanAccounts = sqliteTable('loan_accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  lenderName: text('lender_name').notNull(),
  accountNumber: text('account_number').notNull().default(''),
  principalAmount: real('principal_amount').notNull().default(0),
  interestRate: real('interest_rate').notNull().default(0),
  emiAmount: real('emi_amount').notNull().default(0),
  balanceRemaining: real('balance_remaining').notNull().default(0),
  startDate: text('start_date').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull()
});

export const salesmen = sqliteTable('salesmen', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  commissionPct: real('commission_pct').notNull().default(0),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull()
});

export const loyaltyTransactions = sqliteTable('loyalty_transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  partyId: integer('party_id')
    .notNull()
    .references(() => parties.id, { onDelete: 'cascade' }),
  partyName: text('party_name').notNull(),
  pointsDelta: real('points_delta').notNull().default(0),
  reason: text('reason').notNull().default(''),
  date: text('date').notNull(),
  createdAt: text('created_at').notNull()
});

export const auditLogs = sqliteTable('audit_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityName: text('entity_name').notNull(),
  details: text('details').notNull().default(''),
  createdAt: text('created_at').notNull()
});

export const recycleBin = sqliteTable('recycle_bin', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  companyId: integer('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  entityType: text('entity_type').notNull(), // ITEM | PARTY | VOUCHER | EXPENSE
  entityId: integer('entity_id').notNull(),
  displayName: text('display_name').notNull(),
  payloadJson: text('payload_json').notNull(),
  deletedBy: text('deleted_by').notNull().default('Admin'),
  deletedAt: text('deleted_at').notNull()
});
