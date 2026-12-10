import React, { useEffect, useState } from 'react';
import JsBarcode from 'jsbarcode';
import {
  AlertTriangle,
  Barcode,
  CalendarCheck,
  CheckCircle2,
  DatabaseBackup,
  FileSpreadsheet,
  FolderSync,
  Library,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  UserCog,
  Users
} from 'lucide-react';
import type {
  AuditLogEntry,
  Company,
  DataVerificationIssue,
  Item,
  RecycleBinEntry,
  Salesman
} from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { appAlert } from '../components/DialogProvider';

export type UtilityTabId =
  | 'IMPORT_ITEMS'
  | 'BULK_UPDATE'
  | 'BARCODE_GEN'
  | 'IMPORT_PARTIES'
  | 'TALLY'
  | 'SALESMEN'
  | 'VERIFY'
  | 'RECYCLE_BIN'
  | 'CLOSE_FY'
  | 'SYNC_BACKUP'
  | 'AUDIT';

interface UtilitiesPageProps {
  company: Company;
  initialTab?: UtilityTabId;
  onCompanyUpdated: () => Promise<void>;
  onNavigateSettings: () => void;
}

export const UtilitiesPage: React.FC<UtilitiesPageProps> = ({
  company,
  initialTab = 'IMPORT_ITEMS',
  onCompanyUpdated,
  onNavigateSettings
}) => {
  const [tab, setTab] = useState<UtilityTabId>(initialTab);
  const [items, setItems] = useState<Item[]>([]);
  const [editedRows, setEditedRows] = useState<Record<number, Partial<Item>>>({});
  const [selectedBarcodeIds, setSelectedBarcodeIds] = useState<number[]>([]);
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [newSalesmanName, setNewSalesmanName] = useState('');
  const [newSalesmanPhone, setNewSalesmanPhone] = useState('');
  const [newSalesmanComm, setNewSalesmanComm] = useState(0);
  const [verifyIssues, setVerifyIssues] = useState<DataVerificationIssue[]>([]);
  const [recycleItems, setRecycleItems] = useState<RecycleBinEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Barcode Batch Import
  const [batchCodes, setBatchCodes] = useState('');
  const [nextFyStart, setNextFyStart] = useState('2027-04-01');
  const [nextFyEnd, setNextFyEnd] = useState('2028-03-31');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = async () => {
    const [it, sm, rb, al] = await Promise.all([
      window.nikibill.item.list(company.id),
      window.nikibill.salesman.list(company.id),
      window.nikibill.recycle.list(company.id),
      window.nikibill.audit.list(company.id)
    ]);
    setItems(it);
    setSalesmen(sm);
    setRecycleItems(rb);
    setAuditLogs(al);
  };

  useEffect(() => {
    load();
  }, [company.id]);

  const printBarcodeLabels = () => {
    const chosen = items.filter((i) => selectedBarcodeIds.includes(i.id));
    if (chosen.length === 0) {
      void appAlert('Select at least one item to print barcode stickers.', { variant: 'warning' });
      return;
    }
    const cards = chosen
      .map((it) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const code = it.barcode || it.sku || `NB${it.id}`;
        JsBarcode(svg, code, { format: 'CODE128', width: 1.5, height: 42, displayValue: true });
        return `<div style="border:1px dashed #9ca3af;padding:8px;width:180px;text-align:center;font-family:Arial,sans-serif;font-size:11px;">
          <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${it.name}</div>
          ${svg.outerHTML}
          <div>MRP: ₹${it.mrp} | <b>Sale: ₹${it.salePrice}</b></div>
        </div>`;
      })
      .join('');
    const html = `<!doctype html><html><body style="display:flex;flex-wrap:wrap;gap:8px;padding:12px;">${cards}</body></html>`;
    window.nikibill.hw.printHtml(html);
  };

  return (
    <>
      <div className="card" style={{ padding: '10px 16px' }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {[
            { id: 'IMPORT_ITEMS', label: 'Import / Export Items' },
            { id: 'BULK_UPDATE', label: 'Update Items in Bulk' },
            { id: 'BARCODE_GEN', label: 'Barcode Generator' },
            { id: 'IMPORT_PARTIES', label: 'Import Parties' },
            { id: 'TALLY', label: 'Tally Import/Export' },
            { id: 'SALESMEN', label: 'Track Salesmen' },
            { id: 'VERIFY', label: 'Verify My Data' },
            { id: 'RECYCLE_BIN', label: `Recycle Bin (${recycleItems.length})` },
            { id: 'SYNC_BACKUP', label: 'Sync & Backup' },
            { id: 'AUDIT', label: 'Audit Trail' },
            { id: 'CLOSE_FY', label: 'Close FY' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id as UtilityTabId)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'IMPORT_ITEMS' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="kpi-grid">
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Barcode size={18} color="#f59e0b" /> Import From Barcode
                </strong>
                <span className="badge badge-success">Recommended</span>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ax-text-muted)' }}>
                Scan or paste multiple barcodes (one per line: <code>Barcode, Item Name, Sale Price</code>) for instant catalog creation.
              </p>
              <textarea
                className="textarea"
                rows={4}
                placeholder={'01018837, 1 MTR LINING, 55\n38654569316, 10 PART PAVADAI, 380'}
                value={batchCodes}
                onChange={(e) => setBatchCodes(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-amber"
                onClick={async () => {
                  const lines = batchCodes.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                  let count = 0;
                  for (const line of lines) {
                    const [code, nm, price] = line.split(',').map((s) => s.trim());
                    if (!code) continue;
                    await window.nikibill.item.upsert({
                      companyId: company.id,
                      name: nm || `Item ${code}`,
                      barcode: code,
                      sku: code,
                      salePrice: parseFloat(price || '0') || 0
                    });
                    count++;
                  }
                  setBatchCodes('');
                  await load();
                  void appAlert(`Imported ${count} items from barcode batch.`, { variant: 'success' });
                }}
              >
                Import Barcode Batch
              </button>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileSpreadsheet size={18} color="#16a34a" /> Import / Export Excel (.xlsx)
              </strong>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ax-text-muted)' }}>
                Supports Vyapar&apos;s exact <code>Export Items.xlsx</code> schema (<code>Item name*</code>, <code>Item code</code>, <code>Category</code>, <code>HSN</code>, <code>Default Mrp</code>, <code>Sale price</code>, <code>Purchase price</code>, <code>Current stock quantity</code>, <code>Minimum stock quantity</code>, <code>Base Unit (x)</code>, <code>Tax Rate</code>).
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const res = await window.nikibill.excel.importItems(company.id);
                  if (res) {
                    await load();
                    void appAlert(`Imported ${res.imported} new items, updated ${res.updated}, skipped ${res.skipped}.`, { variant: 'success' });
                  }
                }}
              >
                <Upload size={15} /> Import From Excel (.xlsx / .csv)
              </button>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  const res = await window.nikibill.excel.exportItems(company.id);
                  if (res) void appAlert(`Exported ${res.count} items to ${res.filePath}`, { variant: 'success' });
                }}
              >
                <FileSpreadsheet size={15} /> Export Items (Export Items.xlsx)
              </button>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Library size={18} color="var(--ax-accent)" /> Import From Vyapar Library
              </strong>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ax-text-muted)' }}>
                Pre-populated retail industry catalog presets with HSN, units &amp; GST rates.
              </p>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  const res = await window.nikibill.excel.importLibraryPreset(
                    company.id,
                    'TEXTILE_GARMENTS'
                  );
                  await load();
                  void appAlert(`Added ${res.imported} Textile & Garment items (${res.skipped} already existed).`, { variant: 'success' });
                }}
              >
                Load Textile &amp; Garments Preset
              </button>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  const res = await window.nikibill.excel.importLibraryPreset(
                    company.id,
                    'GROCERY_SUPERMARKET'
                  );
                  await load();
                  void appAlert(`Added ${res.imported} Grocery & Supermarket items (${res.skipped} already existed).`, { variant: 'success' });
                }}
              >
                Load Grocery &amp; Supermarket Preset
              </button>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn" onClick={onNavigateSettings}>
              <UserCog size={15} /> Set Up My Business &amp; Settings
            </button>
          </div>
        </div>
      ) : tab === 'BULK_UPDATE' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Update Items In Bulk ({items.length})</h3>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const payload = Object.entries(editedRows).map(([id, patch]) => ({
                  id: Number(id),
                  ...patch
                }));
                if (payload.length === 0) {
                  void appAlert('No rows modified.', { variant: 'info' });
                  return;
                }
                const count = await window.nikibill.item.bulkUpdate(payload);
                setEditedRows({});
                await load();
                void appAlert(`Updated ${count} items.`, { variant: 'success' });
              }}
            >
              Save Bulk Changes ({Object.keys(editedRows).length})
            </button>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item Name</th>
                  <th>Category</th>
                  <th>HSN</th>
                  <th>MRP</th>
                  <th>Sale Price</th>
                  <th>Wholesale</th>
                  <th>Purchase Price</th>
                  <th>Tax %</th>
                  <th>Min Stock</th>
                </tr>
              </thead>
              <tbody>
                {items.slice(0, 150).map((it) => {
                  const ed = editedRows[it.id] ?? {};
                  const patch = (p: Partial<Item>) =>
                    setEditedRows((prev) => ({ ...prev, [it.id]: { ...(prev[it.id] ?? {}), ...p } }));
                  return (
                    <tr key={it.id}>
                      <td><strong>{it.name}</strong></td>
                      <td>
                        <input
                          className="input"
                          style={{ width: 110 }}
                          value={ed.category ?? it.category}
                          onChange={(e) => patch({ category: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          className="input"
                          style={{ width: 80 }}
                          value={ed.hsnSac ?? it.hsnSac}
                          onChange={(e) => patch({ hsnSac: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input"
                          style={{ width: 80 }}
                          value={ed.mrp ?? it.mrp}
                          onChange={(e) => patch({ mrp: parseFloat(e.target.value) || 0 })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input"
                          style={{ width: 85 }}
                          value={ed.salePrice ?? it.salePrice}
                          onChange={(e) => patch({ salePrice: parseFloat(e.target.value) || 0 })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input"
                          style={{ width: 85 }}
                          value={ed.wholesalePrice ?? it.wholesalePrice}
                          onChange={(e) => patch({ wholesalePrice: parseFloat(e.target.value) || 0 })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input"
                          style={{ width: 85 }}
                          value={ed.purchasePrice ?? it.purchasePrice}
                          onChange={(e) => patch({ purchasePrice: parseFloat(e.target.value) || 0 })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input"
                          style={{ width: 64 }}
                          value={ed.taxRate ?? it.taxRate}
                          onChange={(e) => patch({ taxRate: parseFloat(e.target.value) || 0 })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="input"
                          style={{ width: 68 }}
                          value={ed.minStockAlert ?? it.minStockAlert}
                          onChange={(e) => patch({ minStockAlert: parseFloat(e.target.value) || 0 })}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'BARCODE_GEN' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Barcode Sticker Sheet Generator</h3>
            <button type="button" className="btn btn-primary" onClick={printBarcodeLabels}>
              <Printer size={15} /> Print Selected Labels ({selectedBarcodeIds.length})
            </button>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Select</th>
                  <th>Item</th>
                  <th>Code / Barcode</th>
                  <th className="num">MRP</th>
                  <th className="num">Sale Price</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedBarcodeIds.includes(it.id)}
                        onChange={(e) =>
                          setSelectedBarcodeIds((prev) =>
                            e.target.checked ? [...prev, it.id] : prev.filter((x) => x !== it.id)
                          )
                        }
                      />
                    </td>
                    <td><strong>{it.name}</strong></td>
                    <td>{it.barcode || it.sku || `NB${it.id}`}</td>
                    <td className="num">{formatINR(it.mrp)}</td>
                    <td className="num">{formatINR(it.salePrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'IMPORT_PARTIES' ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Import Parties from Excel / CSV</h3>
          <p style={{ color: 'var(--ax-text-muted)' }}>
            Import customers &amp; suppliers from any spreadsheet containing <code>Party Name</code>, <code>Phone</code>, <code>GSTIN</code>, <code>Address</code>, and <code>Opening Balance</code>.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              const res = await window.nikibill.excel.importParties(company.id);
              if (res) void appAlert(`Imported ${res.imported}, updated ${res.updated} parties.`, { variant: 'success' });
            }}
          >
            <Upload size={15} /> Choose Excel / CSV File
          </button>
        </div>
      ) : tab === 'TALLY' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ marginTop: 0 }}>Import From Tally &amp; Export To Tally</h3>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const res = await window.nikibill.excel.importTallyXml(company.id);
                if (res) {
                  await load();
                  void appAlert(`Imported ${res.imported} masters from Tally XML.`, { variant: 'success' });
                }
              }}
            >
              <Upload size={15} /> Import From Tally (.xml)
            </button>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const xml = await window.nikibill.report.tallyXml(company.id);
                const p = await window.nikibill.file.saveText(`tally-export-${company.id}.xml`, xml);
                if (p) void appAlert(`Exported Tally XML to ${p}`, { variant: 'success' });
              }}
            >
              <FileSpreadsheet size={15} /> Exports To Tally (.xml)
            </button>
          </div>
        </div>
      ) : tab === 'SALESMEN' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} /> Track Your Salesmen
          </h3>
          <div className="form-grid">
            <input className="input" placeholder="Salesman Name" value={newSalesmanName} onChange={(e) => setNewSalesmanName(e.target.value)} />
            <input className="input" placeholder="Phone" value={newSalesmanPhone} onChange={(e) => setNewSalesmanPhone(e.target.value)} />
            <input type="number" step="0.1" className="input" placeholder="Commission %" value={newSalesmanComm} onChange={(e) => setNewSalesmanComm(parseFloat(e.target.value) || 0)} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (!newSalesmanName.trim()) return;
                await window.nikibill.salesman.upsert({
                  companyId: company.id,
                  name: newSalesmanName.trim(),
                  phone: newSalesmanPhone,
                  commissionPct: newSalesmanComm
                });
                setNewSalesmanName('');
                setNewSalesmanPhone('');
                setNewSalesmanComm(0);
                await load();
              }}
            >
              <Plus size={15} /> Add Salesman
            </button>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th className="num">Commission %</th>
                  <th className="num">Total Sales</th>
                  <th className="num">Est. Commission</th>
                </tr>
              </thead>
              <tbody>
                {salesmen.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.phone || '—'}</td>
                    <td className="num">{s.commissionPct}%</td>
                    <td className="num">{formatINR(s.totalSales ?? 0)}</td>
                    <td className="num">{formatINR(((s.totalSales ?? 0) * s.commissionPct) / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'VERIFY' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={18} /> Verify My Data
            </h3>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => setVerifyIssues(await window.nikibill.data.verify(company.id))}
            >
              <RefreshCw size={15} /> Run Data Integrity Check
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {verifyIssues.map((iss, idx) => (
              <div
                key={idx}
                className="toggle-row"
                style={{
                  borderColor:
                    iss.severity === 'ERROR'
                      ? 'var(--ax-danger)'
                      : iss.severity === 'WARN'
                        ? 'var(--ax-warn)'
                        : 'var(--ax-success)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {iss.severity === 'OK' ? (
                    <CheckCircle2 size={16} color="var(--ax-success)" />
                  ) : (
                    <AlertTriangle size={16} color={iss.severity === 'ERROR' ? 'var(--ax-danger)' : 'var(--ax-warn)'} />
                  )}
                  <div>
                    <strong>{iss.category}:</strong> {iss.message}
                  </div>
                </div>
                <span className={`badge ${iss.severity === 'OK' ? 'badge-success' : iss.severity === 'ERROR' ? 'badge-danger' : 'badge-warn'}`}>
                  {iss.severity}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'RECYCLE_BIN' ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Recycle Bin ({recycleItems.length})</h3>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Name</th>
                  <th>Deleted By</th>
                  <th>Deleted At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recycleItems.map((rb) => (
                  <tr key={rb.id}>
                    <td><span className="badge badge-info">{rb.entityType}</span></td>
                    <td><strong>{rb.displayName}</strong></td>
                    <td>{rb.deletedBy}</td>
                    <td>{rb.deletedAt.slice(0, 16).replace('T', ' ')}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={async () => {
                            await window.nikibill.recycle.restore(rb.id);
                            await load();
                          }}
                        >
                          <RotateCcw size={13} /> Restore
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={async () => {
                            await window.nikibill.recycle.purge(rb.id);
                            await load();
                          }}
                        >
                          <Trash2 size={13} /> Purge
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {recycleItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                      Recycle Bin is empty.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'SYNC_BACKUP' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderSync size={18} /> Sync, Share &amp; Auto Backup (Local Mode)
          </h3>
          <p style={{ margin: 0, color: 'var(--ax-text-muted)' }}>
            Create full local SQLite snapshots or save an instant auto-backup to your NikiBill backups folder.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const path = await window.nikibill.db.autoBackupNow();
                void appAlert(`Auto backup created at:\n${path}`, { variant: 'success' });
              }}
            >
              <DatabaseBackup size={15} /> Run Auto Backup Now
            </button>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const path = await window.nikibill.db.backup();
                if (path) void appAlert(`Saved backup to:\n${path}`, { variant: 'success' });
              }}
            >
              Save Backup to Custom Location...
            </button>
          </div>
        </div>
      ) : tab === 'AUDIT' ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Audit Trail ({auditLogs.length})</h3>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td>{a.createdAt.slice(0, 16).replace('T', ' ')}</td>
                    <td>{a.actor}</td>
                    <td><span className="badge badge-info">{a.action}</span></td>
                    <td>{a.entityType}: {a.entityName}</td>
                    <td>{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarCheck size={18} /> Close Financial Year
          </h3>
          <p style={{ margin: 0, color: 'var(--ax-text-muted)' }}>
            Current Financial Year: <strong>{company.financialYearStart}</strong> to{' '}
            <strong>{company.financialYearEnd}</strong>. Closing the financial year carries forward party balances as opening balances for the new year.
          </p>
          <div className="form-grid" style={{ maxWidth: 480 }}>
            <div>
              <label className="field-label">New FY Start</label>
              <input type="date" className="input" value={nextFyStart} onChange={(e) => setNextFyStart(e.target.value)} />
            </div>
            <div>
              <label className="field-label">New FY End</label>
              <input type="date" className="input" value={nextFyEnd} onChange={(e) => setNextFyEnd(e.target.value)} />
            </div>
          </div>
          <div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                await window.nikibill.company.closeFy(company.id, nextFyStart, nextFyEnd);
                await onCompanyUpdated();
                void appAlert('Financial year rolled forward successfully.', { variant: 'success' });
              }}
            >
              Close Current FY &amp; Roll Forward
            </button>
          </div>
        </div>
      )}
    </>
  );
};
