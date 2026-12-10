import { contextBridge, ipcRenderer } from 'electron';
import type {
  AuditLogEntry,
  BankAccount,
  ChequeRecord,
  Company,
  CreateVoucherInput,
  DashboardPeriod,
  DashboardSummary,
  DataVerificationIssue,
  Expense,
  FirmSettings,
  Godown,
  ImportSummary,
  Item,
  ItemCategory,
  ItemTransactionRow,
  ItemUnit,
  LoanAccount,
  LoyaltyTransaction,
  Party,
  RecycleBinEntry,
  Salesman,
  StaffUser,
  StorageLocations,
  Voucher,
  VoucherType
} from '../shared/types';

export const api = {
  company: {
    list: () => ipcRenderer.invoke('company:list') as Promise<Company[]>,
    active: () => ipcRenderer.invoke('company:active') as Promise<Company>,
    switch: (id: number) => ipcRenderer.invoke('company:switch', id) as Promise<Company>,
    upsert: (input: Partial<Company> & { name: string }) =>
      ipcRenderer.invoke('company:upsert', input) as Promise<Company>,
    delete: (id: number) => ipcRenderer.invoke('company:delete', id) as Promise<void>,
    saveSettings: (companyId: number, settings: FirmSettings) =>
      ipcRenderer.invoke('company:saveSettings', companyId, settings) as Promise<Company>,
    closeFy: (companyId: number, nextStart: string, nextEnd: string) =>
      ipcRenderer.invoke('company:closeFy', companyId, nextStart, nextEnd) as Promise<Company>
  },
  staff: {
    list: (companyId: number) => ipcRenderer.invoke('staff:list', companyId) as Promise<StaffUser[]>,
    upsert: (input: Partial<StaffUser> & { companyId: number; name: string; username: string }) =>
      ipcRenderer.invoke('staff:upsert', input) as Promise<StaffUser>,
    verifyPin: (companyId: number, pin: string) =>
      ipcRenderer.invoke('staff:verifyPin', companyId, pin) as Promise<StaffUser | null>
  },
  party: {
    list: (companyId: number) => ipcRenderer.invoke('party:list', companyId) as Promise<Party[]>,
    upsert: (input: Partial<Party> & { companyId: number; name: string }) =>
      ipcRenderer.invoke('party:upsert', input) as Promise<Party>,
    delete: (id: number, deletedBy?: string) =>
      ipcRenderer.invoke('party:delete', id, deletedBy) as Promise<void>
  },
  loyalty: {
    list: (companyId: number) =>
      ipcRenderer.invoke('loyalty:list', companyId) as Promise<LoyaltyTransaction[]>,
    adjust: (companyId: number, partyId: number, pointsDelta: number, reason: string) =>
      ipcRenderer.invoke('loyalty:adjust', companyId, partyId, pointsDelta, reason) as Promise<Party>
  },
  godown: {
    list: (companyId: number) => ipcRenderer.invoke('godown:list', companyId) as Promise<Godown[]>,
    upsert: (input: Partial<Godown> & { companyId: number; name: string }) =>
      ipcRenderer.invoke('godown:upsert', input) as Promise<Godown>,
    delete: (id: number) => ipcRenderer.invoke('godown:delete', id) as Promise<void>
  },
  category: {
    list: (companyId: number) =>
      ipcRenderer.invoke('category:list', companyId) as Promise<ItemCategory[]>,
    create: (companyId: number, name: string) =>
      ipcRenderer.invoke('category:create', companyId, name) as Promise<ItemCategory>,
    update: (id: number, name: string) =>
      ipcRenderer.invoke('category:update', id, name) as Promise<ItemCategory>,
    delete: (id: number) => ipcRenderer.invoke('category:delete', id) as Promise<void>
  },
  unit: {
    list: (companyId: number) => ipcRenderer.invoke('unit:list', companyId) as Promise<ItemUnit[]>,
    create: (companyId: number, name: string, shortCode: string) =>
      ipcRenderer.invoke('unit:create', companyId, name, shortCode) as Promise<ItemUnit>,
    update: (id: number, name: string, shortCode: string) =>
      ipcRenderer.invoke('unit:update', id, name, shortCode) as Promise<ItemUnit>,
    delete: (id: number) => ipcRenderer.invoke('unit:delete', id) as Promise<void>
  },
  item: {
    list: (companyId: number, godownId?: number | null) =>
      ipcRenderer.invoke('item:list', companyId, godownId) as Promise<Item[]>,
    upsert: (input: Partial<Item> & { companyId: number; name: string }) =>
      ipcRenderer.invoke('item:upsert', input) as Promise<Item>,
    bulkUpdate: (
      updates: Array<{
        id: number;
        salePrice?: number;
        purchasePrice?: number;
        mrp?: number;
        wholesalePrice?: number;
        minStockAlert?: number;
        taxRate?: number;
        category?: string;
        hsnSac?: string;
      }>
    ) => ipcRenderer.invoke('item:bulkUpdate', updates) as Promise<number>,
    delete: (id: number, deletedBy?: string) =>
      ipcRenderer.invoke('item:delete', id, deletedBy) as Promise<void>,
    adjustStock: (
      id: number,
      delta: number,
      options?: {
        adjustmentType?: 'ADD' | 'REDUCE' | 'TRANSFER';
        godownId?: number | null;
        targetGodownId?: number | null;
        pricePerUnit?: number;
        date?: string;
        notes?: string;
      }
    ) => ipcRenderer.invoke('item:adjustStock', id, delta, options) as Promise<Item>,
    transactions: (companyId: number, itemId: number) =>
      ipcRenderer.invoke('item:transactions', companyId, itemId) as Promise<ItemTransactionRow[]>,
    lastPrices: (companyId: number, itemId: number, mode: 'SALE' | 'PURCHASE') =>
      ipcRenderer.invoke('item:lastPrices', companyId, itemId, mode) as Promise<
        Array<{ date: string; voucherNo: string; partyName: string; rate: number; qty: number }>
      >
  },
  voucher: {
    list: (companyId: number, type?: VoucherType, includeItems = true) =>
      ipcRenderer.invoke('voucher:list', companyId, type, includeItems) as Promise<Voucher[]>,
    get: (id: number) => ipcRenderer.invoke('voucher:get', id) as Promise<Voucher | null>,
    create: (input: CreateVoucherInput, createdBy?: string) =>
      ipcRenderer.invoke('voucher:create', input, createdBy) as Promise<Voucher>,
    update: (id: number, input: CreateVoucherInput, updatedBy?: string) =>
      ipcRenderer.invoke('voucher:update', id, input, updatedBy) as Promise<Voucher>,
    markPaid: (id: number, paidAmount?: number, paymentMode?: Voucher['paymentMode']) =>
      ipcRenderer.invoke('voucher:markPaid', id, paidAmount, paymentMode) as Promise<Voucher>,
    delete: (id: number, deletedBy?: string) =>
      ipcRenderer.invoke('voucher:delete', id, deletedBy) as Promise<void>
  },
  expense: {
    list: (companyId: number) => ipcRenderer.invoke('expense:list', companyId) as Promise<Expense[]>,
    create: (input: Omit<Expense, 'id' | 'expenseNo' | 'gstAmount' | 'totalAmount' | 'createdAt'>) =>
      ipcRenderer.invoke('expense:create', input) as Promise<Expense>,
    update: (id: number, input: Partial<Expense>) =>
      ipcRenderer.invoke('expense:update', id, input) as Promise<Expense>,
    delete: (id: number) => ipcRenderer.invoke('expense:delete', id) as Promise<void>
  },
  drawer: {
    list: (companyId: number) => ipcRenderer.invoke('drawer:list', companyId),
    open: (companyId: number, openedBy: string, openingCash: number) =>
      ipcRenderer.invoke('drawer:open', companyId, openedBy, openingCash),
    close: (sessionId: number, countedCash: number, notes?: string) =>
      ipcRenderer.invoke('drawer:close', sessionId, countedCash, notes)
  },
  bank: {
    list: (companyId: number) => ipcRenderer.invoke('bank:list', companyId) as Promise<BankAccount[]>,
    upsert: (input: Partial<BankAccount> & { companyId: number; accountName: string }) =>
      ipcRenderer.invoke('bank:upsert', input) as Promise<BankAccount>,
    delete: (id: number) => ipcRenderer.invoke('bank:delete', id) as Promise<void>
  },
  cheque: {
    list: (companyId: number) =>
      ipcRenderer.invoke('cheque:list', companyId) as Promise<ChequeRecord[]>,
    upsert: (input: Partial<ChequeRecord> & { companyId: number; partyName: string; chequeNo: string }) =>
      ipcRenderer.invoke('cheque:upsert', input) as Promise<ChequeRecord>,
    delete: (id: number) => ipcRenderer.invoke('cheque:delete', id) as Promise<void>
  },
  loan: {
    list: (companyId: number) => ipcRenderer.invoke('loan:list', companyId) as Promise<LoanAccount[]>,
    upsert: (input: Partial<LoanAccount> & { companyId: number; lenderName: string }) =>
      ipcRenderer.invoke('loan:upsert', input) as Promise<LoanAccount>,
    delete: (id: number) => ipcRenderer.invoke('loan:delete', id) as Promise<void>
  },
  salesman: {
    list: (companyId: number) => ipcRenderer.invoke('salesman:list', companyId) as Promise<Salesman[]>,
    upsert: (input: Partial<Salesman> & { companyId: number; name: string }) =>
      ipcRenderer.invoke('salesman:upsert', input) as Promise<Salesman>,
    delete: (id: number) => ipcRenderer.invoke('salesman:delete', id) as Promise<void>
  },
  audit: {
    list: (companyId: number) => ipcRenderer.invoke('audit:list', companyId) as Promise<AuditLogEntry[]>
  },
  recycle: {
    list: (companyId: number) =>
      ipcRenderer.invoke('recycle:list', companyId) as Promise<RecycleBinEntry[]>,
    restore: (id: number) => ipcRenderer.invoke('recycle:restore', id) as Promise<void>,
    purge: (id: number) => ipcRenderer.invoke('recycle:purge', id) as Promise<void>
  },
  data: {
    verify: (companyId: number) =>
      ipcRenderer.invoke('data:verify', companyId) as Promise<DataVerificationIssue[]>
  },
  excel: {
    importItems: (companyId: number) =>
      ipcRenderer.invoke('excel:importItems', companyId) as Promise<ImportSummary | null>,
    exportItems: (companyId: number) =>
      ipcRenderer.invoke('excel:exportItems', companyId) as Promise<{
        filePath: string;
        count: number;
      } | null>,
    importParties: (companyId: number) =>
      ipcRenderer.invoke('excel:importParties', companyId) as Promise<ImportSummary | null>,
    exportPartyLedger: (partyName: string, vouchersList: Voucher[]) =>
      ipcRenderer.invoke('excel:exportPartyLedger', partyName, vouchersList) as Promise<{
        filePath: string;
        count: number;
      } | null>,
    importLibraryPreset: (companyId: number, presetKey: string) =>
      ipcRenderer.invoke('library:importPreset', companyId, presetKey) as Promise<ImportSummary>,
    importTallyXml: (companyId: number) =>
      ipcRenderer.invoke('tally:importXml', companyId) as Promise<ImportSummary | null>
  },
  dashboard: {
    summary: (
      companyId: number,
      period?: DashboardPeriod,
      customStart?: string,
      customEnd?: string
    ) =>
      ipcRenderer.invoke(
        'dashboard:summary',
        companyId,
        period,
        customStart,
        customEnd
      ) as Promise<DashboardSummary>
  },
  report: {
    aging: (companyId: number) => ipcRenderer.invoke('report:aging', companyId),
    gstr1: (companyId: number, year: number, month: number) =>
      ipcRenderer.invoke('report:gstr1', companyId, year, month),
    gstr3b: (companyId: number, year: number, month: number) =>
      ipcRenderer.invoke('report:gstr3b', companyId, year, month),
    einvoice: (voucherId: number, mode: 'EINVOICE' | 'EWAY') =>
      ipcRenderer.invoke('report:einvoice', voucherId, mode),
    financials: (companyId: number) => ipcRenderer.invoke('report:financials', companyId),
    tallyXml: (companyId: number) => ipcRenderer.invoke('report:tallyXml', companyId) as Promise<string>
  },
  hw: {
    listPorts: () =>
      ipcRenderer.invoke('hw:listPorts') as Promise<Array<{ path: string; manufacturer?: string }>>,
    readScale: (portPath: string, baudRate?: number) =>
      ipcRenderer.invoke('hw:readScale', portPath, baudRate) as Promise<number>,
    escPosPulse: (portPath: string, autoCut: boolean, openDrawer: boolean) =>
      ipcRenderer.invoke('hw:escPosPulse', portPath, autoCut, openDrawer) as Promise<{
        sent: boolean;
        message: string;
      }>,
    upiQr: (upiId: string, name: string, amount: number, note: string) =>
      ipcRenderer.invoke('hw:upiQr', upiId, name, amount, note) as Promise<string>,
    thermalPreview: (
      voucher: Voucher,
      company: Company,
      widthMm: 58 | 68 | 80 | 88,
      customCols?: number
    ) => ipcRenderer.invoke('hw:thermalPreview', voucher, company, widthMm, customCols) as Promise<string>,
    printHtml: (
      html: string,
      options?: { escPosComPort?: string; autoCut?: boolean; openCashDrawer?: boolean; silent?: boolean }
    ) => ipcRenderer.invoke('hw:printHtml', html, options)
  },
  ocr: {
    scanImage: (dataUrl: string) => ipcRenderer.invoke('ocr:scanImage', dataUrl),
    parseText: (text: string) => ipcRenderer.invoke('ocr:parseText', text)
  },
  file: {
    saveText: (defaultName: string, content: string) =>
      ipcRenderer.invoke('file:saveText', defaultName, content) as Promise<string | null>
  },
  db: {
    backup: () => ipcRenderer.invoke('db:backup') as Promise<string | null>,
    autoBackupNow: () => ipcRenderer.invoke('db:autoBackupNow') as Promise<string>,
    restore: () => ipcRenderer.invoke('db:restore') as Promise<string | null>
  },
  storage: {
    getLocations: () => ipcRenderer.invoke('storage:getLocations') as Promise<StorageLocations>,
    changeDataDir: () => ipcRenderer.invoke('storage:changeDataDir') as Promise<StorageLocations | null>,
    changeBackupDir: () => ipcRenderer.invoke('storage:changeBackupDir') as Promise<StorageLocations | null>
  },
  app: {
    relaunch: () => ipcRenderer.invoke('app:relaunch') as Promise<void>
  },
  windowControls: {
    setZoomFactor: (factor: number) =>
      ipcRenderer.invoke('window:setZoomFactor', factor) as Promise<number>,
    minimize: () => ipcRenderer.invoke('window:minimize') as Promise<void>,
    maximizeToggle: () => ipcRenderer.invoke('window:maximizeToggle') as Promise<boolean>,
    close: () => ipcRenderer.invoke('window:close') as Promise<void>,
    isMaximized: () => ipcRenderer.invoke('window:isMaximized') as Promise<boolean>
  }
};

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('nikibill', api);
} else {
  (globalThis as unknown as { nikibill: typeof api }).nikibill = api;
}
