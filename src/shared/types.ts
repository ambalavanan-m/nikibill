export type StaffRole = 'OWNER';

export interface KeyboardShortcutsConfig {
  newSale: string;
  save: string;
  saveAndPrint: string;
  quickSearch: string;
  navDashboard: string;
  navBilling: string;
  navItems: string;
  navParties: string;
  navExpenses: string;
  navReports: string;
  navSettings: string;
}

export const DEFAULT_KEYBOARD_SHORTCUTS: KeyboardShortcutsConfig = {
  newSale: 'Alt+N',
  save: 'Ctrl+S',
  saveAndPrint: 'Ctrl+P',
  quickSearch: 'Ctrl+K',
  navDashboard: 'Alt+1',
  navBilling: 'Alt+2',
  navItems: 'Alt+3',
  navParties: 'Alt+4',
  navExpenses: 'Alt+5',
  navReports: 'Alt+6',
  navSettings: 'Alt+9'
};

export interface StorageLocations {
  dataDir: string;
  dbPath: string;
  backupDir: string;
}

export type AstryxThemeName =
  | 'neutral'
  | 'daily'
  | 'butter'
  | 'chocolate'
  | 'matcha'
  | 'stone';

export type ColorSchemeMode = 'system' | 'light' | 'dark';

export type VoucherType =
  | 'SALE_INVOICE'
  | 'BILL_OF_SUPPLY'
  | 'POS_BILL'
  | 'ESTIMATE'
  | 'PROFORMA'
  | 'DELIVERY_CHALLAN'
  | 'SALE_ORDER'
  | 'SALE_RETURN'
  | 'PAYMENT_IN'
  | 'PURCHASE_BILL'
  | 'PURCHASE_ORDER'
  | 'PURCHASE_RETURN'
  | 'PAYMENT_OUT';

export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'BANK' | 'CREDIT' | 'SPLIT';
export type PartyType = 'CUSTOMER' | 'SUPPLIER' | 'BOTH';
export type ItemType = 'PRODUCT' | 'SERVICE';
export type TaxMode = 'EXCLUSIVE' | 'INCLUSIVE';

export type InvoiceTemplate =
  | 'CLASSIC_A4'
  | 'MODERN_A4'
  | 'TALLY_A5'
  | 'THERMAL_80MM'
  | 'THERMAL_58MM';

export interface CustomPartyFieldConfig {
  label: string;
  showInPrint: boolean;
}

export interface FirmSettings {
  // General
  enablePasscode: boolean;
  passcode: string;
  currencySymbol: string;
  decimalPlaces: 0 | 2;
  showGstin: boolean;
  stopSaleOnNegativeStock: boolean;
  blockNewItemsPartiesFromTxn: boolean;
  multiFirmEnabled: boolean;
  autoBackupEnabled: boolean;
  autoBackupDays: number;
  lastAutoBackupAt: string;
  auditTrailEnabled: boolean;
  enableEstimate: boolean;
  enableProforma: boolean;
  enableOrders: boolean;
  enableOtherIncome: boolean;
  enableFixedAssets: boolean;
  enableChallan: boolean;
  godownManagementEnabled: boolean;
  screenZoom: number;

  // Transaction
  useInvoiceNo: boolean;
  addTimeOnTxn: boolean;
  printTimeOnInvoices: boolean;
  cashSaleDefault: boolean;
  billingNameOfParties: boolean;
  taxInclusiveRate: boolean;
  displayPurchasePrice: boolean;
  showLast5Prices: boolean;
  freeItemQty: boolean;
  showItemCount: boolean;
  txnWiseDiscount: boolean;
  roundOffEnabled: boolean;
  roundOffNearest: number;
  quickEntry: boolean;
  doNotShowInvoicePreview: boolean;
  discountDuringPayments: boolean;
  linkPaymentsToInvoices: boolean;
  dueDatesAndTerms: boolean;
  wholesalePriceOnInvoice: boolean;
  enableTermsAndConditions: boolean;
  defaultTerms: string;
  billingType: 'LITE' | 'FULL';
  prefixes: {
    sale: string;
    creditNote: string;
    estimate: string;
    po: string;
    so: string;
    challan: string;
    purchase: string;
  };

