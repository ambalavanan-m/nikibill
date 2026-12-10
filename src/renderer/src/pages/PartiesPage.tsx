import React, { useEffect, useState } from 'react';
import {
  AlarmClock,
  Award,
  FileSpreadsheet,
  Filter,
  MessageCircle,
  MessageSquare,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Upload,
  Users
} from 'lucide-react';
import {
  DEFAULT_FIRM_SETTINGS,
  type AgingRow,
  type Company,
  type LoyaltyTransaction,
  type Party,
  type PartyType,
  type Voucher
} from '../../../shared/types';
import { formatINR, INDIAN_STATES, validateGstin } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';
import { appAlert, appConfirm } from '../components/DialogProvider';
import { RowActionMenu } from '../components/RowActionMenu';

interface PartiesPageProps {
  company: Company;
  initialSubTab?: 'DETAILS' | 'AGING' | 'LOYALTY' | 'WHATSAPP' | 'NETWORK';
  openNewTrigger?: number;
  onPrintVoucher: (v: Voucher) => void;
}

export const PartiesPage: React.FC<PartiesPageProps> = ({
  company,
  initialSubTab = 'DETAILS',
  openNewTrigger = 0,
  onPrintVoucher
}) => {
  const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;
  const [subTab, setSubTab] = useState<'DETAILS' | 'AGING' | 'LOYALTY' | 'WHATSAPP' | 'NETWORK'>(
    initialSubTab
  );
  const [parties, setParties] = useState<Party[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [aging, setAging] = useState<AgingRow[]>([]);
  const [loyaltyTxns, setLoyaltyTxns] = useState<LoyaltyTransaction[]>([]);

  const [selectedPartyId, setSelectedPartyId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | PartyType>('ALL');
  const [txnSearch, setTxnSearch] = useState('');

  // Party modal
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
  const [shippingAddress, setShippingAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState(0);
  const [creditLimit, setCreditLimit] = useState(0);
  const [partyStatus, setPartyStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [reminderDays, setReminderDays] = useState(settings.paymentReminderDays || 7);
  const [cf1, setCf1] = useState('');
  const [cf2, setCf2] = useState('');
  const [cf3, setCf3] = useState('');
  const [cf4, setCf4] = useState('');

  // Quick Contact Importer Modal
  const [importerOpen, setImporterOpen] = useState(false);
  const [pasteContacts, setPasteContacts] = useState('');

  // Loyalty Adjust
  const [loyaltyDelta, setLoyaltyDelta] = useState(10);
  const [loyaltyReason, setLoyaltyReason] = useState('Manual Bonus');

  // Reminder Modal
  const [reminderOpen, setReminderOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<number | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (openNewTrigger > 0) openNew();
  }, [openNewTrigger]);

  const load = async () => {
    const [p, v, a, l] = await Promise.all([
      window.nikibill.party.list(company.id),
      window.nikibill.voucher.list(company.id, undefined, false),
      window.nikibill.report.aging(company.id),
      window.nikibill.loyalty.list(company.id)
    ]);
    setParties(p);
    setVouchers(v);
    setAging(a);
    setLoyaltyTxns(l);
    if (p.length > 0 && (!selectedPartyId || !p.some((x: Party) => x.id === selectedPartyId))) {
      setSelectedPartyId(p[0].id);
    }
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
    setShippingAddress('');
    setOpeningBalance(0);
    setCreditLimit(0);
    setPartyStatus('ACTIVE');
    setReminderDays(settings.paymentReminderDays || 7);
    setCf1('');
    setCf2('');
    setCf3('');
    setCf4('');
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
    setShippingAddress(p.shippingAddress || p.billingAddress);
    setOpeningBalance(p.openingBalance);
    setCreditLimit(p.creditLimit);
    setPartyStatus(p.status ?? 'ACTIVE');
    setReminderDays(p.reminderDays ?? 7);
    setCf1(p.customField1 ?? '');
    setCf2(p.customField2 ?? '');
    setCf3(p.customField3 ?? '');
    setCf4(p.customField4 ?? '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gstCheck.valid) {
      void appAlert(gstCheck.error || 'Invalid GSTIN', { variant: 'warning' });
      return;
    }
    const saved = await window.nikibill.party.upsert({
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
      shippingAddress: shippingAddress || billingAddress,
      openingBalance,
      creditLimit,
      status: partyStatus,
      reminderDays,
      customField1: cf1,
      customField2: cf2,
      customField3: cf3,
      customField4: cf4
    });
    setModalOpen(false);
    await load();
    setSelectedPartyId(saved.id);
  };

  const handleBulkPasteContacts = async () => {
    const lines = pasteContacts
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let count = 0;
    for (const line of lines) {
      const [pName, pPhone, pAddr] = line.split(',').map((s) => s.trim());
      if (!pName) continue;
      await window.nikibill.party.upsert({
        companyId: company.id,
        name: pName,
        phone: pPhone || '',
        billingAddress: pAddr || ''
      });
      count++;
    }
    setPasteContacts('');
    setImporterOpen(false);
    await load();
    void appAlert(`Imported ${count} parties.`, { variant: 'success' });
  };

  const filteredParties = parties.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.phone.includes(search) ||
      p.gstin.toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === 'ALL' || p.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const activeParty = parties.find((p) => p.id === selectedPartyId) ?? filteredParties[0] ?? null;

  const partyVouchers = activeParty
    ? vouchers.filter(
        (v) =>
          (v.partyId === activeParty.id ||
            v.partyName.toLowerCase() === activeParty.name.toLowerCase()) &&
          (v.voucherNo.toLowerCase().includes(txnSearch.toLowerCase()) ||
            v.voucherType.toLowerCase().includes(txnSearch.toLowerCase()))
      )
    : [];

  const openWhatsAppForParty = (p: Party) => {
    const digits = p.phone.replace(/\D/g, '');
    const msg = encodeURIComponent(
      `Hello ${p.name}, greetings from ${company.name}. Your current account balance is ${formatINR(Math.abs(p.currentBalance))}. Thank you!`
    );
    const url = digits
      ? `https://wa.me/${digits.length === 10 ? '91' + digits : digits}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank');
  };

  const openSmsForParty = (p: Party) => {
    const digits = p.phone.replace(/\D/g, '');
    const msg = encodeURIComponent(
      `${company.name}: Balance reminder for ${p.name}: ${formatINR(Math.abs(p.currentBalance))}.`
    );
    window.open(`sms:${digits}?body=${msg}`, '_blank');
  };

  const printPartyLedger = () => {
    if (!activeParty) return;
    const rowsHtml = partyVouchers
      .map(
        (v) =>
          `<tr><td>${v.voucherType.replace(/_/g, ' ')}</td><td>${v.voucherNo}</td><td>${v.voucherDate}</td><td style="text-align:right">${formatINR(v.grandTotal)}</td><td style="text-align:right">${formatINR(v.balanceDue)}</td><td>${v.dueDate || '-'}</td><td>${v.status}</td></tr>`
      )
      .join('');
    const html = `<!doctype html><html><head><style>body{font-family:Arial,sans-serif;padding:24px;}table{width:100%;border-collapse:collapse;margin-top:14px;}th,td{border:1px solid #d1d5db;padding:7px;font-size:12px;}th{background:#f3f4f6;text-align:left;}</style></head><body><h2>${company.name} — Party Statement</h2><div><b>Party:</b> ${activeParty.name} | <b>Phone:</b> ${activeParty.phone || '-'} | <b>GSTIN:</b> ${activeParty.gstin || '-'}</div><div><b>Address:</b> ${activeParty.billingAddress || '-'} | <b>Current Balance:</b> ${formatINR(activeParty.currentBalance)}</div><table><thead><tr><th>Type</th><th>Number</th><th>Date</th><th style="text-align:right">Total</th><th style="text-align:right">Balance</th><th>Due Date</th><th>Status</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`;
    window.nikibill.hw.printHtml(html);
  };

  return (
    <>
      <div className="card" style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {[
            { id: 'DETAILS', label: `Party Details (${parties.length})` },
            { id: 'AGING', label: 'Aging Report' },
            { id: 'LOYALTY', label: 'Loyalty Points' },
            { id: 'WHATSAPP', label: 'WhatsApp Connect' },
            { id: 'NETWORK', label: 'Vyapar Network' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${subTab === t.id ? 'active' : ''}`}
              onClick={() => setSubTab(t.id as typeof subTab)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-sale-coral btn-sm" onClick={openNew}>
          <Plus size={15} /> Add Party
        </button>
      </div>

      {subTab === 'DETAILS' ? (
        <div className="split-pane-layout">
          {/* Left Directory Pane */}
          <div className="master-pane">
            <div className="master-pane-header">
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input"
                  placeholder="Search Party Name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  title="Cycle Type Filter"
                  onClick={() =>
                    setTypeFilter((t) =>
                      t === 'ALL' ? 'CUSTOMER' : t === 'CUSTOMER' ? 'SUPPLIER' : 'ALL'
                    )
                  }
                >
                  <Filter size={14} /> {typeFilter === 'ALL' ? 'All' : typeFilter.slice(0, 4)}
                </button>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--ax-text-muted)',
                  textTransform: 'uppercase',
                  paddingTop: 4
                }}
              >
                <span>PARTY NAME</span>
                <span>AMOUNT</span>
              </div>
            </div>

            <div className="master-pane-list">
              {filteredParties.map((p) => (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  className={`master-row ${activeParty?.id === p.id ? 'active' : ''}`}
                  onClick={() => setSelectedPartyId(p.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedPartyId(p.id);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.name}
                    </div>
                    <small style={{ color: 'var(--ax-text-muted)' }}>
                      {p.phone || p.groupName}
                    </small>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong
                      style={{
                        color:
                          p.currentBalance > 0
                            ? 'var(--ax-success)'
                            : p.currentBalance < 0
                              ? 'var(--ax-danger)'
                              : 'var(--ax-text-muted)',
                        fontVariantNumeric: 'tabular-nums'
                      }}
                    >
                      {formatINR(Math.abs(p.currentBalance), 0)}
                    </strong>
                    <RowActionMenu
                      ariaLabel={`Actions for ${p.name}`}
                      actions={[
                        {
                          label: 'Edit',
                          icon: <Pencil size={14} />,
                          onClick: () => openEdit(p)
                        },
                        {
                          label: 'Delete',
                          icon: <Trash2 size={14} />,
                          danger: true,
                          onClick: async () => {
                            const ok = await appConfirm(`Delete party "${p.name}"?`, {
                              title: 'Confirm Delete',
                              variant: 'danger',
                              confirmText: 'Delete'
                            });
                            if (!ok) return;
                            try {
                              await window.nikibill.party.delete(p.id, 'Owner');
                              await load();
                            } catch (err) {
                              await appAlert(err instanceof Error ? err.message : String(err), {
                                variant: 'danger'
                              });
                            }
                          }
                        }
                      ]}
                    />
                  </div>
                </div>
              ))}
              {filteredParties.length === 0 ? (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                  No parties match your search.
                </div>
              ) : null}
            </div>

            <div style={{ padding: 10, borderBlockStart: '1px solid var(--ax-border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{ fontSize: 11.5, justifyContent: 'space-between' }}
                onClick={() => setImporterOpen(true)}
              >
                <span>Use contacts from Phone/Excel to create parties</span>
                <span>&rsaquo;</span>
              </button>
              <button type="button" className="btn btn-sale-coral" onClick={openNew}>
                <Plus size={15} /> Add Party
              </button>
            </div>
          </div>

          {/* Right Detail Pane */}
          <div className="detail-pane">
            {activeParty ? (
              <>
                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h2 style={{ margin: 0 }}>{activeParty.name}</h2>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title="Edit Party"
                          onClick={() => openEdit(activeParty)}
                        >
                          <Pencil size={14} />
                        </button>
                        <span className={`badge ${activeParty.status === 'INACTIVE' ? 'badge-danger' : 'badge-success'}`}>
                          {activeParty.status ?? 'ACTIVE'}
                        </span>
                      </div>
                      <div style={{ marginTop: 8, display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, color: 'var(--ax-text-muted)' }}>
                        <span>
                          <strong>Billing Address:</strong> {activeParty.billingAddress || '—'}
                        </span>
                        <span>
                          <strong>Phone:</strong> {activeParty.phone || '—'}
                        </span>
                        <span>
                          <strong>GSTIN:</strong> {activeParty.gstin || 'Unregistered'}
                        </span>
                        <span>
                          <strong>Loyalty:</strong> {activeParty.loyaltyPoints ?? 0} pts
                        </span>
                      </div>
                      {(activeParty.customField1 || activeParty.customField2) ? (
                        <div style={{ marginTop: 4, fontSize: 12, color: 'var(--ax-text-muted)' }}>
                          {activeParty.customField1 ? `${settings.customPartyFields[0]?.label}: ${activeParty.customField1}  ` : ''}
                          {activeParty.customField2 ? `${settings.customPartyFields[1]?.label}: ${activeParty.customField2}` : ''}
                        </div>
                      ) : null}
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Send SMS"
                        onClick={() => openSmsForParty(activeParty)}
                      >
                        <MessageSquare size={14} /> SMS
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ color: '#16a34a' }}
                        title="WhatsApp Conversation"
                        onClick={() => openWhatsAppForParty(activeParty)}
                      >
                        <MessageCircle size={14} /> WhatsApp
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Payment Reminder Alarm"
                        onClick={() => setReminderOpen(true)}
                      >
                        <AlarmClock size={14} /> Reminder ({activeParty.reminderDays ?? 7}d)
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        title="Move to Recycle Bin"
                        onClick={async () => {
                          const ok = await appConfirm(`Delete party "${activeParty.name}"?`, {
                            title: 'Confirm Delete',
                            variant: 'danger',
                            confirmText: 'Delete'
                          });
                          if (!ok) return;
                          try {
                            await window.nikibill.party.delete(activeParty.id, 'Owner');
                            await load();
                          } catch (err) {
                            await appAlert(err instanceof Error ? err.message : String(err), {
                              variant: 'danger'
                            });
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <h3 style={{ margin: 0 }}>Transactions ({partyVouchers.length})</h3>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        className="input"
                        style={{ width: 210 }}
                        placeholder="Search txn #, type..."
                        value={txnSearch}
                        onChange={(e) => setTxnSearch(e.target.value)}
                      />
                      <button type="button" className="btn btn-sm" onClick={printPartyLedger}>
                        <Printer size={14} /> Print
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={async () => {
                          const res = await window.nikibill.excel.exportPartyLedger(
                            activeParty.name,
                            partyVouchers
                          );
                          if (res) void appAlert(`Exported ${res.count} rows to ${res.filePath}`, { variant: 'success' });
                        }}
                      >
                        <FileSpreadsheet size={14} /> xls
                      </button>
                    </div>
                  </div>

                  <div className="table-wrapper" tabIndex={0} role="region" aria-label="Party Transactions">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Type</th>
                          <th>Number</th>
                          <th>Date</th>
                          <th className="num">Total</th>
                          <th className="num">Balance/Unused</th>
                          <th>Due Date</th>
                          <th>Status</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {partyVouchers.map((v) => (
                          <tr key={v.id}>
                            <td>{v.voucherType.replace(/_/g, ' ')}</td>
                            <td>
                              <strong>{v.voucherNo}</strong>
                            </td>
                            <td>{v.voucherDate}</td>
                            <td className="num">{formatINR(v.grandTotal)}</td>
                            <td className="num">{formatINR(v.balanceDue)}</td>
                            <td>{v.dueDate || '—'}</td>
                            <td>
                              <span
                                className={`badge ${
                                  v.status === 'PAID'
                                    ? 'badge-success'
                                    : v.status === 'PARTIAL'
                                      ? 'badge-warn'
                                      : 'badge-danger'
                                }`}
                              >
                                {v.status === 'OVERDUE' ? 'Overdue' : v.status === 'PAID' ? 'Paid' : v.status}
                              </span>
                            </td>
                            <td style={{ position: 'relative' }}>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setRowMenuId(rowMenuId === v.id ? null : v.id)}
                              >
                                &vellip;
                              </button>
                              {rowMenuId === v.id ? (
                                <div
                                  style={{
                                    position: 'absolute',
                                    right: 0,
                                    top: '100%',
                                    zIndex: 10,
                                    background: 'var(--ax-surface)',
                                    border: '1px solid var(--ax-border)',
                                    borderRadius: 8,
                                    padding: 4,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 4,
                                    minWidth: 110,
                                    boxShadow: 'var(--ax-shadow)'
                                  }}
                                >
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={async () => {
                                      setRowMenuId(null);
                                      const full = await window.nikibill.voucher.get(v.id);
                                      onPrintVoucher(full ?? v);
                                    }}
                                  >
                                    <Printer size={13} /> Print
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger"
                                    onClick={async () => {
                                      setRowMenuId(null);
                                      await window.nikibill.voucher.delete(v.id);
                                      await load();
                                    }}
                                  >
                                    <Trash2 size={13} /> Delete
                                  </button>
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                        {partyVouchers.length === 0 ? (
                          <tr>
                            <td colSpan={8} style={{ textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                              No transactions recorded for {activeParty.name} yet.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div className="card">Select a party from the directory or click + Add Party.</div>
            )}
          </div>
        </div>
      ) : subTab === 'AGING' ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Receivable &amp; Payable Aging (0-30 / 31-60 / 61-90 / 90+ Days)</h3>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Party</th>
                  <th>Type</th>
                  <th className="num">0-30d</th>
                  <th className="num">31-60d</th>
                  <th className="num">61-90d</th>
                  <th className="num">90+d</th>
                  <th className="num">Net Balance</th>
                </tr>
              </thead>
              <tbody>
                {aging.map((a) => (
                  <tr key={a.partyId}>
                    <td>
                      <strong>{a.partyName}</strong>
                    </td>
                    <td>{a.partyType}</td>
                    <td className="num">{formatINR(a.bucket0to30)}</td>
                    <td className="num">{formatINR(a.bucket31to60)}</td>
                    <td className="num">{formatINR(a.bucket61to90)}</td>
                    <td className="num">{formatINR(a.bucket90Plus)}</td>
                    <td className="num">
                      <strong>{formatINR(a.totalBalance)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'LOYALTY' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Award size={18} color="var(--ax-warn)" /> Customer Loyalty Points
            </h3>
            {activeParty ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="badge badge-info">
                  {activeParty.name}: {activeParty.loyaltyPoints ?? 0} pts
                </span>
                <input
                  type="number"
                  className="input"
                  style={{ width: 90 }}
                  value={loyaltyDelta}
                  onChange={(e) => setLoyaltyDelta(parseFloat(e.target.value) || 0)}
                />
                <input
                  className="input"
                  style={{ width: 160 }}
                  value={loyaltyReason}
                  onChange={(e) => setLoyaltyReason(e.target.value)}
                  placeholder="Reason"
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    await window.nikibill.loyalty.adjust(
                      company.id,
                      activeParty.id,
                      loyaltyDelta,
                      loyaltyReason
                    );
                    await load();
                  }}
                >
                  Apply Points
                </button>
              </div>
            ) : null}
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Party</th>
                  <th className="num">Points Delta</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {loyaltyTxns.map((lt) => (
                  <tr key={lt.id}>
                    <td>{lt.date}</td>
                    <td>{lt.partyName}</td>
                    <td className="num">{lt.pointsDelta > 0 ? `+${lt.pointsDelta}` : lt.pointsDelta}</td>
                    <td>{lt.reason}</td>
                  </tr>
                ))}
                {loyaltyTxns.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                      Loyalty points are earned automatically on sales (1 pt per ₹100) or adjusted manually above.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'WHATSAPP' ? (
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageCircle size={18} color="#16a34a" /> WhatsApp Connect (Local Quick Messaging)
          </h3>
          <p style={{ color: 'var(--ax-text-muted)' }}>
            Send instant payment reminders and invoice balance messages to any party via WhatsApp Web / Desktop (`wa.me`).
          </p>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Party</th>
                  <th>Phone</th>
                  <th className="num">Current Balance</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {parties.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong></td>
                    <td>{p.phone || '—'}</td>
                    <td className="num">{formatINR(p.currentBalance)}</td>
                    <td>
                      <button type="button" className="btn btn-sm" onClick={() => openWhatsAppForParty(p)}>
                        <MessageCircle size={14} color="#16a34a" /> Message on WhatsApp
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
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} /> Vyapar Network (Local Business Directory)
          </h3>
          <p style={{ color: 'var(--ax-text-muted)' }}>
            Registered GSTIN suppliers and buyers in your local NikiBill network for rapid B2B billing.
          </p>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Business Name</th>
                  <th>GSTIN</th>
                  <th>State</th>
                  <th>Phone</th>
                </tr>
              </thead>
              <tbody>
                {parties.filter((p) => p.gstin).map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong></td>
                    <td>{p.gstin}</td>
                    <td>{INDIAN_STATES[p.stateCode] ?? p.stateCode}</td>
                    <td>{p.phone || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Party Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? 'Edit Party' : 'Add Party'}
        wide
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div>
              <label className="field-label">Party Name *</label>
              <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Party Type</label>
              <select className="select" value={type} onChange={(e) => setType(e.target.value as PartyType)}>
                <option value="CUSTOMER">Customer</option>
                <option value="SUPPLIER">Supplier</option>
                <option value="BOTH">Both</option>
              </select>
            </div>
            <div>
              <label className="field-label">Phone Number</label>
              <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label className="field-label">GSTIN</label>
              <input
                className="input"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="15-digit GSTIN"
              />
              {!gstCheck.valid ? (
                <small style={{ color: 'var(--ax-danger)' }}>{gstCheck.error}</small>
              ) : null}
            </div>
            <div>
              <label className="field-label">State</label>
              <select className="select" value={stateCode} onChange={(e) => setStateCode(e.target.value)}>
                {Object.entries(INDIAN_STATES).map(([c, s]) => (
                  <option key={c} value={c}>
                    {c} - {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Party Group</label>
              <input className="input" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Email</label>
              <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Opening Balance (₹)</label>
              <input
                type="number"
                className="input"
                value={openingBalance}
                disabled={Boolean(editId)}
                onChange={(e) => setOpeningBalance(parseFloat(e.target.value) || 0)}
              />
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
            <div>
              <label className="field-label">Party Status</label>
              <select
                className="select"
                value={partyStatus}
                onChange={(e) => setPartyStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>
          <div className="form-grid">
            <div>
              <label className="field-label">Billing Address</label>
              <textarea
                className="textarea"
                rows={2}
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Shipping Address</label>
              <textarea
                className="textarea"
                rows={2}
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid">
            <div>
              <label className="field-label">{settings.customPartyFields[0]?.label || 'Custom Field 1'}</label>
              <input className="input" value={cf1} onChange={(e) => setCf1(e.target.value)} />
            </div>
            <div>
              <label className="field-label">{settings.customPartyFields[1]?.label || 'Custom Field 2'}</label>
              <input className="input" value={cf2} onChange={(e) => setCf2(e.target.value)} />
            </div>
            <div>
              <label className="field-label">{settings.customPartyFields[2]?.label || 'Custom Field 3'}</label>
              <input className="input" value={cf3} onChange={(e) => setCf3(e.target.value)} />
            </div>
            <div>
              <label className="field-label">{settings.customPartyFields[3]?.label || 'Custom Field 4'}</label>
              <input className="input" value={cf4} onChange={(e) => setCf4(e.target.value)} />
            </div>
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

      {/* Quick Contact Importer Modal */}
      <ModalDialog
        open={importerOpen}
        onClose={() => setImporterOpen(false)}
        title="Quick Contact Importer"
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const res = await window.nikibill.excel.importParties(company.id);
                if (res) {
                  setImporterOpen(false);
                  await load();
                  void appAlert(`Imported ${res.imported}, updated ${res.updated} parties.`, { variant: 'success' });
                }
              }}
            >
              <Upload size={14} /> Import Excel / CSV File
            </button>
            <button type="button" className="btn btn-primary" onClick={handleBulkPasteContacts}>
              Import Pasted Contacts
            </button>
          </>
        }
      >
        <p style={{ marginTop: 0, color: 'var(--ax-text-muted)' }}>
          Paste contacts one per line as <code>Name, Phone, Address</code> or import directly from an Excel/CSV file:
        </p>
        <textarea
          className="textarea"
          rows={6}
          placeholder={'SADHA INFRA, 9876543210, PUTUTHAKU\nISWARYA AKKA, 9840011223, THIRUVALAM'}
          value={pasteContacts}
          onChange={(e) => setPasteContacts(e.target.value)}
        />
      </ModalDialog>

      {/* Payment Reminder Alarm Modal */}
      <ModalDialog
        open={reminderOpen}
        onClose={() => setReminderOpen(false)}
        title="Payment Reminder Alarm"
        footer={
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              if (!activeParty) return;
              await window.nikibill.party.upsert({
                ...activeParty,
                reminderDays
              });
              setReminderOpen(false);
              await load();
            }}
          >
            Save Reminder
          </button>
        }
      >
        {activeParty ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              Set automatic overdue reminder interval for <strong>{activeParty.name}</strong>:
            </div>
            <div>
              <label className="field-label">Remind every (days after due date)</label>
              <input
                type="number"
                className="input"
                value={reminderDays}
                onChange={(e) => setReminderDays(parseInt(e.target.value, 10) || 7)}
              />
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </>
  );
};
