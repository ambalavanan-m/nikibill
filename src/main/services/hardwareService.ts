import { app, BrowserWindow } from 'electron';
import { execFile } from 'child_process';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';
import QRCode from 'qrcode';
import { createWorker } from 'tesseract.js';
import { getBackupDir, getRawSqlite } from '../db';
import type { Company, OcrParsedBill, Voucher } from '../../shared/types';
import { formatINR } from '../../shared/gst';

const execFileAsync = promisify(execFile);

export async function listSerialPorts(): Promise<Array<{ path: string; manufacturer?: string }>> {
  if (process.platform !== 'win32') return [];
  try {
    const { stdout } = await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      '[System.IO.Ports.SerialPort]::GetPortNames() | ForEach-Object { $_ }'
    ]);
    return stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((path) => ({ path, manufacturer: 'Windows COM Port' }));
  } catch {
    return [];
  }
}

export async function readWeighingScale(portPath: string, baudRate = 9600): Promise<number> {
  if (process.platform !== 'win32') {
    throw new Error('RS-232 scale reading is supported on Windows COM ports');
  }
  const safePort = portPath.replace(/[^a-zA-Z0-9]/g, '');
  const psScript = `
    $port = New-Object System.IO.Ports.SerialPort '${safePort}', ${Number(baudRate) || 9600}, 'None', 8, 'One'
    $port.ReadTimeout = 2500
    $port.Open()
    try {
      $line = $port.ReadLine()
      Write-Output $line
    } finally {
      $port.Close()
    }
  `;
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript]);
  const match = stdout.match(/([0-9]+\.?[0-9]*)\s*(kg|g)?/i);
  if (!match) throw new Error('No weight reading received from scale');
  const val = parseFloat(match[1]);
  return Number.isFinite(val) ? val : 0;
}

export async function sendEscPosPulse(
  portPath: string,
  autoCut: boolean,
  openDrawer: boolean
): Promise<{ sent: boolean; message: string }> {
  if (!portPath || (!autoCut && !openDrawer)) {
    return { sent: false, message: 'No COM port or trigger enabled' };
  }
  if (process.platform !== 'win32') {
    return { sent: false, message: 'Serial ESC/POS pulse is supported on Windows COM ports' };
  }
  const safePort = portPath.replace(/[^a-zA-Z0-9]/g, '');
  const bytes: number[] = [];
  if (openDrawer) {
    // ESC p 0 25 250 (Kick cash drawer pin 2)
    bytes.push(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }
  if (autoCut) {
    // GS V 66 0 (Feed and partial cut)
    bytes.push(0x1d, 0x56, 0x42, 0x00);
  }
  const psScript = `
    $port = New-Object System.IO.Ports.SerialPort '${safePort}', 9600, 'None', 8, 'One'
    $port.Open()
    try {
      [byte[]]$buf = @(${bytes.join(',')})
      $port.Write($buf, 0, $buf.Length)
    } finally {
      $port.Close()
    }
  `;
  await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript]);
  return { sent: true, message: `Sent ESC/POS pulse to ${safePort}` };
}

export async function generateUpiQrDataUrl(
  upiId: string,
  payeeName: string,
  amount: number,
  note: string
): Promise<string> {
  if (!upiId) return '';
  const url = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  return QRCode.toDataURL(url, { width: 180, margin: 1 });
}

export function buildThermalReceiptText(
  voucher: Voucher,
  company: Company,
  widthMm: 58 | 68 | 80 | 88 = 80,
  customCols?: number
): string {
  const cols = customCols || (widthMm === 58 ? 32 : widthMm === 68 ? 42 : widthMm === 88 ? 54 : 48);
  const line = '-'.repeat(cols);
  const center = (s: string) => {
    const t = s.slice(0, cols);
    const pad = Math.max(0, Math.floor((cols - t.length) / 2));
    return ' '.repeat(pad) + t;
  };
  const lr = (left: string, right: string) => {
    const space = Math.max(1, cols - left.length - right.length);
    return left.slice(0, Math.max(1, cols - right.length - 1)) + ' '.repeat(space) + right;
  };

  const rows: string[] = [
    center(company.name.toUpperCase()),
    company.address ? center(company.address) : '',
    company.gstin ? center(`GSTIN: ${company.gstin}`) : '',
    company.phone ? center(`Ph: ${company.phone}`) : '',
    line,
    lr(`No: ${voucher.voucherNo}`, `${voucher.voucherDate} ${voucher.invoiceTime || ''}`.trim()),
    `Party: ${voucher.partyName}`,
    line,
    lr('Item / Qty x Rate', 'Amount'),
    line
  ];

  for (const it of voucher.items) {
    rows.push(it.itemName.slice(0, cols));
    rows.push(
      lr(
        `  ${it.qty} ${it.unit} x ${it.rate.toFixed(2)} (${it.taxRate}%)`,
        it.lineTotal.toFixed(2)
      )
    );
  }

  rows.push(line);
  rows.push(lr('Taxable Value', voucher.subtotal.toFixed(2)));
  if (voucher.totalCgst > 0) rows.push(lr('CGST', voucher.totalCgst.toFixed(2)));
  if (voucher.totalSgst > 0) rows.push(lr('SGST', voucher.totalSgst.toFixed(2)));
  if (voucher.totalIgst > 0) rows.push(lr('IGST', voucher.totalIgst.toFixed(2)));
  rows.push(line);
  rows.push(lr('GRAND TOTAL', formatINR(voucher.grandTotal)));
  rows.push(lr(`Paid (${voucher.paymentMode})`, formatINR(voucher.paidAmount)));
  if (voucher.balanceDue > 0) rows.push(lr('Balance Due', formatINR(voucher.balanceDue)));
  rows.push(line);
  if (voucher.termsAndConditions) {
    for (const tLine of voucher.termsAndConditions.split(/\r?\n/)) {
      if (tLine.trim()) rows.push(center(tLine.trim()));
    }
  } else {
    rows.push(center('Thank You! Visit Again'));
  }
  rows.push(center('Powered by NikiBill'));
  return rows.filter(Boolean).join('\n');
}