  // Thermal & Regular Print
  printerMode: 'REGULAR' | 'THERMAL';
  printTheme: 'THEME_1' | 'THEME_2' | 'THEME_3' | 'THEME_4';
  thermalWidth: '2_INCH' | '3_INCH' | '4_INCH' | 'CUSTOM_48';
  printFontSize: 'SMALL' | 'MEDIUM' | 'LARGE';
  localLanguagePrinting: boolean;
  useTextStyling: boolean;
  autoCutPaper: boolean;
  openCashDrawer: boolean;
  escPosComPort: string;
  printHeader: {
    companyName: boolean;
    companyLogo: boolean;
    address: boolean;
    email: boolean;
    phone: boolean;
    gstinOnSale: boolean;
  };
  printCols: {
    sno: boolean;
    unit: boolean;
    mrp: boolean;
    description: boolean;
    batchNo: boolean;
    expDate: boolean;
    mfgDate: boolean;
    size: boolean;
    modelNo: boolean;
    serialNo: boolean;
  };
  printFooter: {
    totalItemQty: boolean;
    amountWithDecimal: boolean;
    receivedAmount: boolean;
    balanceAmount: boolean;
    currentPartyBalance: boolean;
    youSavedBadge: boolean;
    grouping: boolean;
    amountInWords: boolean;
    termsAndConditions: boolean;
  };

  // Taxes, Party & Item
  enableGst: boolean;
  enableHsnSac: boolean;
  enableCess: boolean;
  reverseCharge: boolean;
  enablePlaceOfSupply: boolean;
  compositeScheme: boolean;
  enableTcs: boolean;
  enableTds: boolean;
  partyGrouping: boolean;
  enableShippingAddress: boolean;
  printShippingAddress: boolean;
  managePartyStatus: boolean;
  paymentReminderDays: number;
  customPartyFields: CustomPartyFieldConfig[];
  barcodeScan: boolean;
  directBarcodeScan: boolean;
  stockMaintenance: boolean;
  itemsUnit: boolean;
  itemCategory: boolean;
  calcSaleFromMrpDiscount: boolean;
  useMrpBatchTracking: boolean;
  serialImeiTracking: boolean;
  batchTracking: boolean;
  qtyDecimals: 0 | 2;
  wholesalePriceEnabled: boolean;

  // Widgets & Local Integrations
  whatsappConnected: boolean;
  googleProfileConnected: boolean;
  dashboardWidgets: string[];
  keyboardShortcuts?: KeyboardShortcutsConfig;
}

