import * as XLSX from 'xlsx';
import { readFileSync } from 'fs';
import type { ImportSummary, Item, Party, Voucher } from '../../shared/types';
import * as erp from './erpService';

function pickField(row: Record<string, unknown>, keys: string[]): string {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.trim().toLowerCase(), v);
  }
  for (const k of keys) {
    const val = lowerMap.get(k.toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function pickNumber(row: Record<string, unknown>, keys: string[], fallback = 0): number {
  const s = pickField(row, keys).replace(/[₹,\s]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : fallback;
}

export function importItemsFromExcel(companyId: number, filePath: string): ImportSummary {
  const wb = XLSX.readFile(filePath);
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return { imported: 0, updated: 0, skipped: 0, errors: ['Empty workbook'] };

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
    defval: ''
  });
  const existing = erp.listItems(companyId);
  const byCode = new Map<string, Item>();
  const byName = new Map<string, Item>();
  for (const it of existing) {
    if (it.barcode) byCode.set(it.barcode.toLowerCase(), it);
    if (it.sku) byCode.set(it.sku.toLowerCase(), it);
    byName.set(it.name.toLowerCase(), it);
  }

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const name = pickField(r, ['Item name*', 'Item name', 'Item Name', 'Name', 'Product Name']);
    if (!name) {
      skipped++;
      continue;
    }
    try {
      const code = pickField(r, ['Item code', 'Item Code', 'Barcode', 'SKU', 'Code']);
      const category = pickField(r, ['Category', 'Item Category', 'Group']) || 'General';
      const hsn = pickField(r, ['HSN', 'HSN/SAC', 'HSN Code', 'SAC']);
      const mrp = pickNumber(r, ['Default Mrp', 'MRP', 'Default MRP'], 0);
      const salePrice = pickNumber(r, ['Sale price', 'Sale Price', 'Selling Price', 'Rate'], mrp);
      const purchasePrice = pickNumber(r, ['Purchase price', 'Purchase Price', 'Cost Price'], 0);
      const stockQty = pickNumber(r, [
        'Current stock quantity',
        'Current Stock',
        'Opening Stock',
        'Stock Quantity',
        'Quantity'
      ], 0);
      const minStockAlert = pickNumber(r, ['Minimum stock quantity', 'Min Stock', 'Min Stock Alert'], 5);
      const baseUnit = (pickField(r, ['Base Unit (x)', 'Base Unit', 'Unit', 'UOM']) || 'PCS').toUpperCase();
      const taxRate = pickNumber(r, ['Tax Rate', 'GST %', 'GST', 'Tax %'], 18);
      const wholesalePrice = pickNumber(r, ['Wholesale Price', 'Wholesale'], salePrice);

      const match =
        (code ? byCode.get(code.toLowerCase()) : undefined) ?? byName.get(name.toLowerCase());

      const saved = erp.upsertItem({
        id: match?.id,
        companyId,
        name,
        type: 'PRODUCT',
        sku: code || match?.sku || '',
        barcode: code || match?.barcode || '',
        hsnSac: hsn,
        category,
        baseUnit,
        mrp,
        salePrice,
        wholesalePrice,
        purchasePrice,
        stockQty,
        minStockAlert,
        taxRate
      });
      if (match) updated++;
      else {
        imported++;
        byName.set(saved.name.toLowerCase(), saved);
        if (saved.barcode) byCode.set(saved.barcode.toLowerCase(), saved);
      }
    } catch (err) {
      errors.push(`Row ${i + 2}: ${err instanceof Error ? err.message : String(err)}`);
      skipped++;
    }
  }

  return { imported, updated, skipped, errors };
}