export async function printHtmlDocument(
  html: string,
  options?: { escPosComPort?: string; autoCut?: boolean; openCashDrawer?: boolean; silent?: boolean }
): Promise<{ success: boolean; failureReason?: string }> {
  const isSilent = Boolean(options?.silent);
  const win = new BrowserWindow({
    show: !isSilent,
    width: 860,
    height: 980,
    autoHideMenuBar: true,
    title: 'NikiBill — Print Document',
    webPreferences: {
      sandbox: true
    }
  });
  const printScript = `<script>window.addEventListener('afterprint', function(){ window.close(); });</script>`;
  const finalHtml = !isSilent
    ? html.includes('</body>')
      ? html.replace('</body>', `${printScript}</body>`)
      : `${html}${printScript}`
    : html;
  const tempPath = join(app.getPath('temp'), `nikibill-print-${Date.now()}.html`);
  writeFileSync(tempPath, finalHtml, 'utf8');
  const cleanupTemp = () => {
    try {
      if (existsSync(tempPath)) unlinkSync(tempPath);
    } catch {
      // ignore temp cleanup error
    }
  };
  try {
    await win.loadFile(tempPath);
  } catch (err) {
    cleanupTemp();
    if (!win.isDestroyed()) win.destroy();
    throw err;
  }

  if (isSilent) {
    return new Promise((resolve) => {
      win.webContents.print(
        { silent: true, printBackground: true },
        async (success, failureReason) => {
          cleanupTemp();
          if (!win.isDestroyed()) win.destroy();
          if (success && options?.escPosComPort && (options.autoCut || options.openCashDrawer)) {
            try {
              await sendEscPosPulse(
                options.escPosComPort,
                Boolean(options.autoCut),
                Boolean(options.openCashDrawer)
              );
            } catch (err) {
              console.warn('[NikiBill] ESC/POS pulse warning:', err);
            }
          }
          resolve({ success, failureReason });
        }
      );
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = async (success: boolean, failureReason?: string) => {
      if (settled) return;
      settled = true;
      cleanupTemp();
      if (success && options?.escPosComPort && (options.autoCut || options.openCashDrawer)) {
        try {
          await sendEscPosPulse(
            options.escPosComPort,
            Boolean(options.autoCut),
            Boolean(options.openCashDrawer)
          );
        } catch (err) {
          console.warn('[NikiBill] ESC/POS pulse warning:', err);
        }
      }
      resolve({ success, failureReason });
    };

    win.on('closed', () => {
      void finish(true);
    });

    win.focus();
    win.webContents
      .executeJavaScript('window.print()', true)
      .catch((err) => {
        console.warn('[NikiBill] window.print() error:', err);
        if (!win.isDestroyed()) win.destroy();
        void finish(false, err instanceof Error ? err.message : String(err));
      });
  });
}

export function parseBillText(rawText: string): OcrParsedBill {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const gstinMatch = rawText.match(/[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}/i);
  const invMatch = rawText.match(/(?:inv(?:oice)?|bill)\s*(?:no|#|:)?\s*([A-Z0-9\-\/]+)/i);
  const dateMatch = rawText.match(/(\d{2}[\/\-]\d{2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2})/);
  const totalMatch = rawText.match(
    /(?:grand\s*total|net\s*amount|total\s*payable|total)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([0-9,]+\.?[0-9]*)/i
  );

  const parsedItems: OcrParsedBill['items'] = [];
  for (const line of lines) {
    const m = line.match(
      /^(.+?)\s+(\d+(?:\.\d+)?)\s+(?:x|@)?\s*([0-9,]+\.?[0-9]*)\s+([0-9,]+\.?[0-9]*)$/
    );
    if (m) {
      parsedItems.push({
        name: m[1].trim(),
        qty: parseFloat(m[2]),
        rate: parseFloat(m[3].replace(/,/g, '')),
        amount: parseFloat(m[4].replace(/,/g, ''))
      });
    }
  }

  return {
    rawText,
    vendorName: lines[0] ?? 'Scanned Vendor',
    vendorGstin: gstinMatch ? gstinMatch[0].toUpperCase() : '',
    invoiceNo: invMatch ? invMatch[1] : '',
    invoiceDate: dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10),
    grandTotal: totalMatch ? parseFloat(totalMatch[1].replace(/,/g, '')) : 0,
    items: parsedItems
  };
}

export async function runOfflineOcr(imageDataUrl: string): Promise<OcrParsedBill> {
  const worker = await createWorker('eng');
  try {
    const { data } = await worker.recognize(imageDataUrl);
    return parseBillText(data.text);
  } finally {
    await worker.terminate();
  }
}

export async function backupDatabase(destPath: string): Promise<void> {
  const sqlite = getRawSqlite();
  await sqlite.backup(destPath);
}

export async function runAutoBackupFolder(): Promise<string> {
  const dir = getBackupDir();
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const file = join(dir, `nikibill-auto-${new Date().toISOString().slice(0, 10)}.db`);
  await backupDatabase(file);
  return file;
}