export const DEFAULT_FIRM_SETTINGS: FirmSettings = {
  enablePasscode: false,
  passcode: '1234',
  currencySymbol: '₹',
  decimalPlaces: 2,
  showGstin: true,
  stopSaleOnNegativeStock: false,
  blockNewItemsPartiesFromTxn: false,
  multiFirmEnabled: true,
  autoBackupEnabled: true,
  autoBackupDays: 1,
  lastAutoBackupAt: '',
  auditTrailEnabled: true,
  enableEstimate: true,
  enableProforma: true,
  enableOrders: true,
  enableOtherIncome: true,
  enableFixedAssets: false,
  enableChallan: true,
  godownManagementEnabled: true,
  screenZoom: 100,

  useInvoiceNo: true,
  addTimeOnTxn: true,
  printTimeOnInvoices: true,
  cashSaleDefault: true,
  billingNameOfParties: true,
  taxInclusiveRate: false,
  displayPurchasePrice: true,
  showLast5Prices: true,
  freeItemQty: false,
  showItemCount: true,
  txnWiseDiscount: true,
  roundOffEnabled: true,
  roundOffNearest: 1,
  quickEntry: true,
  doNotShowInvoicePreview: false,
  discountDuringPayments: true,
  linkPaymentsToInvoices: true,
  dueDatesAndTerms: true,
  wholesalePriceOnInvoice: true,
  enableTermsAndConditions: true,
  defaultTerms: 'வாழ்க நலமுடன்,\nநன்றி - மீண்டும் வருக.',
  billingType: 'FULL',
  prefixes: {
    sale: '',
    creditNote: 'CN-',
    estimate: 'EST-',
    po: 'PO-',
    so: 'SO-',
    challan: 'DC-',
    purchase: 'PUR-'
  },

  printerMode: 'REGULAR',
  printTheme: 'THEME_1',
  thermalWidth: '3_INCH',
  printFontSize: 'MEDIUM',
  localLanguagePrinting: true,
  useTextStyling: true,
  autoCutPaper: false,
  openCashDrawer: false,
  escPosComPort: '',
  printHeader: {
    companyName: true,
    companyLogo: true,
    address: true,
    email: true,
    phone: true,
    gstinOnSale: true
  },
  printCols: {
    sno: true,
    unit: true,
    mrp: true,
    description: false,
    batchNo: false,
    expDate: false,
    mfgDate: false,
    size: false,
    modelNo: false,
    serialNo: false
  },
  printFooter: {
    totalItemQty: true,
    amountWithDecimal: true,
    receivedAmount: true,
    balanceAmount: true,
    currentPartyBalance: true,
    youSavedBadge: true,
    grouping: false,
    amountInWords: true,
    termsAndConditions: true
  },

  enableGst: true,
  enableHsnSac: true,
  enableCess: false,
  reverseCharge: false,
  enablePlaceOfSupply: true,
  compositeScheme: false,
  enableTcs: false,
  enableTds: false,
  partyGrouping: true,
  enableShippingAddress: true,
  printShippingAddress: true,
  managePartyStatus: true,
  paymentReminderDays: 7,
  customPartyFields: [
    { label: 'Custom Field 1', showInPrint: false },
    { label: 'Custom Field 2', showInPrint: false },
    { label: 'Custom Field 3', showInPrint: false },
    { label: 'Custom Field 4', showInPrint: false }
  ],
  barcodeScan: true,
  directBarcodeScan: true,
  stockMaintenance: true,
  itemsUnit: true,
  itemCategory: true,
  calcSaleFromMrpDiscount: true,
  useMrpBatchTracking: false,
  serialImeiTracking: false,
  batchTracking: true,
  qtyDecimals: 2,
  wholesalePriceEnabled: true,

  whatsappConnected: false,
  googleProfileConnected: false,
  dashboardWidgets: ['WHATSAPP_CONNECT', 'GOOGLE_PROFILE', 'LOW_STOCK'],
  keyboardShortcuts: DEFAULT_KEYBOARD_SHORTCUTS
};

export interface Company {
  id: number;
  name: string;
  legalName: string;
  gstin: string;
  pan: string;
  stateCode: string;
  stateName: string;
  address: string;
  phone: string;
  email: string;
  upiId: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  financialYearStart: string;
  financialYearEnd: string;
  invoicePrefix: string;
  defaultTemplate: InvoiceTemplate;
  logoDataUrl?: string;
  settings?: FirmSettings;
  isActive: boolean;
  createdAt: string;
}

export interface StaffUser {
  id: number;
  companyId: number;
  name: string;
  username: string;
  role: StaffRole;
  pin: string;
  isActive: boolean;
  createdAt: string;
}

export interface Party {
  id: number;
  companyId: number;
  name: string;
  type: PartyType;
  groupName: string;
  phone: string;
  email: string;
  gstin: string;
  stateCode: string;
  billingAddress: string;
  shippingAddress: string;
  openingBalance: number;
  creditLimit: number;
  currentBalance: number;
  loyaltyPoints?: number;
  status?: 'ACTIVE' | 'INACTIVE';
  reminderDays?: number;
  customField1?: string;
  customField2?: string;
  customField3?: string;
  customField4?: string;
  createdAt: string;
}

