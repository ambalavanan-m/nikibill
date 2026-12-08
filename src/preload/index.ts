import { contextBridge, ipcRenderer } from 'electron';
import type {
  Company,
  CreateVoucherInput,
  Expense,
  Item,
  Party,
  StaffUser,
  Voucher,
  VoucherType
} from '../shared/types';

export const api = {
  company: {
    list: () => ipcRenderer.invoke('company:list') as Promise<Company[]>,
    active: () => ipcRenderer.invoke('company:active') as Promise<Company>,
    switch: (id: number) => ipcRenderer.invoke('company:switch', id) as Promise<Company>,
    upsert: (input: Partial<Company> & { name: string }) =>
      ipcRenderer.invoke('company:upsert', input) as Promise<Company>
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
    delete: (id: number) => ipcRenderer.invoke('party:delete', id) as Promise<void>
  },
  item: {
    list: (companyId: number) => ipcRenderer.invoke('item:list', companyId) as Promise<Item[]>,
    upsert: (input: Partial<Item> & { companyId: number; name: string }) =>
      ipcRenderer.invoke('item:upsert', input) as Promise<Item>,
    delete: (id: number) => ipcRenderer.invoke('item:delete', id) as Promise<void>,
    adjustStock: (id: number, delta: number) =>
      ipcRenderer.invoke('item:adjustStock', id, delta) as Promise<Item>
  },
  voucher: {
    list: (companyId: number, type?: VoucherType) =>
      ipcRenderer.invoke('voucher:list', companyId, type) as Promise<Voucher[]>,
    get: (id: number) => ipcRenderer.invoke('voucher:get', id) as Promise<Voucher | null>,
    create: (input: CreateVoucherInput, createdBy?: string) =>
      ipcRenderer.invoke('voucher:create', input, createdBy) as Promise<Voucher>
  },
  expense: {
    list: (companyId: number) => ipcRenderer.invoke('expense:list', companyId) as Promise<Expense[]>,
    create: (input: Omit<Expense, 'id' | 'expenseNo' | 'gstAmount' | 'totalAmount' | 'createdAt'>) =>
      ipcRenderer.invoke('expense:create', input) as Promise<Expense>,
    delete: (id: number) => ipcRenderer.invoke('expense:delete', id) as Promise<void>
  },
  drawer: {
    list: (companyId: number) => ipcRenderer.invoke('drawer:list', companyId),
    open: (companyId: number, openedBy: string, openingCash: number) =>
      ipcRenderer.invoke('drawer:open', companyId, openedBy, openingCash),
    close: (sessionId: number, countedCash: number, notes?: string) =>
      ipcRenderer.invoke('drawer:close', sessionId, countedCash, notes)
  },
  dashboard: {
    summary: (companyId: number) => ipcRenderer.invoke('dashboard:summary', companyId)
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
    listPorts: () => ipcRenderer.invoke('hw:listPorts'),
    readScale: (portPath: string, baudRate?: number) =>
      ipcRenderer.invoke('hw:readScale', portPath, baudRate) as Promise<number>,
    upiQr: (upiId: string, name: string, amount: number, note: string) =>
      ipcRenderer.invoke('hw:upiQr', upiId, name, amount, note) as Promise<string>,
    thermalPreview: (voucher: Voucher, company: Company, widthMm: 58 | 80) =>
      ipcRenderer.invoke('hw:thermalPreview', voucher, company, widthMm) as Promise<string>,
    printHtml: (html: string) => ipcRenderer.invoke('hw:printHtml', html)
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
    backup: () => ipcRenderer.invoke('db:backup') as Promise<string | null>
  },
  windowControls: {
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
