import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, shell } from 'electron';
import { join } from 'path';
import { existsSync, writeFileSync } from 'fs';
import { electronApp, is, optimizer } from '@electron-toolkit/utils';
import {
  getStorageLocations,
  initDatabase,
  restoreDatabaseFromFile,
  setStorageBackupDir,
  setStorageDataDir
} from './db';
import * as erp from './services/erpService';
import * as reports from './services/reportsService';
import * as hw from './services/hardwareService';
import * as excel from './services/excelService';
import type { DashboardPeriod, FirmSettings } from '../shared/types';

function resolveIconPath(): string {
  if (app.isPackaged) {
    const resIcon = join(process.resourcesPath, 'assets/icon.png');
    if (existsSync(resIcon)) return resIcon;
  }
  return join(app.getAppPath(), 'assets/icon.png');
}

function createWindow(): void {
  const preloadPath = join(__dirname, '../preload/index.js');
  const iconPath = resolveIconPath();
  const appIcon = existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined;
  console.log('[NikiBill] Preload path:', preloadPath, 'exists:', existsSync(preloadPath));

  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    frame: false,
    backgroundColor: '#f6f7f9',
    title: 'NikiBill — Business Accounting & GST POS',
    icon: appIcon ?? iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      sandbox: false,
      contextIsolation: true
    }
  });

  if (appIcon && !appIcon.isEmpty()) {
    mainWindow.setIcon(appIcon);
  }

  mainWindow.webContents.on('preload-error', (_event, path, error) => {
    console.error('[NikiBill] Preload error at', path, error);
  });

  // Prevent white screen on renderer crash or failed load
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[NikiBill] Renderer gone:', details.reason);
    if (!mainWindow.isDestroyed() && details.reason !== 'clean-exit') {
      mainWindow.reload();
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDesc) => {
    console.error('[NikiBill] Failed to load:', errorCode, errorDesc);
    if (!mainWindow.isDestroyed()) {
      setTimeout(() => {
        if (!mainWindow.isDestroyed()) {
          if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
            mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
          } else {
            mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
          }
        }
      }, 400);
    }
  });

  mainWindow.on('unresponsive', () => {
    console.warn('[NikiBill] Window became unresponsive');
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.setTitle('NikiBill — Business Accounting & GST POS');
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

function registerIpcHandlers(): void {
  // Companies, Settings & Staff
  ipcMain.handle('company:list', () => erp.listCompanies());
  ipcMain.handle('company:active', () => erp.getActiveCompany());
  ipcMain.handle('company:switch', (_e, id: number) => erp.switchCompany(id));
  ipcMain.handle('company:upsert', (_e, input) => erp.upsertCompany(input));
  ipcMain.handle('company:delete', (_e, id: number) => erp.deleteCompany(id));
  ipcMain.handle('company:saveSettings', (_e, companyId: number, settings: FirmSettings) =>
    erp.saveFirmSettings(companyId, settings)
  );

  ipcMain.handle('staff:list', (_e, companyId: number) => erp.listStaff(companyId));
  ipcMain.handle('staff:upsert', (_e, input) => erp.upsertStaff(input));
  ipcMain.handle('staff:verifyPin', (_e, companyId: number, pin: string) =>
    erp.verifyStaffPin(companyId, pin)
  );

  // Parties & Loyalty
  ipcMain.handle('party:list', (_e, companyId: number) => erp.listParties(companyId));
  ipcMain.handle('party:upsert', (_e, input) => erp.upsertParty(input));
  ipcMain.handle('party:delete', (_e, id: number, deletedBy?: string) =>
    erp.deleteParty(id, deletedBy)
  );
  ipcMain.handle('loyalty:list', (_e, companyId: number) =>
    erp.listLoyaltyTransactions(companyId)
  );
  ipcMain.handle(
    'loyalty:adjust',
    (_e, companyId: number, partyId: number, pointsDelta: number, reason: string) =>
      erp.adjustLoyaltyPoints(companyId, partyId, pointsDelta, reason)
  );

  // Godowns, Categories, Units & Items
  ipcMain.handle('godown:list', (_e, companyId: number) => erp.listGodowns(companyId));
  ipcMain.handle('godown:upsert', (_e, input) => erp.upsertGodown(input));
  ipcMain.handle('godown:delete', (_e, id: number) => erp.deleteGodown(id));
  ipcMain.handle('category:list', (_e, companyId: number) => erp.listCategories(companyId));
  ipcMain.handle('category:create', (_e, companyId: number, name: string) =>
    erp.createCategory(companyId, name)
  );
  ipcMain.handle('category:update', (_e, id: number, name: string) => erp.updateCategory(id, name));
  ipcMain.handle('category:delete', (_e, id: number) => erp.deleteCategory(id));
  ipcMain.handle('unit:list', (_e, companyId: number) => erp.listUnits(companyId));
  ipcMain.handle('unit:create', (_e, companyId: number, name: string, shortCode: string) =>
    erp.createUnit(companyId, name, shortCode)
  );
  ipcMain.handle('unit:update', (_e, id: number, name: string, shortCode: string) =>
    erp.updateUnit(id, name, shortCode)
  );
  ipcMain.handle('unit:delete', (_e, id: number) => erp.deleteUnit(id));

  ipcMain.handle('item:list', (_e, companyId: number, godownId?: number | null) =>
    erp.listItems(companyId, godownId)
  );
  ipcMain.handle('item:upsert', (_e, input) => erp.upsertItem(input));
  ipcMain.handle('item:bulkUpdate', (_e, updates) => erp.bulkUpdateItems(updates));
  ipcMain.handle('item:delete', (_e, id: number, deletedBy?: string) =>
    erp.deleteItem(id, deletedBy)
  );
  ipcMain.handle('item:adjustStock', (_e, id: number, delta: number, options?) =>
    erp.adjustItemStock(id, delta, options)
  );
  ipcMain.handle('item:transactions', (_e, companyId: number, itemId: number) =>
    erp.getItemTransactions(companyId, itemId)
  );
  ipcMain.handle('item:lastPrices', (_e, companyId: number, itemId: number, mode: 'SALE' | 'PURCHASE') =>
    erp.getItemLastPrices(companyId, itemId, mode)
  );

  // Vouchers
  ipcMain.handle('voucher:list', (_e, companyId: number, type?, includeItems = true) =>
    erp.listVouchers(companyId, type, includeItems)
  );
  ipcMain.handle('voucher:get', (_e, id: number) => erp.getVoucherById(id));
  ipcMain.handle('voucher:create', (_e, input, createdBy?: string) =>
    erp.createVoucher(input, createdBy)
  );
  ipcMain.handle('voucher:update', (_e, id: number, input, updatedBy?: string) =>
    erp.updateVoucher(id, input, updatedBy)
  );
  ipcMain.handle('voucher:markPaid', (_e, id: number, paidAmount?: number, paymentMode?) =>
    erp.markVoucherPaid(id, paidAmount, paymentMode)
  );
  ipcMain.handle('voucher:delete', (_e, id: number, deletedBy?: string) =>
    erp.deleteVoucher(id, deletedBy)
  );

  // Expenses & Cash Drawer
  ipcMain.handle('expense:list', (_e, companyId: number) => erp.listExpenses(companyId));
  ipcMain.handle('expense:create', (_e, input) => erp.createExpense(input));
  ipcMain.handle('expense:update', (_e, id: number, input) => erp.updateExpense(id, input));
  ipcMain.handle('expense:delete', (_e, id: number) => erp.deleteExpense(id));

  ipcMain.handle('drawer:list', (_e, companyId: number) => erp.getDrawerSessions(companyId));
  ipcMain.handle('drawer:open', (_e, companyId: number, openedBy: string, openingCash: number) =>
    erp.openDrawerSession(companyId, openedBy, openingCash)
  );
  ipcMain.handle('drawer:close', (_e, sessionId: number, countedCash: number, notes?: string) =>
    erp.closeDrawerSession(sessionId, countedCash, notes)
  );

  // Cash & Bank, Cheques, Loans, Salesmen
  ipcMain.handle('bank:list', (_e, companyId: number) => erp.listBankAccounts(companyId));
  ipcMain.handle('bank:upsert', (_e, input) => erp.upsertBankAccount(input));
  ipcMain.handle('bank:delete', (_e, id: number) => erp.deleteBankAccount(id));
  ipcMain.handle('cheque:list', (_e, companyId: number) => erp.listCheques(companyId));
  ipcMain.handle('cheque:upsert', (_e, input) => erp.upsertCheque(input));
  ipcMain.handle('cheque:delete', (_e, id: number) => erp.deleteCheque(id));
  ipcMain.handle('loan:list', (_e, companyId: number) => erp.listLoans(companyId));
  ipcMain.handle('loan:upsert', (_e, input) => erp.upsertLoan(input));
  ipcMain.handle('loan:delete', (_e, id: number) => erp.deleteLoan(id));
  ipcMain.handle('salesman:list', (_e, companyId: number) => erp.listSalesmen(companyId));
  ipcMain.handle('salesman:upsert', (_e, input) => erp.upsertSalesman(input));
  ipcMain.handle('salesman:delete', (_e, id: number) => erp.deleteSalesman(id));

  // Utilities: Audit, Recycle Bin, Verify, Close FY
  ipcMain.handle('audit:list', (_e, companyId: number) => erp.listAuditLogs(companyId));
  ipcMain.handle('recycle:list', (_e, companyId: number) => erp.listRecycleBin(companyId));
  ipcMain.handle('recycle:restore', (_e, id: number) => erp.restoreFromRecycleBin(id));
  ipcMain.handle('recycle:purge', (_e, id: number) => erp.purgeRecycleBin(id));
  ipcMain.handle('data:verify', (_e, companyId: number) => erp.verifyCompanyData(companyId));
  ipcMain.handle('company:closeFy', (_e, companyId: number, nextStart: string, nextEnd: string) =>
    erp.closeFinancialYear(companyId, nextStart, nextEnd)
  );

  // Excel & Tally Import/Export
  ipcMain.handle('excel:importItems', async (_e, companyId: number) => {
    const res = await dialog.showOpenDialog({
      title: 'Import Items from Excel / CSV',
      filters: [{ name: 'Spreadsheets', extensions: ['xlsx', 'xls', 'csv'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return excel.importItemsFromExcel(companyId, res.filePaths[0]);
  });
  ipcMain.handle('excel:exportItems', async (_e, companyId: number) => {
    const res = await dialog.showSaveDialog({
      title: 'Export Items to Excel',
      defaultPath: 'Export Items.xlsx',
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
    });
    if (res.canceled || !res.filePath) return null;
    const count = excel.exportItemsToExcel(companyId, res.filePath);
    return { filePath: res.filePath, count };
  });
  ipcMain.handle('excel:importParties', async (_e, companyId: number) => {
    const res = await dialog.showOpenDialog({
      title: 'Import Parties from Excel / CSV',
      filters: [{ name: 'Spreadsheets', extensions: ['xlsx', 'xls', 'csv'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return excel.importPartiesFromExcel(companyId, res.filePaths[0]);
  });
  ipcMain.handle('excel:exportPartyLedger', async (_e, partyName: string, vouchersList) => {
    const res = await dialog.showSaveDialog({
      title: 'Export Party Ledger to Excel',
      defaultPath: `${partyName.replace(/[^a-zA-Z0-9_-]/g, '_')}-Ledger.xlsx`,
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
    });
    if (res.canceled || !res.filePath) return null;
    const count = excel.exportPartyLedgerToExcel(partyName, vouchersList, res.filePath);
    return { filePath: res.filePath, count };
  });
  ipcMain.handle('library:importPreset', (_e, companyId: number, presetKey: string) =>
    excel.importVyaparLibraryPreset(companyId, presetKey)
  );
  ipcMain.handle('tally:importXml', async (_e, companyId: number) => {
    const res = await dialog.showOpenDialog({
      title: 'Import Masters from Tally XML',
      filters: [{ name: 'XML Files', extensions: ['xml'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return excel.importFromTallyXml(companyId, res.filePaths[0]);
  });

  // Dashboard & Reports
  ipcMain.handle(
    'dashboard:summary',
    (_e, companyId: number, period?: DashboardPeriod, customStart?: string, customEnd?: string) =>
      erp.getDashboardSummary(companyId, period, customStart, customEnd)
  );
  ipcMain.handle('report:aging', (_e, companyId: number) => erp.getAgingReport(companyId));
  ipcMain.handle('report:gstr1', (_e, companyId: number, year: number, month: number) =>
    reports.generateGstr1Json(companyId, year, month)
  );
  ipcMain.handle('report:gstr3b', (_e, companyId: number, year: number, month: number) =>
    reports.generateGstr3bSummary(companyId, year, month)
  );
  ipcMain.handle('report:einvoice', (_e, voucherId: number, mode: 'EINVOICE' | 'EWAY') =>
    reports.generateEInvoiceOrEWayJson(voucherId, mode)
  );
  ipcMain.handle('report:financials', (_e, companyId: number) =>
    reports.generateFinancialReports(companyId)
  );
  ipcMain.handle('report:tallyXml', (_e, companyId: number) =>
    reports.generateTallyXml(companyId)
  );

  // Hardware, Printing, OCR & Backup
  ipcMain.handle('hw:listPorts', () => hw.listSerialPorts());
  ipcMain.handle('hw:readScale', (_e, portPath: string, baudRate?: number) =>
    hw.readWeighingScale(portPath, baudRate)
  );
  ipcMain.handle('hw:escPosPulse', (_e, portPath: string, autoCut: boolean, openDrawer: boolean) =>
    hw.sendEscPosPulse(portPath, autoCut, openDrawer)
  );
  ipcMain.handle('hw:upiQr', (_e, upiId: string, name: string, amount: number, note: string) =>
    hw.generateUpiQrDataUrl(upiId, name, amount, note)
  );
  ipcMain.handle(
    'hw:thermalPreview',
    (_e, voucher, company, widthMm: 58 | 68 | 80 | 88, customCols?: number) =>
      hw.buildThermalReceiptText(voucher, company, widthMm, customCols)
  );
  ipcMain.handle('hw:printHtml', (_e, html: string, options?) =>
    hw.printHtmlDocument(html, options)
  );
  ipcMain.handle('ocr:scanImage', (_e, dataUrl: string) => hw.runOfflineOcr(dataUrl));
  ipcMain.handle('ocr:parseText', (_e, text: string) => hw.parseBillText(text));

  ipcMain.handle('file:saveText', async (_e, defaultName: string, content: string) => {
    const res = await dialog.showSaveDialog({ defaultPath: defaultName });
    if (res.canceled || !res.filePath) return null;
    writeFileSync(res.filePath, content, 'utf8');
    return res.filePath;
  });

  ipcMain.handle('db:backup', async () => {
    const res = await dialog.showSaveDialog({
      defaultPath: `nikibill-backup-${new Date().toISOString().slice(0, 10)}.db`
    });
    if (res.canceled || !res.filePath) return null;
    await hw.backupDatabase(res.filePath);
    return res.filePath;
  });
  ipcMain.handle('db:autoBackupNow', () => hw.runAutoBackupFolder());
  ipcMain.handle('storage:getLocations', () => getStorageLocations());
  ipcMain.handle('storage:changeDataDir', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select New Data Storage Folder',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const updated = await setStorageDataDir(res.filePaths[0]);
    return updated;
  });
  ipcMain.handle('storage:changeBackupDir', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select Auto-Backup Folder',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return setStorageBackupDir(res.filePaths[0]);
  });
  ipcMain.handle('db:restore', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select NikiBill Database Backup (.db)',
      filters: [{ name: 'SQLite Database', extensions: ['db', 'sqlite'] }],
      properties: ['openFile']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    restoreDatabaseFromFile(res.filePaths[0]);
    return res.filePaths[0];
  });
  ipcMain.handle('app:relaunch', () => {
    app.relaunch();
    app.exit(0);
  });

  ipcMain.handle('window:setZoomFactor', (e, factor: number) => {
    const clamped = Math.min(1.5, Math.max(0.6, factor));
    e.sender.setZoomFactor(clamped);
    return clamped;
  });
  ipcMain.handle('window:minimize', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.minimize();
  });
  ipcMain.handle('window:maximizeToggle', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  });
  ipcMain.handle('window:close', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.close();
  });
  ipcMain.handle('window:isMaximized', (e) => {
    return BrowserWindow.fromWebContents(e.sender)?.isMaximized() ?? false;
  });
}

// Keep existing userData folder stable while branding app name as NikiBill everywhere
app.setPath('userData', join(app.getPath('appData'), 'nikibill'));
app.setName('NikiBill');

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.nikibill.erp');
  Menu.setApplicationMenu(null);
  initDatabase();
  registerIpcHandlers();

  // Trigger silent auto-backup if enabled and due
  try {
    const comp = erp.getActiveCompany();
    const s = comp.settings;
    if (s?.autoBackupEnabled) {
      const today = new Date().toISOString().slice(0, 10);
      if (s.lastAutoBackupAt !== today) {
        hw.runAutoBackupFolder()
          .then(() => {
            erp.saveFirmSettings(comp.id, { ...s, lastAutoBackupAt: today });
          })
          .catch(() => {});
      }
    }
  } catch {
    // ignore startup backup check error
  }

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