export interface Godown {
  id: number;
  companyId: number;
  name: string;
  code: string;
  address: string;
  isDefault: boolean;
  createdAt: string;
}

export interface ItemCategory {
  id: number;
  companyId: number;
  name: string;
  itemCount?: number;
}

export interface ItemUnit {
  id: number;
  companyId: number;
  name: string;
  shortCode: string;
}

export interface Item {
  id: number;
  companyId: number;
  name: string;
  type: ItemType;
  sku: string;
  barcode: string;
  hsnSac: string;
  category: string;
  baseUnit: string;
  secondaryUnit: string;
  conversionRate: number;
  salePrice: number;
  wholesalePrice: number;
  minWholesaleQty?: number;
  purchasePrice: number;
  mrp: number;
  mrpDiscountSalePct?: number;
  mrpDiscountWholesalePct?: number;
  saleDiscountValue?: number;
  saleDiscountType?: 'PERCENT' | 'AMOUNT';
  taxRate: number;
  cessRate: number;
  taxInclusive: boolean;
  stockQty: number;
  minStockAlert: number;
  batchNo: string;
  expiryDate: string;
  mfgDate?: string;
  size?: string;
  modelNo?: string;
  serialNo?: string;
  locationShelf?: string;
  openingStockDate?: string;
  godownId?: number | null;
  godownStockQty?: number;
  imageDataUrl?: string;
  onlineStoreEnabled?: boolean;
  onlineStoreDescription?: string;
  createdAt: string;
}

export interface StockAdjustment {
  id: number;
  companyId: number;
  itemId: number;
  godownId: number | null;
  godownName: string;
  adjustmentType: 'ADD' | 'REDUCE' | 'TRANSFER';
  qty: number;
  pricePerUnit: number;
  date: string;
  notes: string;
  createdAt: string;
}

export interface ItemTransactionRow {
  id: string;
  type: string;
  invoiceNo: string;
  name: string;
  date: string;
  qty: number;
  pricePerUnit: number;
  status: string;
  voucherId?: number;
}

export interface VoucherItemInput {
  itemId?: number | null;
  itemName: string;
  hsnSac: string;
  unit: string;
  qty: number;
  freeQty?: number;
  mrp?: number;
  rate: number;
  discountPercent: number;
  discountAmount?: number;
  taxRate: number;
  cessRate: number;
  taxInclusive: boolean;
  batchNo?: string;
  expiryDate?: string;
  mfgDate?: string;
  size?: string;
  modelNo?: string;
  serialNo?: string;
  description?: string;
  customValues?: Record<string, string>;
}

export interface VoucherItemCalculated extends VoucherItemInput {
  taxableAmount: number;
  discountAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  lineTotal: number;
}

export interface CreateVoucherInput {
  companyId: number;
  voucherType: VoucherType;
  voucherNo?: string;
  voucherDate: string;
  invoiceTime?: string;
  dueDate?: string;
  partyId?: number | null;
  partyName: string;
  partyPhone?: string;
  partyGstin?: string;
  billingAddress?: string;
  shippingAddress?: string;
  placeOfSupplyCode: string;
  godownId?: number | null;
  godownName?: string;
  salesmanId?: number | null;
  salesmanName?: string;
  paymentMode: PaymentMode;
  paidAmount: number;
  cashAmount?: number;
  upiAmount?: number;
  cardAmount?: number;
  bankAmount?: number;
  invoiceDiscountPercent?: number;
  invoiceDiscountAmount?: number;
  roundOff?: number;
  roundOffEnabled?: boolean;
  notes?: string;
  termsAndConditions?: string;
  referenceNo?: string;
  convertedFromId?: number | null;
  customColumns?: string[];
  attachments?: Array<{ name: string; type: 'IMAGE' | 'DOCUMENT'; dataUrl: string }>;
  items: VoucherItemInput[];
}

export interface Voucher extends CreateVoucherInput {
  id: number;
  voucherNo: string;
  subtotal: number;
  totalDiscount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalCess: number;
  grandTotal: number;
  balanceDue: number;
  status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'CONVERTED' | 'DRAFT' | 'OVERDUE';
  createdBy: string;
  createdAt: string;
  items: VoucherItemCalculated[];
}

