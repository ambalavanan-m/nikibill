import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRightLeft, Barcode, Plus, Printer, Scale, Trash2 } from 'lucide-react';
import type {
  Company,
  Item,
  Party,
  PaymentMode,
  StaffUser,
  Voucher,
  VoucherItemInput,
  VoucherType
} from '../../../shared/types';
import { calculateVoucherTotals, formatINR, INDIAN_STATES } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';

interface BillingPageProps {
  company: Company;
  staff: StaffUser;
  mode: 'SALE' | 'PURCHASE' | 'POS';
  onPrintVoucher: (v: Voucher) => void;
}

const SALE_TYPES: Array<{ value: VoucherType; label: string }> = [
  { value: 'SALE_INVOICE', label: 'Sale Invoice (Tax)' },
  { value: 'BILL_OF_SUPPLY', label: 'Bill of Supply' },
  { value: 'ESTIMATE', label: 'Estimate / Quotation' },
  { value: 'PROFORMA', label: 'Proforma Invoice' },
  { value: 'DELIVERY_CHALLAN', label: 'Delivery Challan' },
  { value: 'SALE_ORDER', label: 'Sale Order' },
  { value: 'SALE_RETURN', label: 'Sale Return / Credit Note' },
  { value: 'PAYMENT_IN', label: 'Payment-In (Receipt)' }
];

const PURCHASE_TYPES: Array<{ value: VoucherType; label: string }> = [
  { value: 'PURCHASE_BILL', label: 'Purchase Bill' },
  { value: 'PURCHASE_ORDER', label: 'Purchase Order' },
  { value: 'PURCHASE_RETURN', label: 'Purchase Return / Debit Note' },
  { value: 'PAYMENT_OUT', label: 'Payment-Out' }
];