export function exportItemsToExcel(companyId: number, destPath: string): number {
  const items = erp.listItems(companyId);
  const rows = items.map((it) => ({
    'Item name*': it.name,
    'Item code': it.barcode || it.sku || '',
    Category: it.category || 'General',
    HSN: it.hsnSac || '',
    'Default Mrp': it.mrp || 0,
    'Sale price': it.salePrice || 0,
    'Purchase price': it.purchasePrice || 0,
    'Current stock quantity': it.stockQty || 0,
    'Minimum stock quantity': it.minStockAlert || 0,
    'Base Unit (x)': it.baseUnit || 'PCS',
    'Tax Rate': it.taxRate || 0
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Items');
  XLSX.writeFile(wb, destPath);
  return rows.length;
}

export function importPartiesFromExcel(companyId: number, filePath: string): ImportSummary {
  const wb = XLSX.readFile(filePath);
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return { imported: 0, updated: 0, skipped: 0, errors: ['Empty workbook'] };

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
    defval: ''
  });
  const existing = erp.listParties(companyId);
  const byName = new Map(existing.map((p) => [p.name.toLowerCase(), p]));

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const name = pickField(r, ['Party Name*', 'Party Name', 'Name', 'Customer Name']);
    if (!name) {
      skipped++;
      continue;
    }
    try {
      const phone = pickField(r, ['Phone', 'Phone No', 'Mobile', 'Contact']);
      const email = pickField(r, ['Email', 'Email ID']);
      const gstin = pickField(r, ['GSTIN', 'GST No']).toUpperCase();
      const billingAddress = pickField(r, ['Address', 'Billing Address']);
      const groupName = pickField(r, ['Group', 'Party Group', 'Category']) || 'General';
      const typeRaw = pickField(r, ['Type', 'Party Type']).toUpperCase();
      const type: Party['type'] =
        typeRaw === 'SUPPLIER' ? 'SUPPLIER' : typeRaw === 'BOTH' ? 'BOTH' : 'CUSTOMER';
      const openingBalance = pickNumber(r, ['Opening Balance', 'Balance', 'Receivable'], 0);

      const match = byName.get(name.toLowerCase());
      erp.upsertParty({
        id: match?.id,
        companyId,
        name,
        type,
        groupName,
        phone,
        email,
        gstin,
        billingAddress,
        shippingAddress: billingAddress,
        openingBalance
      });
      if (match) updated++;
      else imported++;
    } catch (err) {
      errors.push(`Row ${i + 2}: ${err instanceof Error ? err.message : String(err)}`);
      skipped++;
    }
  }

  return { imported, updated, skipped, errors };
}