export interface Expense {
  id: number;
  companyId: number;
  expenseNo: string;
  expenseDate: string;
  category: string;
  partyName: string;
  partyGstin: string;
  paymentMode: PaymentMode;
  amount: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  isItcEligible: boolean;
  notes: string;
  createdAt: string;
}

export interface CashDrawerSession {
  id: number;
  companyId: number;
  openedBy: string;
  openedAt: string;
  openingCash: number;
  cashSales: number;
  cashExpenses: number;
  expectedCash: number;
  countedCash: number | null;
  discrepancy: number | null;
  closedAt: string | null;
  status: 'OPEN' | 'CLOSED';
  notes: string;
}

export interface BankAccount {
  id: number;
  companyId: number;
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  openingBalance: number;
  currentBalance: number;
  isDefault: boolean;
  createdAt: string;
}

export interface ChequeRecord {
  id: number;
  companyId: number;
  direction: 'RECEIVED' | 'ISSUED';
  partyName: string;
  chequeNo: string;
  bankName: string;
  chequeDate: string;
  amount: number;
  status: 'PENDING' | 'CLEARED' | 'BOUNCED';
  notes: string;
  createdAt: string;
}

export interface LoanAccount {
  id: number;
  companyId: number;
  lenderName: string;
  accountNumber: string;
  principalAmount: number;
  interestRate: number;
  emiAmount: number;
  balanceRemaining: number;
  startDate: string;
  notes: string;
  createdAt: string;
}

export interface Salesman {
  id: number;
  companyId: number;
  name: string;
  phone: string;
  commissionPct: number;
  isActive: boolean;
  totalSales?: number;
  createdAt: string;
}

export interface LoyaltyTransaction {
  id: number;
  companyId: number;
  partyId: number;
  partyName: string;
  pointsDelta: number;
  reason: string;
  date: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  companyId: number;
  actor: string;
  action: string;
  entityType: string;
  entityName: string;
  details: string;
  createdAt: string;
}

export interface RecycleBinEntry {
  id: number;
  companyId: number;
  entityType: 'ITEM' | 'PARTY' | 'VOUCHER' | 'EXPENSE';
  entityId: number;
  displayName: string;
  payloadJson: string;
  deletedBy: string;
  deletedAt: string;
}

export type DashboardPeriod = 'THIS_MONTH' | 'TODAY' | 'THIS_WEEK' | 'THIS_YEAR' | 'CUSTOM';

export interface DashboardSummary {
  totalReceivable: number;
  receivablePartyCount: number;
  totalPayable: number;
  payablePartyCount: number;
  stockValue: number;
  todaySales: number;
  monthSales: number;
  periodSales: number;
  prevPeriodSales: number;
  salesChangePct: number;
  monthPurchases: number;
  monthExpenses: number;
  cashInHand: number;
  lowStockCount: number;
  expiringBatchCount: number;
  recentVouchers: Voucher[];
  dailySeries: Array<{ label: string; date: string; sales: number; purchases: number }>;
  monthlyTrend: Array<{ month: string; sales: number; purchases: number }>;
}

export interface AgingRow {
  partyId: number;
  partyName: string;
  partyType: PartyType;
  phone: string;
  gstin: string;
  bucket0to30: number;
  bucket31to60: number;
  bucket61to90: number;
  bucket90Plus: number;
  totalBalance: number;
}

export interface OcrParsedBill {
  rawText: string;
  vendorName: string;
  vendorGstin: string;
  invoiceNo: string;
  invoiceDate: string;
  grandTotal: number;
  items: Array<{
    name: string;
    qty: number;
    rate: number;
    amount: number;
  }>;
}

export interface DataVerificationIssue {
  severity: 'OK' | 'WARN' | 'ERROR';
  category: string;
  message: string;
}

export interface ImportSummary {
  imported: number;
  updated: number;
  skipped: number;
  errors: string[];
}