export const BillingPage: React.FC<BillingPageProps> = ({
  company,
  staff,
  mode,
  onPrintVoucher
}) => {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [activeTab, setActiveTab] = useState<VoucherType>(
    mode === 'POS' ? 'POS_BILL' : mode === 'PURCHASE' ? 'PURCHASE_BILL' : 'SALE_INVOICE'
  );
  const [modalOpen, setModalOpen] = useState(mode === 'POS');

  // Form state
  const [voucherType, setVoucherType] = useState<VoucherType>(activeTab);
  const [voucherDate, setVoucherDate] = useState(new Date().toISOString().slice(0, 10));
  const [partyId, setPartyId] = useState<number | ''>('');
  const [partyName, setPartyName] = useState('Cash Customer (Walk-in)');
  const [partyGstin, setPartyGstin] = useState('');
  const [posCode, setPosCode] = useState(company.stateCode);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [cashAmount, setCashAmount] = useState<number>(0);
  const [upiAmount, setUpiAmount] = useState<number>(0);
  const [cardAmount, setCardAmount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [convertedFromId, setConvertedFromId] = useState<number | null>(null);
  const [lines, setLines] = useState<VoucherItemInput[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scalePort, setScalePort] = useState('');
  const barcodeRef = useRef<HTMLInputElement>(null);

  const loadAll = async () => {
    const [v, p, it] = await Promise.all([
      window.nikibill.voucher.list(company.id),
      window.nikibill.party.list(company.id),
      window.nikibill.item.list(company.id)
    ]);
    setVouchers(v);
    setParties(p);
    setItems(it);
  };

  useEffect(() => {
    loadAll();
  }, [company.id]);

  useEffect(() => {
    const nextType: VoucherType =
      mode === 'POS' ? 'POS_BILL' : mode === 'PURCHASE' ? 'PURCHASE_BILL' : 'SALE_INVOICE';
    setActiveTab(nextType);
    setVoucherType(nextType);
    if (mode === 'POS') setModalOpen(true);
  }, [mode]);

  const totals = useMemo(
    () =>
      calculateVoucherTotals(
        lines,
        company.stateCode,
        posCode,
        voucherType === 'BILL_OF_SUPPLY'
      ),
    [lines, company.stateCode, posCode, voucherType]
  );

  useEffect(() => {
    if (paymentMode !== 'CREDIT' && paymentMode !== 'SPLIT') {
      setPaidAmount(totals.grandTotal);
    } else if (paymentMode === 'CREDIT') {
      setPaidAmount(0);
    }
  }, [totals.grandTotal, paymentMode]);

  const addItemLine = (item: Item, qty = 1) => {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === item.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + qty };
        return copy;
      }
      const rate = mode === 'PURCHASE' ? item.purchasePrice : item.salePrice;
      return [
        ...prev,
        {
          itemId: item.id,
          itemName: item.name,
          hsnSac: item.hsnSac,
          unit: item.baseUnit,
          qty,
          rate,
          discountPercent: 0,
          taxRate: item.taxRate,
          cessRate: item.cessRate,
          taxInclusive: item.taxInclusive
        }
      ];
    });
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return;
    const match = items.find(
      (i) =>
        i.barcode.toLowerCase() === q ||
        i.sku.toLowerCase() === q ||
        i.name.toLowerCase().includes(q)
    );
    if (match) {
      addItemLine(match, 1);
      setBarcodeInput('');
    }
  };

  const handleScaleRead = async () => {
    try {
      const ports = await window.nikibill.hw.listPorts();
      const target = scalePort || ports[0]?.path;
      if (!target) {
        alert('No COM serial ports detected for weighing scale.');
        return;
      }
      setScalePort(target);
      const weight = await window.nikibill.hw.readScale(target, 9600);
      if (lines.length > 0 && weight > 0) {
        setLines((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { ...copy[copy.length - 1], qty: weight };
          return copy;
        });
      }
    } catch (err) {
      alert(`Scale read error: ${(err as Error).message}`);
    }
  };

  const handleSelectParty = (idStr: string) => {
    if (!idStr) {
      setPartyId('');
      setPartyName('Cash Customer (Walk-in)');
      setPartyGstin('');
      setPosCode(company.stateCode);
      return;
    }
    const p = parties.find((x) => x.id === Number(idStr));
    if (p) {
      setPartyId(p.id);
      setPartyName(p.name);
      setPartyGstin(p.gstin);
      setPosCode(p.stateCode || company.stateCode);
    }
  };

  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const isPaymentOnly = voucherType === 'PAYMENT_IN' || voucherType === 'PAYMENT_OUT';
    if (!isPaymentOnly && lines.length === 0) {
      alert('Add at least one item line.');
      return;
    }
    const effectivePaid =
      paymentMode === 'SPLIT' ? cashAmount + upiAmount + cardAmount : paidAmount;

    const created = await window.nikibill.voucher.create(
      {
        companyId: company.id,
        voucherType,
        voucherDate,
        partyId: partyId === '' ? null : partyId,
        partyName,
        partyGstin,
        placeOfSupplyCode: posCode,
        paymentMode,
        paidAmount: effectivePaid,
        cashAmount: paymentMode === 'SPLIT' ? cashAmount : undefined,
        upiAmount: paymentMode === 'SPLIT' ? upiAmount : undefined,
        cardAmount: paymentMode === 'SPLIT' ? cardAmount : undefined,
        notes,
        convertedFromId,
        items: lines
      },
      staff.name
    );

    setLines([]);
    setNotes('');
    setConvertedFromId(null);
    setModalOpen(false);
    await loadAll();
    onPrintVoucher(created);
  };

  const handleConvertEstimate = (est: Voucher) => {
    setVoucherType('SALE_INVOICE');
    setPartyId(est.partyId ?? '');
    setPartyName(est.partyName);
    setPartyGstin(est.partyGstin ?? '');
    setPosCode(est.placeOfSupplyCode);
    setConvertedFromId(est.id);
    setLines(
      est.items.map((it) => ({
        itemId: it.itemId,
        itemName: it.itemName,
        hsnSac: it.hsnSac,
        unit: it.unit,
        qty: it.qty,
        rate: it.rate,
        discountPercent: it.discountPercent,
        taxRate: it.taxRate,
        cessRate: it.cessRate,
        taxInclusive: it.taxInclusive
      }))
    );
    setModalOpen(true);
  };

  const tabs = mode === 'PURCHASE' ? PURCHASE_TYPES : SALE_TYPES;
  const visibleVouchers =
    mode === 'POS'
      ? vouchers.filter((v) => v.voucherType === 'POS_BILL')
      : vouchers.filter((v) => v.voucherType === activeTab);

  return (
    <>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {mode === 'POS' ? (
            <span className="tab-btn active">Counter POS Bills</span>
          ) : (
            tabs.map((t) => (
              <button
                key={t.value}
                type="button"
                className={`tab-btn ${activeTab === t.value ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(t.value);
                  setVoucherType(t.value);
                }}
              >
                {t.label}
              </button>
            ))
          )}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setVoucherType(mode === 'POS' ? 'POS_BILL' : activeTab);
            setLines([]);
            setConvertedFromId(null);
            setModalOpen(true);
          }}
        >
          <Plus size={16} /> New {(mode === 'POS' ? 'POS Bill' : activeTab.replace(/_/g, ' '))}
        </button>
      </div>

      <div className="card">
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Vouchers list">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>No</th>
                <th>Party</th>
                <th>Mode</th>
                <th>Status</th>
                <th className="num">Total</th>
                <th className="num">Balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleVouchers.map((v) => (
                <tr key={v.id}>
                  <td>{v.voucherDate}</td>
                  <td>
                    <strong>{v.voucherNo}</strong>
                  </td>
                  <td>{v.partyName}</td>
                  <td>{v.paymentMode}</td>
                  <td>
                    <span
                      className={`badge ${
                        v.status === 'PAID'
                          ? 'badge-success'
                          : v.status === 'CONVERTED'
                            ? 'badge-info'
                            : 'badge-warn'
                      }`}
                    >
                      {v.status}
                    </span>
                  </td>
                  <td className="num">{formatINR(v.grandTotal)}</td>
                  <td className="num">{formatINR(v.balanceDue)}</td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-sm" onClick={() => onPrintVoucher(v)}>
                      <Printer size={14} /> Print
                    </button>
                    {(v.voucherType === 'ESTIMATE' ||
                      v.voucherType === 'PROFORMA' ||
                      v.voucherType === 'SALE_ORDER') &&
                    v.status !== 'CONVERTED' ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleConvertEstimate(v)}
                      >
                        <ArrowRightLeft size={14} /> Convert to Invoice
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {visibleVouchers.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                    No records in this voucher type yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Create ${voucherType.replace(/_/g, ' ')}`}
        wide
      >
        <form onSubmit={handleSaveVoucher} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div>
              <label className="field-label">Voucher Type</label>
              <select
                className="select"
                value={voucherType}
                onChange={(e) => setVoucherType(e.target.value as VoucherType)}
              >
                {[...SALE_TYPES, ...PURCHASE_TYPES, { value: 'POS_BILL' as VoucherType, label: 'Counter POS Bill' }].map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Party (Customer / Supplier)</label>
              <select
                className="select"
                value={partyId}
                onChange={(e) => handleSelectParty(e.target.value)}
              >
                <option value="">Walk-in / Cash Party</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Date</label>
              <input
                type="date"
                className="input"
                value={voucherDate}
                onChange={(e) => setVoucherDate(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Place of Supply</label>
              <select
                className="select"
                value={posCode}
                onChange={(e) => setPosCode(e.target.value)}
              >
                {Object.entries(INDIAN_STATES).map(([code, name]) => (
                  <option key={code} value={code}>
                    {code} - {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {voucherType !== 'PAYMENT_IN' && voucherType !== 'PAYMENT_OUT' ? (
            <>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Barcode size={18} />
                  <input
                    ref={barcodeRef}
                    className="input"
                    autoFocus
                    placeholder="Scan Barcode / SKU or type item name + Enter..."
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    onKeyDown={handleBarcodeEnter}
                  />
                </div>
                <select
                  className="select"
                  style={{ width: 240 }}
                  value=""
                  onChange={(e) => {
                    const it = items.find((x) => x.id === Number(e.target.value));
                    if (it) addItemLine(it, 1);
                  }}
                >
                  <option value="">+ Pick Item from Catalog...</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} — ₹{mode === 'PURCHASE' ? it.purchasePrice : it.salePrice} (Stock:{' '}
                      {it.stockQty})
                    </option>
                  ))}
                </select>
                <button type="button" className="btn" onClick={handleScaleRead}>
                  <Scale size={16} /> Read Scale
                </button>
              </div>

              <div className="table-wrapper" style={{ maxBlockSize: 240 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="num">Qty</th>
                      <th className="num">Rate</th>
                      <th className="num">Disc %</th>
                      <th className="num">GST %</th>
                      <th className="num">Line Total</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.items.map((it, idx) => (
                      <tr key={idx}>
                        <td>{it.itemName}</td>
                        <td className="num">
                          <input
                            type="number"
                            step="0.01"
                            className="input"
                            style={{ width: 76 }}
                            value={it.qty}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setLines((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, qty: val } : x))
                              );
                            }}
                          />
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            step="0.01"
                            className="input"
                            style={{ width: 92 }}
                            value={it.rate}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setLines((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, rate: val } : x))
                              );
                            }}
                          />
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            step="0.1"
                            className="input"
                            style={{ width: 68 }}
                            value={it.discountPercent}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setLines((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, discountPercent: val } : x
                                )
                              );
                            }}
                          />
                        </td>
                        <td className="num">{it.taxRate}%</td>
                        <td className="num">
                          <strong>{formatINR(it.lineTotal)}</strong>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() =>
                              setLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}

          <div className="form-grid">
            <div>
              <label className="field-label">Payment Mode</label>
              <select
                className="select"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI / QR</option>
                <option value="CARD">Card</option>
                <option value="BANK">Bank Transfer</option>
                <option value="CREDIT">Credit (Pay Later)</option>
                <option value="SPLIT">Split Tender (Cash + UPI + Card)</option>
              </select>
            </div>
            {paymentMode === 'SPLIT' ? (
              <>
                <div>
                  <label className="field-label">Cash</label>
                  <input
                    type="number"
                    className="input"
                    value={cashAmount}
                    onChange={(e) => setCashAmount(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="field-label">UPI</label>
                  <input
                    type="number"
                    className="input"
                    value={upiAmount}
                    onChange={(e) => setUpiAmount(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="field-label">Card</label>
                  <input
                    type="number"
                    className="input"
                    value={cardAmount}
                    onChange={(e) => setCardAmount(parseFloat(e.target.value) || 0)}
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="field-label">Paid / Received Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(parseFloat(e.target.value) || 0)}
                />
              </div>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--ax-surface-2)',
              padding: 12,
              borderRadius: 'var(--ax-radius)'
            }}
          >
            <div>
              Taxable: <strong>{formatINR(totals.subtotal)}</strong> | CGST:{' '}
              <strong>{formatINR(totals.totalCgst)}</strong> | SGST:{' '}
              <strong>{formatINR(totals.totalSgst)}</strong> | IGST:{' '}
              <strong>{formatINR(totals.totalIgst)}</strong>
            </div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              Grand Total: {formatINR(totals.grandTotal)}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save &amp; Print Voucher
            </button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
};
