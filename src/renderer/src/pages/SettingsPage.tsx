import React, { useEffect, useState } from 'react';
import {
  Building2,
  Database,
  FolderOpen,
  ImagePlus,
  Keyboard,
  Package,
  Palette,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  Users
} from 'lucide-react';
import {
  DEFAULT_FIRM_SETTINGS,
  DEFAULT_KEYBOARD_SHORTCUTS,
  type AstryxThemeName,
  type ColorSchemeMode,
  type Company,
  type FirmSettings,
  type InvoiceTemplate,
  type KeyboardShortcutsConfig,
  type StorageLocations
} from '../../../shared/types';
import { INDIAN_STATES } from '../../../shared/gst';
import { appAlert, appConfirm } from '../components/DialogProvider';

interface SettingsPageProps {
  company: Company;
  companies: Company[];
  onCompanyUpdated: () => Promise<void>;
  astryxTheme: AstryxThemeName;
  onAstryxThemeChange: (t: AstryxThemeName) => void;
  colorScheme: ColorSchemeMode;
  onColorSchemeChange: (m: ColorSchemeMode) => void;
}

const ZOOM_STEPS = [70, 80, 90, 100, 110, 115, 120, 130];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  company,
  companies,
  onCompanyUpdated,
  astryxTheme,
  onAstryxThemeChange,
  colorScheme,
  onColorSchemeChange
}) => {
  const [tab, setTab] = useState<'GENERAL' | 'TRANSACTION' | 'PRINT' | 'TAX_PARTY_ITEM' | 'PROFILE'>(
    'GENERAL'
  );
  const [s, setS] = useState<FirmSettings>(company.settings ?? DEFAULT_FIRM_SETTINGS);
  const [ports, setPorts] = useState<Array<{ path: string; manufacturer?: string }>>([]);

  // Company profile fields
  const [name, setName] = useState(company.name);
  const [gstin, setGstin] = useState(company.gstin);
  const [stateCode, setStateCode] = useState(company.stateCode);
  const [address, setAddress] = useState(company.address);
  const [phone, setPhone] = useState(company.phone);
  const [email, setEmail] = useState(company.email);
  const [upiId, setUpiId] = useState(company.upiId);
  const [fyStart, setFyStart] = useState(company.financialYearStart);
  const [fyEnd, setFyEnd] = useState(company.financialYearEnd);
  const [invoicePrefix, setInvoicePrefix] = useState(company.invoicePrefix);
  const [defaultTemplate, setDefaultTemplate] = useState<InvoiceTemplate>(company.defaultTemplate);
  const [logoDataUrl, setLogoDataUrl] = useState(company.logoDataUrl ?? '');

  // Storage & Shortcuts
  const [newFirmName, setNewFirmName] = useState('');
  const [storageLoc, setStorageLoc] = useState<StorageLocations | null>(null);
  const [capturingShortcut, setCapturingShortcut] = useState<keyof KeyboardShortcutsConfig | null>(null);

  useEffect(() => {
    setS(company.settings ?? DEFAULT_FIRM_SETTINGS);
    setName(company.name);
    setGstin(company.gstin);
    setStateCode(company.stateCode);
    setAddress(company.address);
    setPhone(company.phone);
    setEmail(company.email);
    setUpiId(company.upiId);
    setFyStart(company.financialYearStart);
    setFyEnd(company.financialYearEnd);
    setInvoicePrefix(company.invoicePrefix);
    setDefaultTemplate(company.defaultTemplate);
    setLogoDataUrl(company.logoDataUrl ?? '');
    window.nikibill.storage.getLocations().then(setStorageLoc).catch(() => {});
    window.nikibill.hw.listPorts().then(setPorts).catch(() => setPorts([]));
  }, [company]);

  const saveSettings = async (next: FirmSettings, alertSaved = true) => {
    setS(next);
    await window.nikibill.company.saveSettings(company.id, next);
    await onCompanyUpdated();
    if (alertSaved) void appAlert('Settings saved!', { variant: 'success' });
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    await window.nikibill.company.upsert({
      id: company.id,
      name,
      gstin,
      stateCode,
      stateName: INDIAN_STATES[stateCode] ?? 'Tamil Nadu',
      address,
      phone,
      email,
      upiId,
      financialYearStart: fyStart,
      financialYearEnd: fyEnd,
      invoicePrefix,
      defaultTemplate,
      logoDataUrl
    });
    await onCompanyUpdated();
    void appAlert('Business Profile saved!', { variant: 'success' });
  };

  const Toggle = ({
    label,
    checked,
    onChange
  }: {
    label: string;
    checked: boolean;
    onChange: (v: boolean) => void;
  }) => (
    <label className="toggle-row" style={{ cursor: 'pointer' }}>
      <span style={{ fontSize: 13 }}>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {[
            { id: 'GENERAL', label: 'General', icon: <Sliders size={14} /> },
            { id: 'TRANSACTION', label: 'Transaction', icon: <Receipt size={14} /> },
            { id: 'PRINT', label: 'Thermal & Regular Print', icon: <Printer size={14} /> },
            { id: 'TAX_PARTY_ITEM', label: 'Taxes, Party & Item', icon: <Package size={14} /> },
            { id: 'PROFILE', label: 'Firm Profile & Staff', icon: <Building2 size={14} /> }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${tab === t.id ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => setTab(t.id as typeof tab)}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => saveSettings(s)}>
          Save Settings
        </button>
      </div>

      {tab === 'GENERAL' ? (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Application &amp; Security</h3>
            <div className="form-grid">
              <Toggle
                label="Enable Passcode Lock"
                checked={s.enablePasscode}
                onChange={(v) => setS({ ...s, enablePasscode: v })}
              />
              {s.enablePasscode ? (
                <div>
                  <label className="field-label">App Passcode</label>
                  <input
                    className="input"
                    value={s.passcode}
                    onChange={(e) => setS({ ...s, passcode: e.target.value })}
                  />
                </div>
              ) : null}
              <div>
                <label className="field-label">Business Currency</label>
                <input
                  className="input"
                  value={s.currencySymbol}
                  onChange={(e) => setS({ ...s, currencySymbol: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Decimal Places</label>
                <select
                  className="select"
                  value={s.decimalPlaces}
                  onChange={(e) => setS({ ...s, decimalPlaces: Number(e.target.value) as 0 | 2 })}
                >
                  <option value={2}>2 Decimals (0.00)</option>
                  <option value={0}>0 Decimals (Rounded)</option>
                </select>
              </div>
              <Toggle
                label="GSTIN Number Display"
                checked={s.showGstin}
                onChange={(v) => setS({ ...s, showGstin: v })}
              />
              <Toggle
                label="Stop Sale on Negative Stock"
                checked={s.stopSaleOnNegativeStock}
                onChange={(v) => setS({ ...s, stopSaleOnNegativeStock: v })}
              />
              <Toggle
                label="Block New Items/Parties from Txn Form"
                checked={s.blockNewItemsPartiesFromTxn}
                onChange={(v) => setS({ ...s, blockNewItemsPartiesFromTxn: v })}
              />
              <Toggle
                label="Godown Management & Stock Transfer"
                checked={s.godownManagementEnabled}
                onChange={(v) => setS({ ...s, godownManagementEnabled: v })}
              />
              <Toggle
                label="Audit Trail Logging"
                checked={s.auditTrailEnabled}
                onChange={(v) => setS({ ...s, auditTrailEnabled: v })}
              />
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={18} /> Multi-Firm Management
            </h3>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={s.multiFirmEnabled}
                  onChange={(e) => setS({ ...s, multiFirmEnabled: e.target.checked })}
                />
                Multi Firm Enabled
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input"
                  style={{ width: 200 }}
                  placeholder="New Firm Name..."
                  value={newFirmName}
                  onChange={(e) => setNewFirmName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    if (!newFirmName.trim()) return;
                    const created = await window.nikibill.company.upsert({
                      name: newFirmName.trim()
                    });
                    await window.nikibill.company.switch(created.id);
                    setNewFirmName('');
                    await onCompanyUpdated();
                  }}
                >
                  <Plus size={15} /> Add Firm
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {companies.map((c) => (
                <div key={c.id} className="toggle-row" style={{ cursor: 'pointer' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="active-firm-radio"
                      checked={c.id === company.id}
                      onChange={async () => {
                        await window.nikibill.company.switch(c.id);
                        await onCompanyUpdated();
                      }}
                    />
                    <span>
                      <strong>{c.name}</strong> ({c.financialYearStart.slice(0, 4)}-
                      {c.financialYearEnd.slice(2, 4)})
                      {c.id === company.id ? (
                        <span className="badge badge-success" style={{ marginInlineStart: 8 }}>
                          DEFAULT / ACTIVE
                        </span>
                      ) : null}
                    </span>
                  </label>
                  {companies.length > 1 ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      title={`Delete ${c.name}`}
                      onClick={async () => {
                        const ok = await appConfirm(`Delete business firm "${c.name}"?`, {
                          title: 'Delete Business Firm',
                          variant: 'danger',
                          confirmText: 'Delete'
                        });
                        if (!ok) return;
                        try {
                          await window.nikibill.company.delete(c.id);
                          await onCompanyUpdated();
                        } catch (err) {
                          await appAlert(err instanceof Error ? err.message : String(err), {
                            variant: 'danger'
                          });
                        }
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Backup, More Transactions &amp; Screen Zoom</h3>
            <div className="form-grid">
              <Toggle
                label="Auto Backup Daily"
                checked={s.autoBackupEnabled}
                onChange={(v) => setS({ ...s, autoBackupEnabled: v })}
              />
              <div>
                <label className="field-label">Auto Backup Interval (days)</label>
                <input
                  type="number"
                  className="input"
                  value={s.autoBackupDays}
                  onChange={(e) => setS({ ...s, autoBackupDays: parseInt(e.target.value, 10) || 1 })}
                />
              </div>
              <Toggle
                label="Estimate / Quotation"
                checked={s.enableEstimate}
                onChange={(v) => setS({ ...s, enableEstimate: v })}
              />
              <Toggle
                label="Proforma Invoice"
                checked={s.enableProforma}
                onChange={(v) => setS({ ...s, enableProforma: v })}
              />
              <Toggle
                label="Sale / Purchase Orders"
                checked={s.enableOrders}
                onChange={(v) => setS({ ...s, enableOrders: v })}
              />
              <Toggle
                label="Delivery Challan"
                checked={s.enableChallan}
                onChange={(v) => setS({ ...s, enableChallan: v })}
              />
              <Toggle
                label="Other Income"
                checked={s.enableOtherIncome}
                onChange={(v) => setS({ ...s, enableOtherIncome: v })}
              />
              <Toggle
                label="Fixed Assets"
                checked={s.enableFixedAssets}
                onChange={(v) => setS({ ...s, enableFixedAssets: v })}
              />
            </div>

            <div style={{ marginTop: 14, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="field-label" style={{ margin: 0 }}>
                Screen Zoom ({s.screenZoom}%):
              </span>
              <input
                type="range"
                min={0}
                max={ZOOM_STEPS.length - 1}
                value={Math.max(0, ZOOM_STEPS.indexOf(s.screenZoom))}
                onChange={(e) =>
                  setS({ ...s, screenZoom: ZOOM_STEPS[Number(e.target.value)] ?? 100 })
                }
              />
              <span>{ZOOM_STEPS.join('% • ')}%</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={async () => {
                  await window.nikibill.windowControls.setZoomFactor(s.screenZoom / 100);
                  await saveSettings(s, false);
                }}
              >
                Apply Zoom
              </button>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Palette size={18} /> Appearance &amp; Database Backup
            </h3>
            <div className="form-grid">
              <div>
                <label className="field-label">Astryx Theme</label>
                <select
                  className="select"
                  value={astryxTheme}
                  onChange={(e) => onAstryxThemeChange(e.target.value as AstryxThemeName)}
                >
                  <option value="neutral">Neutral (Enterprise Default)</option>
                  <option value="daily">Daily (Teal)</option>
                  <option value="matcha">Matcha (Green)</option>
                  <option value="butter">Butter (Warm Amber)</option>
                  <option value="chocolate">Chocolate (Espresso)</option>
                  <option value="stone">Stone (Minimalist)</option>
                </select>
              </div>
              <div>
                <label className="field-label">Color Scheme</label>
                <select
                  className="select"
                  value={colorScheme}
                  onChange={(e) => onColorSchemeChange(e.target.value as ColorSchemeMode)}
                >
                  <option value="system">System</option>
                  <option value="light">Light Mode</option>
                  <option value="dark">Dark Mode</option>
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    const p = await window.nikibill.db.backup();
                    if (p) void appAlert(`Database backed up to ${p}`, { variant: 'success' });
                  }}
                >
                  <Database size={15} /> Backup SQLite Now
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FolderOpen size={18} /> Backup &amp; Current Saving Location
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div className="field-label" style={{ marginBottom: 2 }}>Current Data Saving Location (nikibill.db)</div>
                  <code style={{ fontSize: 12, color: 'var(--ax-text-muted)' }}>
                    {storageLoc?.dbPath || 'Loading...'}
                  </code>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={async () => {
                    const ok = await appConfirm(
                      'Changing the data saving location will copy your current database to the new folder and relaunch NikiBill. Continue?',
                      { title: 'Change Saving Location', variant: 'warning', confirmText: 'Choose Folder' }
                    );
                    if (!ok) return;
                    const updated = await window.nikibill.storage.changeDataDir();
                    if (updated) {
                      setStorageLoc(updated);
                      await appAlert(`Data moved to ${updated.dbPath}. NikiBill will now restart.`, {
                        variant: 'success'
                      });
                      await window.nikibill.app.relaunch();
                    }
                  }}
                >
                  <FolderOpen size={14} /> Change Data Folder
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div className="field-label" style={{ marginBottom: 2 }}>Auto-Backup Folder</div>
                  <code style={{ fontSize: 12, color: 'var(--ax-text-muted)' }}>
                    {storageLoc?.backupDir || 'Loading...'}
                  </code>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      const updated = await window.nikibill.storage.changeBackupDir();
                      if (updated) {
                        setStorageLoc(updated);
                        void appAlert(`Auto-backup folder changed to:\n${updated.backupDir}`, {
                          variant: 'success'
                        });
                      }
                    }}
                  >
                    <FolderOpen size={14} /> Change Backup Folder
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      const p = await window.nikibill.db.autoBackupNow();
                      void appAlert(`Auto-backup created at:\n${p}`, { variant: 'success' });
                    }}
                  >
                    <Database size={14} /> Backup Now
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      const ok = await appConfirm(
                        'Restoring from a backup file will replace your current database and restart NikiBill. Continue?',
                        { title: 'Restore Database Backup', variant: 'danger', confirmText: 'Select Backup' }
                      );
                      if (!ok) return;
                      try {
                        const chosen = await window.nikibill.db.restore();
                        if (chosen) {
                          await appAlert('Backup restored. NikiBill will now restart.', { variant: 'success' });
                          await window.nikibill.app.relaunch();
                        }
                      } catch (err) {
                        await appAlert(err instanceof Error ? err.message : String(err), { variant: 'danger' });
                      }
                    }}
                  >
                    <RotateCcw size={14} /> Restore Backup
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Keyboard size={18} /> Keyboard Shortcuts Customization
              </h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  saveSettings({ ...s, keyboardShortcuts: { ...DEFAULT_KEYBOARD_SHORTCUTS } }, false)
                }
              >
                <RotateCcw size={14} /> Reset Defaults
              </button>
            </div>
            <p style={{ margin: '0 0 12px', color: 'var(--ax-text-muted)', fontSize: 13 }}>
              Click any shortcut button and press your desired key combination (e.g. Ctrl+S, Alt+N, F2).
            </p>
            <div className="form-grid">
              {(
                [
                  ['newSale', 'New Sale'],
                  ['save', 'Save Current Bill'],
                  ['saveAndPrint', 'Save & Print'],
                  ['quickSearch', 'Quick Search / Jump'],
                  ['navDashboard', 'Go to Dashboard'],
                  ['navBilling', 'Go to Counter POS'],
                  ['navItems', 'Go to Items'],
                  ['navParties', 'Go to Parties'],
                  ['navExpenses', 'Go to Expenses & Cash'],
                  ['navReports', 'Go to Reports'],
                  ['navSettings', 'Go to Settings']
                ] as Array<[keyof KeyboardShortcutsConfig, string]>
              ).map(([key, label]) => {
                const shortcuts = s.keyboardShortcuts ?? DEFAULT_KEYBOARD_SHORTCUTS;
                const isCapturing = capturingShortcut === key;
                return (
                  <div
                    key={key}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      border: '1px solid var(--ax-border)',
                      borderRadius: 8
                    }}
                  >
                    <span style={{ fontWeight: 500 }}>{label}</span>
                    <button
                      type="button"
                      className={`btn btn-sm ${isCapturing ? 'btn-primary' : ''}`}
                      onClick={() => setCapturingShortcut(key)}
                      onBlur={() => {
                        if (isCapturing) setCapturingShortcut(null);
                      }}
                      onKeyDown={(e) => {
                        if (!isCapturing) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
                        const parts: string[] = [];
                        if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
                        if (e.altKey) parts.push('Alt');
                        if (e.shiftKey) parts.push('Shift');
                        const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
                        parts.push(k);
                        const combo = parts.join('+');
                        setCapturingShortcut(null);
                        void saveSettings(
                          {
                            ...s,
                            keyboardShortcuts: { ...shortcuts, [key]: combo }
                          },
                          false
                        );
                      }}
                    >
                      {isCapturing ? 'Press keys...' : shortcuts[key]}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : tab === 'TRANSACTION' ? (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Transaction Header &amp; Items Table</h3>
            <div className="form-grid">
              <Toggle
                label="Invoice / Bill No."
                checked={s.useInvoiceNo}
                onChange={(v) => setS({ ...s, useInvoiceNo: v })}
              />
              <Toggle
                label="Add Time on Transactions"
                checked={s.addTimeOnTxn}
                onChange={(v) => setS({ ...s, addTimeOnTxn: v })}
              />
              <Toggle
                label="Print Time on Invoices"
                checked={s.printTimeOnInvoices}
                onChange={(v) => setS({ ...s, printTimeOnInvoices: v })}
              />
              <Toggle
                label="Cash Sale by Default"
                checked={s.cashSaleDefault}
                onChange={(v) => setS({ ...s, cashSaleDefault: v })}
              />
              <Toggle
                label="Billing Name of Parties"
                checked={s.billingNameOfParties}
                onChange={(v) => setS({ ...s, billingNameOfParties: v })}
              />
              <Toggle
                label="Inclusive Tax on Rate"
                checked={s.taxInclusiveRate}
                onChange={(v) => setS({ ...s, taxInclusiveRate: v })}
              />
              <Toggle
                label="Display Purchase Price"
                checked={s.displayPurchasePrice}
                onChange={(v) => setS({ ...s, displayPurchasePrice: v })}
              />
              <Toggle
                label="Show Last 5 Sale/Purchase Prices"
                checked={s.showLast5Prices}
                onChange={(v) => setS({ ...s, showLast5Prices: v })}
              />
              <Toggle
                label="Free Item Quantity"
                checked={s.freeItemQty}
                onChange={(v) => setS({ ...s, freeItemQty: v })}
              />
              <Toggle
                label="Show Item Count"
                checked={s.showItemCount}
                onChange={(v) => setS({ ...s, showItemCount: v })}
              />
              <Toggle
                label="Transaction-wise Discount"
                checked={s.txnWiseDiscount}
                onChange={(v) => setS({ ...s, txnWiseDiscount: v })}
              />
              <Toggle
                label="Round Off Total (Nearest To 1)"
                checked={s.roundOffEnabled}
                onChange={(v) => setS({ ...s, roundOffEnabled: v })}
              />
              <Toggle
                label="Quick Entry"
                checked={s.quickEntry}
                onChange={(v) => setS({ ...s, quickEntry: v })}
              />
              <Toggle
                label="Do Not Show Invoice Preview"
                checked={s.doNotShowInvoicePreview}
                onChange={(v) => setS({ ...s, doNotShowInvoicePreview: v })}
              />
              <Toggle
                label="Discount During Payments"
                checked={s.discountDuringPayments}
                onChange={(v) => setS({ ...s, discountDuringPayments: v })}
              />
              <Toggle
                label="Link Payments to Invoices"
                checked={s.linkPaymentsToInvoices}
                onChange={(v) => setS({ ...s, linkPaymentsToInvoices: v })}
              />
              <Toggle
                label="Due Dates & Payment Terms"
                checked={s.dueDatesAndTerms}
                onChange={(v) => setS({ ...s, dueDatesAndTerms: v })}
              />
              <Toggle
                label="Wholesale Price Toggle on Invoice"
                checked={s.wholesalePriceOnInvoice}
                onChange={(v) => setS({ ...s, wholesalePriceOnInvoice: v })}
              />
              <div>
                <label className="field-label">Billing Type</label>
                <select
                  className="select"
                  value={s.billingType}
                  onChange={(e) => setS({ ...s, billingType: e.target.value as 'LITE' | 'FULL' })}
                >
                  <option value="FULL">Full Sale</option>
                  <option value="LITE">Lite Sale</option>
                </select>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Transaction Prefixes &amp; Default Terms</h3>
            <div className="form-grid">
              {(
                [
                  ['sale', 'Sale Prefix'],
                  ['creditNote', 'Credit Note Prefix'],
                  ['estimate', 'Estimate Prefix'],
                  ['po', 'Purchase Order Prefix'],
                  ['so', 'Sale Order Prefix'],
                  ['challan', 'Challan Prefix'],
                  ['purchase', 'Purchase Prefix']
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="field-label">{label}</label>
                  <input
                    className="input"
                    placeholder="e.g. FY26-27/"
                    value={s.prefixes[key]}
                    onChange={(e) =>
                      setS({ ...s, prefixes: { ...s.prefixes, [key]: e.target.value } })
                    }
                  />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 12 }}>
              <label className="field-label">Default Terms &amp; Conditions (Tamil / English)</label>
              <textarea
                className="textarea tamil-font"
                rows={3}
                value={s.defaultTerms}
                onChange={(e) => setS({ ...s, defaultTerms: e.target.value })}
              />
            </div>
          </div>
        </>
      ) : tab === 'PRINT' ? (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Printer Mode, Layout &amp; Hardware Triggers</h3>
            <div className="form-grid">
              <div>
                <label className="field-label">Printer Mode</label>
                <select
                  className="select"
                  value={s.printerMode}
                  onChange={(e) =>
                    setS({ ...s, printerMode: e.target.value as 'REGULAR' | 'THERMAL' })
                  }
                >
                  <option value="REGULAR">REGULAR PRINTER</option>
                  <option value="THERMAL">THERMAL PRINTER</option>
                </select>
              </div>
              <div>
                <label className="field-label">Layout Theme</label>
                <select
                  className="select"
                  value={s.printTheme}
                  onChange={(e) =>
                    setS({
                      ...s,
                      printTheme: e.target.value as FirmSettings['printTheme']
                    })
                  }
                >
                  <option value="THEME_1">Theme 1 (Classic Blue)</option>
                  <option value="THEME_2">Theme 2 (Teal Retail)</option>
                  <option value="THEME_3">Theme 3 (Coral Bold)</option>
                  <option value="THEME_4">Theme 4 (Minimal Monochrome)</option>
                </select>
              </div>
              <div>
                <label className="field-label">Thermal Paper Width</label>
                <select
                  className="select"
                  value={s.thermalWidth}
                  onChange={(e) =>
                    setS({
                      ...s,
                      thermalWidth: e.target.value as FirmSettings['thermalWidth']
                    })
                  }
                >
                  <option value="2_INCH">2 Inch (58mm)</option>
                  <option value="3_INCH">3 Inch (68mm / 80mm)</option>
                  <option value="4_INCH">4 Inch (88mm)</option>
                  <option value="CUSTOM_48">Custom (48 Chars)</option>
                </select>
              </div>
              <div>
                <label className="field-label">Font Size</label>
                <select
                  className="select"
                  value={s.printFontSize}
                  onChange={(e) =>
                    setS({ ...s, printFontSize: e.target.value as 'SMALL' | 'MEDIUM' | 'LARGE' })
                  }
                >
                  <option value="SMALL">Small</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LARGE">Large</option>
                </select>
              </div>
              <Toggle
                label="Local Language Printing (Tamil)"
                checked={s.localLanguagePrinting}
                onChange={(v) => setS({ ...s, localLanguagePrinting: v })}
              />
              <Toggle
                label="Use Text Styling (Bold)"
                checked={s.useTextStyling}
                onChange={(v) => setS({ ...s, useTextStyling: v })}
              />
              <Toggle
                label="Auto Cut Paper After Printing"
                checked={s.autoCutPaper}
                onChange={(v) => setS({ ...s, autoCutPaper: v })}
              />
              <Toggle
                label="Open Cash Drawer After Printing"
                checked={s.openCashDrawer}
                onChange={(v) => setS({ ...s, openCashDrawer: v })}
              />
              <div>
                <label className="field-label">ESC/POS COM Port (Optional)</label>
                <select
                  className="select"
                  value={s.escPosComPort}
                  onChange={(e) => setS({ ...s, escPosComPort: e.target.value })}
                >
                  <option value="">Windows Driver Only</option>
                  {ports.map((p) => (
                    <option key={p.path} value={p.path}>
                      {p.path}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Header, Item Columns &amp; Footer Fields</h3>
            <div className="form-grid">
              <Toggle
                label="Header: Company Name"
                checked={s.printHeader.companyName}
                onChange={(v) =>
                  setS({ ...s, printHeader: { ...s.printHeader, companyName: v } })
                }
              />
              <Toggle
                label="Header: Company Logo"
                checked={s.printHeader.companyLogo}
                onChange={(v) =>
                  setS({ ...s, printHeader: { ...s.printHeader, companyLogo: v } })
                }
              />
              <Toggle
                label="Header: Address"
                checked={s.printHeader.address}
                onChange={(v) => setS({ ...s, printHeader: { ...s.printHeader, address: v } })}
              />
              <Toggle
                label="Header: Email"
                checked={s.printHeader.email}
                onChange={(v) => setS({ ...s, printHeader: { ...s.printHeader, email: v } })}
              />
              <Toggle
                label="Header: Phone Number"
                checked={s.printHeader.phone}
                onChange={(v) => setS({ ...s, printHeader: { ...s.printHeader, phone: v } })}
              />
              <Toggle
                label="Header: GSTIN on Sale"
                checked={s.printHeader.gstinOnSale}
                onChange={(v) =>
                  setS({ ...s, printHeader: { ...s.printHeader, gstinOnSale: v } })
                }
              />
              <Toggle
                label="Col: S.No"
                checked={s.printCols.sno}
                onChange={(v) => setS({ ...s, printCols: { ...s.printCols, sno: v } })}
              />
              <Toggle
                label="Col: Units of Measurement"
                checked={s.printCols.unit}
                onChange={(v) => setS({ ...s, printCols: { ...s.printCols, unit: v } })}
              />
              <Toggle
                label="Col: MRP"
                checked={s.printCols.mrp}
                onChange={(v) => setS({ ...s, printCols: { ...s.printCols, mrp: v } })}
              />
              <Toggle
                label="Col: Description"
                checked={s.printCols.description}
                onChange={(v) => setS({ ...s, printCols: { ...s.printCols, description: v } })}
              />
              <Toggle
                label="Col: Batch No"
                checked={s.printCols.batchNo}
                onChange={(v) => setS({ ...s, printCols: { ...s.printCols, batchNo: v } })}
              />
              <Toggle
                label="Col: Exp Date"
                checked={s.printCols.expDate}
                onChange={(v) => setS({ ...s, printCols: { ...s.printCols, expDate: v } })}
              />
              <Toggle
                label='Footer: "You Saved" Discount Badge'
                checked={s.printFooter.youSavedBadge}
                onChange={(v) =>
                  setS({ ...s, printFooter: { ...s.printFooter, youSavedBadge: v } })
                }
              />
              <Toggle
                label="Footer: Amount in Words (Lakhs/Crores)"
                checked={s.printFooter.amountInWords}
                onChange={(v) =>
                  setS({ ...s, printFooter: { ...s.printFooter, amountInWords: v } })
                }
              />
              <Toggle
                label="Footer: Total Item Quantity"
                checked={s.printFooter.totalItemQty}
                onChange={(v) =>
                  setS({ ...s, printFooter: { ...s.printFooter, totalItemQty: v } })
                }
              />
              <Toggle
                label="Footer: Current Party Balance"
                checked={s.printFooter.currentPartyBalance}
                onChange={(v) =>
                  setS({ ...s, printFooter: { ...s.printFooter, currentPartyBalance: v } })
                }
              />
            </div>
          </div>
        </>
      ) : tab === 'TAX_PARTY_ITEM' ? (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Taxes &amp; GST</h3>
            <div className="form-grid">
              <Toggle label="Enable GST" checked={s.enableGst} onChange={(v) => setS({ ...s, enableGst: v })} />
              <Toggle label="HSN/SAC Code" checked={s.enableHsnSac} onChange={(v) => setS({ ...s, enableHsnSac: v })} />
              <Toggle label="Additional Cess" checked={s.enableCess} onChange={(v) => setS({ ...s, enableCess: v })} />
              <Toggle label="Reverse Charge" checked={s.reverseCharge} onChange={(v) => setS({ ...s, reverseCharge: v })} />
              <Toggle label="Place of Supply" checked={s.enablePlaceOfSupply} onChange={(v) => setS({ ...s, enablePlaceOfSupply: v })} />
              <Toggle label="Composite Scheme" checked={s.compositeScheme} onChange={(v) => setS({ ...s, compositeScheme: v })} />
              <Toggle label="TCS" checked={s.enableTcs} onChange={(v) => setS({ ...s, enableTcs: v })} />
              <Toggle label="TDS" checked={s.enableTds} onChange={(v) => setS({ ...s, enableTds: v })} />
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={17} /> Party Settings &amp; 4 Custom Fields
            </h3>
            <div className="form-grid">
              <Toggle label="Party Grouping" checked={s.partyGrouping} onChange={(v) => setS({ ...s, partyGrouping: v })} />
              <Toggle label="Shipping Address" checked={s.enableShippingAddress} onChange={(v) => setS({ ...s, enableShippingAddress: v })} />
              <Toggle label="Print Shipping Address" checked={s.printShippingAddress} onChange={(v) => setS({ ...s, printShippingAddress: v })} />
              <Toggle label="Manage Party Status" checked={s.managePartyStatus} onChange={(v) => setS({ ...s, managePartyStatus: v })} />
              <div>
                <label className="field-label">Default Payment Reminder (Days)</label>
                <input
                  type="number"
                  className="input"
                  value={s.paymentReminderDays}
                  onChange={(e) => setS({ ...s, paymentReminderDays: parseInt(e.target.value, 10) || 7 })}
                />
              </div>
            </div>
            <div className="form-grid" style={{ marginTop: 12 }}>
              {s.customPartyFields.map((cf, idx) => (
                <div key={idx} style={{ border: '1px solid var(--ax-border)', padding: 10, borderRadius: 8 }}>
                  <label className="field-label">Party Custom Field {idx + 1}</label>
                  <input
                    className="input"
                    value={cf.label}
                    onChange={(e) => {
                      const next = [...s.customPartyFields];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setS({ ...s, customPartyFields: next });
                    }}
                  />
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={cf.showInPrint}
                      onChange={(e) => {
                        const next = [...s.customPartyFields];
                        next[idx] = { ...next[idx], showInPrint: e.target.checked };
                        setS({ ...s, customPartyFields: next });
                      }}
                    />
                    Show In Print
                  </label>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Item Master Settings</h3>
            <div className="form-grid">
              <Toggle label="Barcode Scan" checked={s.barcodeScan} onChange={(v) => setS({ ...s, barcodeScan: v })} />
              <Toggle label="Direct Barcode Scan" checked={s.directBarcodeScan} onChange={(v) => setS({ ...s, directBarcodeScan: v })} />
              <Toggle label="Stock Maintenance" checked={s.stockMaintenance} onChange={(v) => setS({ ...s, stockMaintenance: v })} />
              <Toggle label="Items Unit" checked={s.itemsUnit} onChange={(v) => setS({ ...s, itemsUnit: v })} />
              <Toggle label="Item Category" checked={s.itemCategory} onChange={(v) => setS({ ...s, itemCategory: v })} />
              <Toggle label="Calculate Sale Price from MRP & Disc." checked={s.calcSaleFromMrpDiscount} onChange={(v) => setS({ ...s, calcSaleFromMrpDiscount: v })} />
              <Toggle label="Serial No / IMEI Tracking" checked={s.serialImeiTracking} onChange={(v) => setS({ ...s, serialImeiTracking: v })} />
              <Toggle label="Batch Tracking (Exp/Mfg)" checked={s.batchTracking} onChange={(v) => setS({ ...s, batchTracking: v })} />
              <Toggle label="Wholesale Price Toggle" checked={s.wholesalePriceEnabled} onChange={(v) => setS({ ...s, wholesalePriceEnabled: v })} />
            </div>
          </div>
        </>
      ) : (
        /* Firm Profile & Staff */
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Active Firm Profile &amp; Logo</h3>
            <form onSubmit={handleSaveCompany} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid">
                <div>
                  <label className="field-label">Business Name</label>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">GSTIN</label>
                  <input className="input" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} />
                </div>
                <div>
                  <label className="field-label">Home State</label>
                  <select className="select" value={stateCode} onChange={(e) => setStateCode(e.target.value)}>
                    {Object.entries(INDIAN_STATES).map(([c, st]) => (
                      <option key={c} value={c}>
                        {c} - {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Phone</label>
                  <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">Email</label>
                  <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">UPI ID (Invoice QR)</label>
                  <input className="input" value={upiId} onChange={(e) => setUpiId(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">Invoice Prefix</label>
                  <input className="input" value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">FY Start</label>
                  <input type="date" className="input" value={fyStart} onChange={(e) => setFyStart(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">FY End</label>
                  <input type="date" className="input" value={fyEnd} onChange={(e) => setFyEnd(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: 1 }}>
                  <label className="field-label">Business Address</label>
                  <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
                </div>
                <label className="btn" style={{ cursor: 'pointer', marginTop: 18 }}>
                  <ImagePlus size={15} /> {logoDataUrl ? 'Change Logo' : 'Upload Company Logo'}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const r = new FileReader();
                      r.onload = () => setLogoDataUrl(String(r.result || ''));
                      r.readAsDataURL(f);
                    }}
                  />
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary">
                  Save Business Profile
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={18} /> Access Mode — Owner Only
            </h3>
            <p style={{ margin: 0, color: 'var(--ax-text-muted)' }}>
              Multi-user staff roles have been removed. You are signed in as the <strong>Owner</strong> with full access to all modules. Use <strong>General &rarr; Passcode Lock</strong> if you want to protect the app with a startup passcode.
            </p>
          </div>
        </>
      )}
    </div>
  );
};
