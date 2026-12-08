import { app, BrowserWindow, dialog, ipcMain, nativeImage, shell } from 'electron';
import { join } from 'path';
import { existsSync, writeFileSync } from 'fs';
import { electronApp, is, optimizer } from '@electron-toolkit/utils';
import { initDatabase } from './db';
import * as erp from './services/erpService';
import * as reports from './services/reportsService';
import * as hw from './services/hardwareService';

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

  mainWindow.on('ready-to-show', () => {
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
  // Companies & Staff
  ipcMain.handle('company:list', () => erp.listCompanies());
  ipcMain.handle('company:active', () => erp.getActiveCompany());
  ipcMain.handle('company:switch', (_e, id: number) => erp.switchCompany(id));
  ipcMain.handle('company:upsert', (_e, input) => erp.upsertCompany(input));

  ipcMain.handle('staff:list', (_e, companyId: number) => erp.listStaff(companyId));
  ipcMain.handle('staff:upsert', (_e, input) => erp.upsertStaff(input));
  ipcMain.handle('staff:verifyPin', (_e, companyId: number, pin: string) =>
    erp.verifyStaffPin(companyId, pin)
  );

  // Parties
  ipcMain.handle('party:list', (_e, companyId: number) => erp.listParties(companyId));
  ipcMain.handle('party:upsert', (_e, input) => erp.upsertParty(input));
  ipcMain.handle('party:delete', (_e, id: number) => erp.deleteParty(id));

  // Items
  ipcMain.handle('item:list', (_e, companyId: number) => erp.listItems(companyId));
  ipcMain.handle('item:upsert', (_e, input) => erp.upsertItem(input));
  ipcMain.handle('item:delete', (_e, id: number) => erp.deleteItem(id));
  ipcMain.handle('item:adjustStock', (_e, id: number, delta: number) =>
    erp.adjustItemStock(id, delta)
  );

  // Vouchers
  ipcMain.handle('voucher:list', (_e, companyId: number, type?) =>
    erp.listVouchers(companyId, type)
  );
  ipcMain.handle('voucher:get', (_e, id: number) => erp.getVoucherById(id));
  ipcMain.handle('voucher:create', (_e, input, createdBy?: string) =>
    erp.createVoucher(input, createdBy)
  );

  // Expenses & Cash Drawer
  ipcMain.handle('expense:list', (_e, companyId: number) => erp.listExpenses(companyId));
  ipcMain.handle('expense:create', (_e, input) => erp.createExpense(input));
  ipcMain.handle('expense:delete', (_e, id: number) => erp.deleteExpense(id));

  ipcMain.handle('drawer:list', (_e, companyId: number) => erp.getDrawerSessions(companyId));
  ipcMain.handle('drawer:open', (_e, companyId: number, openedBy: string, openingCash: number) =>
    erp.openDrawerSession(companyId, openedBy, openingCash)
  );
  ipcMain.handle('drawer:close', (_e, sessionId: number, countedCash: number, notes?: string) =>
    erp.closeDrawerSession(sessionId, countedCash, notes)
  );

  // Dashboard & Reports
  ipcMain.handle('dashboard:summary', (_e, companyId: number) =>
    erp.getDashboardSummary(companyId)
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
  ipcMain.handle('hw:upiQr', (_e, upiId: string, name: string, amount: number, note: string) =>
    hw.generateUpiQrDataUrl(upiId, name, amount, note)
  );
  ipcMain.handle('hw:thermalPreview', (_e, voucher, company, widthMm: 58 | 80) =>
    hw.buildThermalReceiptText(voucher, company, widthMm)
  );
  ipcMain.handle('hw:printHtml', (_e, html: string) => hw.printHtmlDocument(html));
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

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.nikibill.erp');
  initDatabase();
  registerIpcHandlers();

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