export function exportPartyLedgerToExcel(
  partyName: string,
  vouchers: Voucher[],
  destPath: string
): number {
  const rows = vouchers.map((v) => ({
    Type: v.voucherType.replace(/_/g, ' '),
    Number: v.voucherNo,
    Date: v.voucherDate,
    Total: v.grandTotal,
    Paid: v.paidAmount,
    'Balance/Unused': v.balanceDue,
    'Due Date': v.dueDate || '',
    Status: v.status
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, partyName.slice(0, 28) || 'Statement');
  XLSX.writeFile(wb, destPath);
  return rows.length;
}

const LIBRARY_PRESETS: Record<
  string,
  Array<{
    name: string;
    code: string;
    category: string;
    hsn: string;
    unit: string;
    mrp: number;
    salePrice: number;
    purchasePrice: number;
    taxRate: number;
  }>
> = {
  TEXTILE_GARMENTS: [
    { name: '1 MTR LINING', code: 'TEX-1001', category: 'lining', hsn: '5407', unit: 'METERS', mrp: 65, salePrice: 55, purchasePrice: 36, taxRate: 5 },
    { name: 'COTTON POPLIN FALLS', code: 'TEX-1002', category: 'lining', hsn: '5208', unit: 'PIECES', mrp: 45, salePrice: 35, purchasePrice: 22, taxRate: 5 },
    { name: '10 PART PAVADAI', code: 'TEX-1003', category: 'PAVADAI', hsn: '6204', unit: 'PIECES', mrp: 450, salePrice: 380, purchasePrice: 260, taxRate: 5 },
    { name: 'LADIES TOPS KURTI', code: 'TEX-1004', category: 'TOPS', hsn: '6206', unit: 'PIECES', mrp: 699, salePrice: 550, purchasePrice: 380, taxRate: 5 },
    { name: 'KNIGHT DRESS COTTON', code: 'TEX-1005', category: 'KNIGHT DRESS', hsn: '6208', unit: 'PIECES', mrp: 520, salePrice: 440, purchasePrice: 300, taxRate: 5 },
    { name: 'FANCY GIFT BOX PACK', code: 'TEX-1006', category: 'GIFT BOX', hsn: '4819', unit: 'NUMBERS', mrp: 120, salePrice: 95, purchasePrice: 60, taxRate: 12 },
    { name: 'LADIES FANCY SANDALS', code: 'TEX-1007', category: 'SANDALS', hsn: '6402', unit: 'PIECES', mrp: 599, salePrice: 480, purchasePrice: 320, taxRate: 12 }
  ],
  GROCERY_SUPERMARKET: [
    { name: 'Ponni Boiled Rice 25kg', code: 'GRC-2001', category: 'Grains', hsn: '1006', unit: 'PKT', mrp: 1650, salePrice: 1520, purchasePrice: 1380, taxRate: 5 },
    { name: 'Idhayam Gingelly Oil 1L', code: 'GRC-2002', category: 'Oils', hsn: '1515', unit: 'PCS', mrp: 390, salePrice: 365, purchasePrice: 330, taxRate: 5 },
    { name: 'Aachi Sambar Powder 200g', code: 'GRC-2003', category: 'Spices', hsn: '0910', unit: 'PKT', mrp: 88, salePrice: 80, purchasePrice: 68, taxRate: 5 }
  ]
};

export function importVyaparLibraryPreset(companyId: number, presetKey: string): ImportSummary {
  const preset = LIBRARY_PRESETS[presetKey] ?? LIBRARY_PRESETS.TEXTILE_GARMENTS;
  const existingNames = new Set(erp.listItems(companyId).map((i) => i.name.toLowerCase()));
  let imported = 0;
  let skipped = 0;
  for (const row of preset) {
    if (existingNames.has(row.name.toLowerCase())) {
      skipped++;
      continue;
    }
    erp.upsertItem({
      companyId,
      name: row.name,
      sku: row.code,
      barcode: row.code,
      category: row.category,
      hsnSac: row.hsn,
      baseUnit: row.unit,
      mrp: row.mrp,
      salePrice: row.salePrice,
      purchasePrice: row.purchasePrice,
      taxRate: row.taxRate,
      stockQty: 0,
      minStockAlert: 5
    });
    imported++;
  }
  return { imported, updated: 0, skipped, errors: [] };
}

export function importFromTallyXml(companyId: number, filePath: string): ImportSummary {
  const xml = readFileSync(filePath, 'utf8');
  let imported = 0;
  const ledgerMatches = xml.matchAll(/<LEDGER\s+NAME="([^"]+)"[^>]*>([\s\S]*?)<\/LEDGER>/gi);
  for (const m of ledgerMatches) {
    const name = m[1].trim();
    const body = m[2];
    const parent = (body.match(/<PARENT>([^<]+)<\/PARENT>/i)?.[1] ?? '').toLowerCase();
    const gstin = body.match(/<PARTYGSTIN>([^<]+)<\/PARTYGSTIN>/i)?.[1] ?? '';
    const phone = body.match(/<LEDGERPHONE>([^<]+)<\/LEDGERPHONE>/i)?.[1] ?? '';
    const type = parent.includes('creditor') ? 'SUPPLIER' : 'CUSTOMER';
    erp.upsertParty({ companyId, name, type, gstin, phone });
    imported++;
  }

  const itemMatches = xml.matchAll(/<STOCKITEM\s+NAME="([^"]+)"[^>]*>([\s\S]*?)<\/STOCKITEM>/gi);
  for (const m of itemMatches) {
    const name = m[1].trim();
    const body = m[2];
    const unit = (body.match(/<BASEUNITS>([^<]+)<\/BASEUNITS>/i)?.[1] ?? 'PCS').trim().toUpperCase();
    const hsn = body.match(/<HSNCODE>([^<]+)<\/HSNCODE>/i)?.[1] ?? '';
    erp.upsertItem({ companyId, name, baseUnit: unit, hsnSac: hsn });
    imported++;
  }
  return { imported, updated: 0, skipped: 0, errors: [] };
}
