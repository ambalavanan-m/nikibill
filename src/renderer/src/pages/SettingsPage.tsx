import React, { useEffect, useState } from 'react';
import { Building2, Database, Palette, Plus, Shield } from 'lucide-react';
import type {
  AstryxThemeName,
  ColorSchemeMode,
  Company,
  InvoiceTemplate,
  StaffRole,
  StaffUser
} from '../../../shared/types';
import { INDIAN_STATES } from '../../../shared/gst';

interface SettingsPageProps {
  company: Company;
  companies: Company[];
  onCompanyUpdated: () => Promise<void>;
  astryxTheme: AstryxThemeName;
  onAstryxThemeChange: (t: AstryxThemeName) => void;
  colorScheme: ColorSchemeMode;
  onColorSchemeChange: (m: ColorSchemeMode) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  company,
  companies,
  onCompanyUpdated,
  astryxTheme,
  onAstryxThemeChange,
  colorScheme,
  onColorSchemeChange
}) => {
  const [name, setName] = useState(company.name);
  const [gstin, setGstin] = useState(company.gstin);
  const [stateCode, setStateCode] = useState(company.stateCode);
  const [address, setAddress] = useState(company.address);
  const [phone, setPhone] = useState(company.phone);
  const [upiId, setUpiId] = useState(company.upiId);
  const [fyStart, setFyStart] = useState(company.financialYearStart);
  const [fyEnd, setFyEnd] = useState(company.financialYearEnd);
  const [invoicePrefix, setInvoicePrefix] = useState(company.invoicePrefix);
  const [defaultTemplate, setDefaultTemplate] = useState<InvoiceTemplate>(company.defaultTemplate);

  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('CASHIER');
  const [newStaffPin, setNewStaffPin] = useState('1111');
  const [newFirmName, setNewFirmName] = useState('');

  useEffect(() => {
    setName(company.name);
    setGstin(company.gstin);
    setStateCode(company.stateCode);
    setAddress(company.address);
    setPhone(company.phone);
    setUpiId(company.upiId);
    setFyStart(company.financialYearStart);
    setFyEnd(company.financialYearEnd);
    setInvoicePrefix(company.invoicePrefix);
    setDefaultTemplate(company.defaultTemplate);
    window.nikibill.staff.list(company.id).then(setStaffList);
  }, [company]);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    await window.nikibill.company.upsert({
      id: company.id,
      name,
      gstin,
      stateCode,
      stateName: INDIAN_STATES[stateCode] ?? 'Maharashtra',
      address,
      phone,
      upiId,
      financialYearStart: fyStart,
      financialYearEnd: fyEnd,
      invoicePrefix,
      defaultTemplate
    });
    await onCompanyUpdated();
    alert('Company & Financial Year settings saved!');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Palette size={18} /> Meta Astryx Appearance &amp; Color Scheme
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
            <label className="field-label">Color Scheme (System / Light / Dark)</label>
            <select
              className="select"
              value={colorScheme}
              onChange={(e) => onColorSchemeChange(e.target.value as ColorSchemeMode)}
            >
              <option value="system">System (Follow OS Preference)</option>
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const path = await window.nikibill.db.backup();
                if (path) alert(`Database backed up to ${path}`);
              }}
            >
              <Database size={16} /> Backup SQLite Database
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Building2 size={18} /> Multi-Company / Multi-Firm &amp; Financial Year
        </h3>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          {companies.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`btn ${c.id === company.id ? 'btn-primary' : ''}`}
              onClick={async () => {
                await window.nikibill.company.switch(c.id);
                await onCompanyUpdated();
              }}
            >
              {c.name} ({c.financialYearStart.slice(0, 4)}-{c.financialYearEnd.slice(2, 4)})
            </button>
          ))}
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
                const created = await window.nikibill.company.upsert({ name: newFirmName.trim() });
                await window.nikibill.company.switch(created.id);
                setNewFirmName('');
                await onCompanyUpdated();
              }}
            >
              <Plus size={15} /> Add Firm
            </button>
          </div>
        </div>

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
                {Object.entries(INDIAN_STATES).map(([c, s]) => (
                  <option key={c} value={c}>
                    {c} - {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Phone</label>
              <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label className="field-label">UPI ID (for Invoice QR)</label>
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
            <div>
              <label className="field-label">Default Print Template</label>
              <select
                className="select"
                value={defaultTemplate}
                onChange={(e) => setDefaultTemplate(e.target.value as InvoiceTemplate)}
              >
                <option value="MODERN_A4">Modern A4 GST</option>
                <option value="CLASSIC_A4">Classic A4 GST</option>
                <option value="TALLY_A5">Compact A5</option>
                <option value="THERMAL_80MM">Thermal 80mm</option>
                <option value="THERMAL_58MM">Thermal 58mm</option>
              </select>
            </div>
          </div>
          <div>
            <label className="field-label">Address</label>
            <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary">
              Save Firm Settings
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Shield size={18} /> Staff Roles &amp; PIN Access
        </h3>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ width: 200 }}
            placeholder="Staff Name"
            value={newStaffName}
            onChange={(e) => setNewStaffName(e.target.value)}
          />
          <select
            className="select"
            style={{ width: 150 }}
            value={newStaffRole}
            onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
          >
            <option value="ADMIN">ADMIN</option>
            <option value="CASHIER">CASHIER</option>
            <option value="ACCOUNTANT">ACCOUNTANT</option>
          </select>
          <input
            className="input"
            style={{ width: 100 }}
            placeholder="PIN"
            value={newStaffPin}
            onChange={(e) => setNewStaffPin(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              if (!newStaffName.trim()) return;
              await window.nikibill.staff.upsert({
                companyId: company.id,
                name: newStaffName.trim(),
                username: newStaffName.trim().toLowerCase().replace(/\s+/g, ''),
                role: newStaffRole,
                pin: newStaffPin
              });
              setNewStaffName('');
              setStaffList(await window.nikibill.staff.list(company.id));
            }}
          >
            <Plus size={15} /> Add Staff
          </button>
        </div>

        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Staff users">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>PIN</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {staffList.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.name}</strong>
                  </td>
                  <td>
                    <span className="badge badge-info">{s.role}</span>
                  </td>
                  <td>••••</td>
                  <td>{s.isActive ? 'Active' : 'Disabled'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
