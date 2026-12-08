import React, { useEffect, useState } from 'react';
import { Plus, Trash2, UserCheck, Users } from 'lucide-react';
import type { AgingRow, Company, Party, PartyType } from '../../../shared/types';
import { formatINR, INDIAN_STATES, validateGstin } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';

interface PartiesPageProps {
  company: Company;
}

export const PartiesPage: React.FC<PartiesPageProps> = ({ company }) => {
  const [parties, setParties] = useState<Party[]>([]);
  const [aging, setAging] = useState<AgingRow[]>([]);
  const [tab, setTab] = useState<'ALL' | 'AGING'>('ALL');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [editId, setEditId] = useState<number | undefined>();
  const [name, setName] = useState('');
  const [type, setType] = useState<PartyType>('CUSTOMER');
  const [groupName, setGroupName] = useState('General');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState(company.stateCode);
  const [billingAddress, setBillingAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState(0);
  const [creditLimit, setCreditLimit] = useState(0);

  const load = async () => {
    const [p, a] = await Promise.all([
      window.nikibill.party.list(company.id),
      window.nikibill.report.aging(company.id)
    ]);
    setParties(p);
    setAging(a);
  };

  useEffect(() => {
    load();
  }, [company.id]);

  const gstCheck = validateGstin(gstin);

  const openNew = () => {
    setEditId(undefined);
    setName('');
    setType('CUSTOMER');
    setGroupName('General');
    setPhone('');
    setEmail('');
    setGstin('');
    setStateCode(company.stateCode);
    setBillingAddress('');
    setOpeningBalance(0);
    setCreditLimit(0);
    setModalOpen(true);
  };

  const openEdit = (p: Party) => {
    setEditId(p.id);
    setName(p.name);
    setType(p.type);
    setGroupName(p.groupName);
    setPhone(p.phone);
    setEmail(p.email);
    setGstin(p.gstin);
    setStateCode(p.stateCode);
    setBillingAddress(p.billingAddress);
    setOpeningBalance(p.openingBalance);
    setCreditLimit(p.creditLimit);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gstCheck.valid) {
      alert(gstCheck.error);
      return;
    }
    await window.nikibill.party.upsert({
      id: editId,
      companyId: company.id,
      name,
      type,
      groupName,
      phone,
      email,
      gstin: gstin.toUpperCase(),
      stateCode: gstCheck.stateCode || stateCode,
      billingAddress,
      shippingAddress: billingAddress,
      openingBalance,
      creditLimit
    });
    setModalOpen(false);
    await load();
  };

  const filtered = parties.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.phone.includes(search) ||
      p.gstin.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          <button
            type="button"
            className={`tab-btn ${tab === 'ALL' ? 'active' : ''}`}
            onClick={() => setTab('ALL')}
          >
            <Users size={14} /> All Parties ({parties.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'AGING' ? 'active' : ''}`}
            onClick={() => setTab('AGING')}
          >
            Receivables &amp; Payables Aging
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            style={{ width: 240 }}
            placeholder="Search name, phone, GSTIN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} /> Add Party
          </button>
        </div>
      </div>

      {tab === 'ALL' ? (
        <div className="card">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Parties table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Party Name</th>
                  <th>Type</th>
                  <th>Phone</th>
                  <th>GSTIN</th>
                  <th className="num">Credit Limit</th>
                  <th className="num">Balance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ax-text-muted)' }}>
                        {p.groupName}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-info">{p.type}</span>
                    </td>
                    <td>{p.phone || '-'}</td>
                    <td>{p.gstin || 'Unregistered'}</td>
                    <td className="num">{formatINR(p.creditLimit)}</td>
                    <td
                      className="num"
                      style={{
                        color:
                          p.currentBalance > 0
                            ? 'var(--ax-success)'
                            : p.currentBalance < 0
                              ? 'var(--ax-danger)'
                              : undefined
                      }}
                    >
                      <strong>{formatINR(Math.abs(p.currentBalance))}</strong>{' '}
                      {p.currentBalance > 0 ? 'Dr' : p.currentBalance < 0 ? 'Cr' : ''}
                    </td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => openEdit(p)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={async () => {
                          await window.nikibill.party.delete(p.id);
                          await load();
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Aging report">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Party</th>
                  <th>Type</th>
                  <th className="num">0-30 Days</th>
                  <th className="num">31-60 Days</th>
                  <th className="num">61-90 Days</th>
                  <th className="num">90+ Days</th>
                  <th className="num">Total Balance</th>
                </tr>
              </thead>
              <tbody>
                {aging.map((r) => (
                  <tr key={r.partyId}>
                    <td>
                      <strong>{r.partyName}</strong>
                    </td>
                    <td>{r.partyType}</td>
                    <td className="num">{formatINR(r.bucket0to30)}</td>
                    <td className="num">{formatINR(r.bucket31to60)}</td>
                    <td className="num">{formatINR(r.bucket61to90)}</td>
                    <td className="num">{formatINR(r.bucket90Plus)}</td>
                    <td className="num">
                      <strong>{formatINR(r.totalBalance)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? 'Edit Party' : 'Add Party (Customer / Supplier)'}
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div>
              <label className="field-label">Party Name *</label>
              <input
                className="input"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Party Type</label>
              <select
                className="select"
                value={type}
                onChange={(e) => setType(e.target.value as PartyType)}
              >
                <option value="CUSTOMER">Customer</option>
                <option value="SUPPLIER">Supplier</option>
                <option value="BOTH">Both</option>
              </select>
            </div>
            <div>
              <label className="field-label">Phone</label>
              <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label className="field-label">GSTIN (Mod-36 Verified)</label>
              <input
                className="input"
                placeholder="e.g. 27AABCU9603R1ZM"
                value={gstin}
                onChange={(e) => {
                  const v = e.target.value.toUpperCase();
                  setGstin(v);
                  const chk = validateGstin(v);
                  if (chk.valid && chk.stateCode) setStateCode(chk.stateCode);
                }}
              />
              {gstin ? (
                <small style={{ color: gstCheck.valid ? 'var(--ax-success)' : 'var(--ax-danger)' }}>
                  {gstCheck.valid ? (
                    <>
                      <UserCheck size={12} /> Valid ({gstCheck.stateName})
                    </>
                  ) : (
                    gstCheck.error
                  )}
                </small>
              ) : null}
            </div>
            <div>
              <label className="field-label">State</label>
              <select
                className="select"
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
              >
                {Object.entries(INDIAN_STATES).map(([c, s]) => (
                  <option key={c} value={c}>
                    {c} - {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Credit Limit (₹)</label>
              <input
                type="number"
                className="input"
                value={creditLimit}
                onChange={(e) => setCreditLimit(parseFloat(e.target.value) || 0)}
              />
            </div>
            {!editId ? (
              <div>
                <label className="field-label">Opening Balance (₹)</label>
                <input
                  type="number"
                  className="input"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(parseFloat(e.target.value) || 0)}
                />
              </div>
            ) : null}
          </div>
          <div>
            <label className="field-label">Billing Address</label>
            <textarea
              className="textarea"
              rows={2}
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Party
            </button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
};
