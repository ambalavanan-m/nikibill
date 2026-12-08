export type StaffRole = 'ADMIN' | 'CASHIER' | 'ACCOUNTANT';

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

export type InvoiceTemplate = 'CLASSIC_A4' | 'MODERN_A4' | 'TALLY_A5' | 'THERMAL_80MM' | 'THERMAL_58MM';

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
  createdAt: string;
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
  purchasePrice: number;
  mrp: number;
  taxRate: number;
  cessRate: number;
  taxInclusive: boolean;
  stockQty: number;
  minStockAlert: number;
  batchNo: string;
  expiryDate: string;
  createdAt: string;
}

export interface VoucherItemInput {
  itemId?: number | null;
  itemName: string;
  hsnSac: string;
  unit: string;
  qty: number;
  rate: number;
  discountPercent: number;
  taxRate: number;
  cessRate: number;
  taxInclusive: boolean;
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
  dueDate?: string;
  partyId?: number | null;
  partyName: string;
  partyGstin?: string;
  placeOfSupplyCode: string;
  paymentMode: PaymentMode;
  paidAmount: number;
  cashAmount?: number;
  upiAmount?: number;
  cardAmount?: number;
  bankAmount?: number;
  roundOff?: number;
  notes?: string;
  referenceNo?: string;
  convertedFromId?: number | null;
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
  status: 'PAID' | 'PARTIAL' | 'UNPAID' | 'CONVERTED' | 'DRAFT';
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

export interface DashboardSummary {
  totalReceivable: number;
  totalPayable: number;
  todaySales: number;
  monthSales: number;
  monthPurchases: number;
  monthExpenses: number;
  cashInHand: number;
  lowStockCount: number;
  expiringBatchCount: number;
  recentVouchers: Voucher[];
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
