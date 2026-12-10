import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Barcode,
  Check,
  CheckCircle2,
  Edit3,
  FilePlus2,
  ImagePlus,
  Paperclip,
  Plus,
  Printer,
  Scale,
  Share2,
  Trash2,
  X,
  Zap
} from 'lucide-react';
import {
  DEFAULT_FIRM_SETTINGS,
  type Company,
  type Godown,
  type Item,
  type Party,
  type PaymentMode,
  type Salesman,
  type StaffUser,
  type Voucher,
  type VoucherItemInput,
  type VoucherType
} from '../../../shared/types';
import { calculateVoucherTotals, formatINR, INDIAN_STATES } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';
import { appAlert, appConfirm } from '../components/DialogProvider';
import { RowActionMenu } from '../components/RowActionMenu';
import { printVoucherDirect } from '../components/InvoicePrintPreview';

interface BillingPageProps {
  company: Company;
  companies: Company[];
  staff: StaffUser;
  mode: 'SALE' | 'PURCHASE' | 'POS';
  initialVoucherType?: VoucherType;
  openCreateTrigger?: number;
  onPrintVoucher: (v: Voucher) => void;
}

interface DraftInvoiceState {
  tabId: string;
  editingVoucherId?: number;
  label: string;
  voucherType: VoucherType;
  voucherNo: string;
  voucherDate: string;
  invoiceTime: string;
  dueDate: string;
  godownId: number | null;
  godownName: string;
  salesmanId: number | null;
  salesmanName: string;
  partyId: number | '';
  partyName: string;
  partyPhone: string;
  partyGstin: string;
  billingAddress: string;
  shippingAddress: string;
  posCode: string;
  isCredit: boolean;
  paymentMode: PaymentMode;
  paidAmount: number;
  cashAmount: number;
  upiAmount: number;
  cardAmount: number;
  bankAmount: number;
  wholesaleMode: boolean;
  invDiscPct: number;
  invDiscAmt: number;
  roundOffEnabled: boolean;
  manualRoundOff: number;
  termsTemplate: string;
  termsAndConditions: string;
  notes: string;
  showNotesBox: boolean;
  convertedFromId: number | null;
  customColumns: string[];
  attachments: Array<{ name: string; type: 'IMAGE' | 'DOCUMENT'; dataUrl: string }>;
  lines: VoucherItemInput[];
}

const SALE_TYPES: Array<{ value: VoucherType; label: string }> = [
  { value: 'SALE_INVOICE', label: 'Sale Invoices' },
  { value: 'BILL_OF_SUPPLY', label: 'Bill of Supply' },
  { value: 'ESTIMATE', label: 'Estimate / Quotation' },
  { value: 'PROFORMA', label: 'Proforma Invoice' },
  { value: 'PAYMENT_IN', label: 'Payment-In' },
  { value: 'SALE_ORDER', label: 'Sale Order' },
  { value: 'DELIVERY_CHALLAN', label: 'Delivery Challan' },
  { value: 'SALE_RETURN', label: 'Sale Return / Credit Note' }
];

const PURCHASE_TYPES: Array<{ value: VoucherType; label: string }> = [
  { value: 'PURCHASE_BILL', label: 'Purchase Bills' },
  { value: 'PAYMENT_OUT', label: 'Payment-Out' },
  { value: 'PURCHASE_ORDER', label: 'Purchase Order' },
  { value: 'PURCHASE_RETURN', label: 'Purchase Return / Debit Note' }
];

const TERMS_TEMPLATES: Record<string, string> = {
  SALE_TAMIL: 'வாழ்க நலமுடன்,\nநன்றி - மீண்டும் வருக.',
  RETAIL_ENG: 'Goods once sold will not be taken back. Subject to local jurisdiction.',
  B2B_GST: '1. Payment due within 15 days.\n2. Interest @ 18% p.a. on overdue invoices.'
};

function makeBlankRow(): VoucherItemInput {
  return {
    itemId: null,
    itemName: '',
    hsnSac: '',
    unit: 'PCS',
    qty: 1,
    freeQty: 0,
    mrp: 0,
    rate: 0,
    discountPercent: 0,
    discountAmount: 0,
    taxRate: 5,
    cessRate: 0,
    taxInclusive: false,
    customValues: {}
  };
}

export const BillingPage: React.FC<BillingPageProps> = ({
  company,
  staff,
  mode,
  initialVoucherType,
  openCreateTrigger = 0,
  onPrintVoucher
}) => {
  const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [godowns, setGodowns] = useState<Godown[]>([]);
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);

  const defaultType: VoucherType =
    initialVoucherType ??
    (mode === 'POS' ? 'POS_BILL' : mode === 'PURCHASE' ? 'PURCHASE_BILL' : 'SALE_INVOICE');

  const [activeListType, setActiveListType] = useState<VoucherType>(defaultType);
  const [editorOpen, setEditorOpen] = useState(mode === 'POS' || openCreateTrigger > 0);

  // List filters (Module 5.1)
  const [dateFilterMode, setDateFilterMode] = useState<'ALL' | 'TODAY' | 'THIS_MONTH' | 'CUSTOM'>(
    'THIS_MONTH'
  );
  const [fromDate, setFromDate] = useState(() =>
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)
  );
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [godownFilter, setGodownFilter] = useState<string>('ALL');
  const [userFilter, setUserFilter] = useState<string>('ALL');
  const [searchList, setSearchList] = useState('');
  const [rowMenuId, setRowMenuId] = useState<number | null>(null);

  const buildNewDraft = (
    idx: number,
    vType: VoucherType,
    godownList: Godown[]
  ): DraftInvoiceState => {
    const defG = godownList.find((g) => g.isDefault) ?? godownList[0];
    return {
      tabId: `draft-${Date.now()}-${idx}`,
      label: `${vType === 'PURCHASE_BILL' ? 'Purchase' : vType === 'POS_BILL' ? 'POS' : 'Sale'} #${idx}`,
      voucherType: vType,
      voucherNo: '',
      voucherDate: new Date().toISOString().slice(0, 10),
      invoiceTime: new Date().toTimeString().slice(0, 5),
      dueDate: '',
      godownId: defG?.id ?? null,
      godownName: defG?.name ?? 'Main Godown',
      salesmanId: null,
      salesmanName: '',
      partyId: '',
      partyName: settings.cashSaleDefault ? 'Cash Customer (Walk-in)' : '',
      partyPhone: '',
      partyGstin: '',
      billingAddress: '',
      shippingAddress: '',
      posCode: company.stateCode,
      isCredit: !settings.cashSaleDefault,
      paymentMode: settings.cashSaleDefault ? 'CASH' : 'CREDIT',
      paidAmount: 0,
      cashAmount: 0,
      upiAmount: 0,
      cardAmount: 0,
      bankAmount: 0,
      wholesaleMode: false,
      invDiscPct: 0,
      invDiscAmt: 0,
      roundOffEnabled: settings.roundOffEnabled,
      manualRoundOff: 0,
      termsTemplate: 'SALE_TAMIL',
      termsAndConditions: settings.defaultTerms || TERMS_TEMPLATES.SALE_TAMIL,
      notes: '',
      showNotesBox: false,
      convertedFromId: null,
      customColumns: [],
      attachments: [],
      lines: [makeBlankRow()]
    };
  };

  const [drafts, setDrafts] = useState<DraftInvoiceState[]>(() => [
    buildNewDraft(1, defaultType, [])
  ]);
  const [activeDraftIdx, setActiveDraftIdx] = useState(0);
  const [activeRowIdx, setActiveRowIdx] = useState(0);

  // Continuous Barcode Scan Modal (Module 5.2)
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanInput, setScanInput] = useState('');
  const [scannedQueue, setScannedQueue] = useState<Array<{ item: Item; code: string }>>([]);
  const scanInputRef = useRef<HTMLInputElement>(null);

  // Custom column prompt modal
  const [customColModal, setCustomColModal] = useState(false);
  const [newColName, setNewColName] = useState('');

  // Scale & Last 5 prices
  const [scalePort, setScalePort] = useState('');
  const [lastPricesPopup, setLastPricesPopup] = useState<{
    itemName: string;
    rows: Array<{ date: string; voucherNo: string; partyName: string; rate: number; qty: number }>;
  } | null>(null);
  const [printDropdownOpen, setPrintDropdownOpen] = useState(false);

  const loadAll = async () => {
    const [v, p, it, gd, sm] = await Promise.all([
      window.nikibill.voucher.list(company.id),
      window.nikibill.party.list(company.id),
      window.nikibill.item.list(company.id),
      window.nikibill.godown.list(company.id),
      window.nikibill.salesman.list(company.id)
    ]);
    setVouchers(v);
    setParties(p);
    setItems(it);
    setGodowns(gd);
    setSalesmen(sm);
    if (gd.length > 0) {
      const defG = gd.find((g: Godown) => g.isDefault) ?? gd[0];
      setDrafts((prev) =>
        prev.map((d) => (d.godownId ? d : { ...d, godownId: defG.id, godownName: defG.name }))
      );
    }
  };

  useEffect(() => {
    loadAll();
  }, [company.id]);

  useEffect(() => {
    const nextType: VoucherType =
      initialVoucherType ??
      (mode === 'POS' ? 'POS_BILL' : mode === 'PURCHASE' ? 'PURCHASE_BILL' : 'SALE_INVOICE');
    setActiveListType(nextType);
    if (mode === 'POS' || openCreateTrigger > 0) {
      setDrafts((prev) => {
        const copy = [...prev];
        if (copy[0] && copy[0].lines.every((l) => !l.itemName)) {
          copy[0] = buildNewDraft(1, nextType, godowns);
          return copy;
        }
        return [...copy, buildNewDraft(copy.length + 1, nextType, godowns)];
      });
      setEditorOpen(true);
    } else {
      setEditorOpen(false);
    }
  }, [mode, initialVoucherType, openCreateTrigger]);

  const draft = drafts[activeDraftIdx] ?? drafts[0];

  const updateDraft = (patch: Partial<DraftInvoiceState>) => {
    setDrafts((prev) =>
      prev.map((d, idx) => (idx === activeDraftIdx ? { ...d, ...patch } : d))
    );
  };

  const validLines = useMemo(
    () => draft.lines.filter((l) => l.itemName.trim() !== ''),
    [draft.lines]
  );

  const totals = useMemo(
    () =>
      calculateVoucherTotals(
        validLines,
        company.stateCode,
        draft.posCode || company.stateCode,
        draft.voucherType === 'BILL_OF_SUPPLY' || !settings.enableGst,
        draft.roundOffEnabled ? 0 : draft.manualRoundOff,
        draft.invDiscPct,
        draft.invDiscAmt,
        draft.roundOffEnabled ? settings.roundOffNearest || 1 : 0
      ),
    [
      validLines,
      company.stateCode,
      draft.posCode,
      draft.voucherType,
      draft.roundOffEnabled,
      draft.manualRoundOff,
      draft.invDiscPct,
      draft.invDiscAmt,
      settings.enableGst,
      settings.roundOffNearest
    ]
  );

  useEffect(() => {
    if (!draft.isCredit && draft.paymentMode !== 'SPLIT') {
      updateDraft({ paidAmount: totals.grandTotal });
    } else if (draft.isCredit) {
      updateDraft({ paidAmount: 0, paymentMode: 'CREDIT' });
    }
  }, [totals.grandTotal, draft.isCredit, draft.paymentMode]);

  const selectItemIntoRow = (rowIdx: number, item: Item) => {
    const isPurchase = draft.voucherType.startsWith('PURCHASE');
    const rate = isPurchase
      ? item.purchasePrice
      : draft.wholesaleMode && item.wholesalePrice > 0
        ? item.wholesalePrice
        : item.salePrice;

    const nextLines = [...draft.lines];
    nextLines[rowIdx] = {
      ...nextLines[rowIdx],
      itemId: item.id,
      itemName: item.name,
      hsnSac: item.hsnSac,
      unit: item.baseUnit,
      mrp: item.mrp,
      qty: nextLines[rowIdx].qty || 1,
      rate,
      taxRate: item.taxRate,
      cessRate: item.cessRate,
      taxInclusive: item.taxInclusive,
      batchNo: item.batchNo,
      expiryDate: item.expiryDate,
      mfgDate: item.mfgDate,
      size: item.size,
      modelNo: item.modelNo,
      serialNo: item.serialNo
    };
    if (rowIdx === nextLines.length - 1) {
      nextLines.push(makeBlankRow());
    }
    updateDraft({ lines: nextLines });
  };

  const handleBarcodeScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim();
    if (!code) return;
    const match = items.find(
      (i) =>
        i.barcode.toLowerCase() === code.toLowerCase() ||
        i.sku.toLowerCase() === code.toLowerCase() ||
        i.name.toLowerCase() === code.toLowerCase()
    );
    if (!match) {
      void appAlert(`Barcode/SKU "${code}" not found in Items Master.`, { variant: 'warning' });
      setScanInput('');
      return;
    }
    setScannedQueue((prev) => [...prev, { item: match, code }]);
    setScanInput('');
    scanInputRef.current?.focus();
  };

  const applyScannedQueueToInvoice = () => {
    const nextLines = [...draft.lines.filter((l) => l.itemName.trim() !== '')];
    for (const entry of scannedQueue) {
      const existingIdx = nextLines.findIndex((l) => l.itemId === entry.item.id);
      if (existingIdx >= 0) {
        nextLines[existingIdx] = {
          ...nextLines[existingIdx],
          qty: (nextLines[existingIdx].qty || 0) + 1
        };
      } else {
        const isPurchase = draft.voucherType.startsWith('PURCHASE');
        nextLines.push({
          ...makeBlankRow(),
          itemId: entry.item.id,
          itemName: entry.item.name,
          hsnSac: entry.item.hsnSac,
          unit: entry.item.baseUnit,
          mrp: entry.item.mrp,
          qty: 1,
          rate: isPurchase ? entry.item.purchasePrice : entry.item.salePrice,
          taxRate: entry.item.taxRate,
          cessRate: entry.item.cessRate,
          taxInclusive: entry.item.taxInclusive
        });
      }
    }
    nextLines.push(makeBlankRow());
    updateDraft({ lines: nextLines });
    setScannedQueue([]);
    setScanModalOpen(false);
  };

  const handleSaveVoucher = async (printAfter?: 'REGULAR' | 'THERMAL') => {
    const isPaymentOnly =
      draft.voucherType === 'PAYMENT_IN' || draft.voucherType === 'PAYMENT_OUT';
    if (!isPaymentOnly && validLines.length === 0) {
      await appAlert('Add at least one item row before saving.', { variant: 'warning' });
      return;
    }
    try {
      const payload = {
        companyId: company.id,
        voucherType: draft.voucherType,
        voucherNo: draft.voucherNo.trim() || undefined,
        voucherDate: draft.voucherDate,
        invoiceTime: draft.invoiceTime,
        dueDate: draft.dueDate,
        godownId: draft.godownId,
        godownName: draft.godownName,
        salesmanId: draft.salesmanId,
        salesmanName: draft.salesmanName,
        partyId: draft.partyId ? Number(draft.partyId) : null,
        partyName: draft.partyName || 'Cash Customer',
        partyPhone: draft.partyPhone,
        partyGstin: draft.partyGstin,
        billingAddress: draft.billingAddress,
        shippingAddress: draft.shippingAddress,
        placeOfSupplyCode: draft.posCode || company.stateCode,
        paymentMode: draft.isCredit ? ('CREDIT' as const) : draft.paymentMode,
        paidAmount: isPaymentOnly ? draft.paidAmount : draft.isCredit ? 0 : draft.paidAmount,
        cashAmount: draft.cashAmount,
        upiAmount: draft.upiAmount,
        cardAmount: draft.cardAmount,
        bankAmount: draft.bankAmount,
        invoiceDiscountPercent: draft.invDiscPct,
        invoiceDiscountAmount: draft.invDiscAmt,
        roundOffEnabled: draft.roundOffEnabled,
        roundOff: draft.roundOffEnabled ? totals.roundOff : draft.manualRoundOff,
        notes: draft.notes,
        termsAndConditions: draft.termsAndConditions,
        convertedFromId: draft.convertedFromId,
        customColumns: draft.customColumns,
        attachments: draft.attachments,
        items: validLines
      };

      const saved = draft.editingVoucherId
        ? await window.nikibill.voucher.update(draft.editingVoucherId, payload, 'Owner')
        : await window.nikibill.voucher.create(payload, 'Owner');

      // Reset or close current draft tab
      if (drafts.length > 1) {
        const remaining = drafts.filter((_, i) => i !== activeDraftIdx);
        setDrafts(remaining);
        setActiveDraftIdx(Math.max(0, activeDraftIdx - 1));
      } else {
        setDrafts([buildNewDraft(1, draft.voucherType, godowns)]);
      }

      await loadAll();
      if (printAfter === 'REGULAR') {
        await printVoucherDirect(saved, company, 'REGULAR');
      } else if (printAfter === 'THERMAL') {
        await printVoucherDirect(saved, company, 'THERMAL');
      } else if (!settings.doNotShowInvoicePreview) {
        onPrintVoucher(saved);
      } else {
        await appAlert(`Saved ${saved.voucherNo} (${formatINR(saved.grandTotal)})`, {
          variant: 'success'
        });
      }
      if (mode !== 'POS') setEditorOpen(false);
    } catch (err) {
      await appAlert(err instanceof Error ? err.message : String(err), { variant: 'danger' });
    }
  };

  useEffect(() => {
    if (mode !== 'POS' && !editorOpen) return;
    const onSave = () => {
      void handleSaveVoucher();
    };
    const onSavePrint = () => {
      void handleSaveVoucher(settings.printerMode === 'THERMAL' ? 'THERMAL' : 'REGULAR');
    };
    window.addEventListener('nikibill:shortcut-save', onSave);
    window.addEventListener('nikibill:shortcut-save-print', onSavePrint);
    return () => {
      window.removeEventListener('nikibill:shortcut-save', onSave);
      window.removeEventListener('nikibill:shortcut-save-print', onSavePrint);
    };
  });

  const tabsForMode = mode === 'PURCHASE' ? PURCHASE_TYPES : SALE_TYPES;
  const today = new Date().toISOString().slice(0, 10);
  const monthPrefix = today.slice(0, 7);

  const filteredList = vouchers.filter((v) => {
    if (mode !== 'POS' && v.voucherType !== activeListType) return false;
    if (mode === 'POS' && v.voucherType !== 'POS_BILL') return false;
    if (dateFilterMode === 'TODAY' && v.voucherDate !== today) return false;
    if (dateFilterMode === 'THIS_MONTH' && !v.voucherDate.startsWith(monthPrefix)) return false;
    if (
      dateFilterMode === 'CUSTOM' &&
      (v.voucherDate < fromDate || v.voucherDate > toDate)
    )
      return false;
    if (godownFilter !== 'ALL' && String(v.godownId ?? '') !== godownFilter) return false;
    if (userFilter !== 'ALL' && v.createdBy !== userFilter) return false;
    if (
      searchList &&
      !v.voucherNo.toLowerCase().includes(searchList.toLowerCase()) &&
      !v.partyName.toLowerCase().includes(searchList.toLowerCase())
    )
      return false;
    return true;
  });

  const bannerTotal = filteredList.reduce((s, v) => s + v.grandTotal, 0);
  const bannerReceived = filteredList.reduce((s, v) => s + v.paidAmount, 0);
  const bannerBalance = filteredList.reduce((s, v) => s + v.balanceDue, 0);

  if (editorOpen) {
    const isPaymentOnly =
      draft.voucherType === 'PAYMENT_IN' || draft.voucherType === 'PAYMENT_OUT';
    const totalQtySum = validLines.reduce((s, l) => s + (l.qty || 0), 0);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* 5.2 Multi-Invoice Draft Tabs */}
        <div className="card" style={{ padding: '10px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="draft-tabs-bar" style={{ borderBlockEnd: 'none', paddingBottom: 0 }}>
              {drafts.map((d, idx) => (
                <button
                  key={d.tabId}
                  type="button"
                  className={`draft-tab-pill ${idx === activeDraftIdx ? 'active' : ''}`}
                  onClick={() => setActiveDraftIdx(idx)}
                >
                  <span>{d.label}</span>
                  {drafts.length > 1 ? (
                    <X
                      size={13}
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = drafts.filter((_, i) => i !== idx);
                        setDrafts(next);
                        setActiveDraftIdx(Math.max(0, idx - 1));
                      }}
                    />
                  ) : null}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm"
                title="Open Parallel Draft Sale"
                onClick={() => {
                  const next = buildNewDraft(drafts.length + 1, draft.voucherType, godowns);
                  setDrafts((prev) => [...prev, next]);
                  setActiveDraftIdx(drafts.length);
                }}
              >
                <Plus size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div style={{ display: 'flex', border: '1px solid var(--ax-border)', borderRadius: 8, overflow: 'hidden' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${draft.isCredit ? 'btn-primary' : ''}`}
                  style={{ borderRadius: 0, border: 'none' }}
                  onClick={() => updateDraft({ isCredit: true, paymentMode: 'CREDIT' })}
                >
                  Credit
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${!draft.isCredit ? 'btn-primary' : ''}`}
                  style={{ borderRadius: 0, border: 'none' }}
                  onClick={() =>
                    updateDraft({
                      isCredit: false,
                      paymentMode: draft.paymentMode === 'CREDIT' ? 'CASH' : draft.paymentMode
                    })
                  }
                >
                  Cash
                </button>
              </div>
              {mode !== 'POS' ? (
                <button type="button" className="btn btn-sm" onClick={() => setEditorOpen(false)}>
                  Back to List
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Document Metadata + Party Section */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div>
              <label className="field-label">Transaction Type</label>
              <select
                className="select"
                value={draft.voucherType}
                onChange={(e) => updateDraft({ voucherType: e.target.value as VoucherType })}
              >
                {[...SALE_TYPES, ...PURCHASE_TYPES, { value: 'POS_BILL', label: 'Counter POS Bill' }].map(
                  (t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="field-label">Godown</label>
              <select
                className="select"
                value={draft.godownId ?? ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const g = godowns.find((x) => x.id === id);
                  updateDraft({ godownId: id, godownName: g?.name ?? 'Main Godown' });
                }}
              >
                {godowns.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Invoice Number</label>
              <input
                className="input"
                placeholder="Auto"
                value={draft.voucherNo}
                onChange={(e) => updateDraft({ voucherNo: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Invoice Date</label>
              <input
                type="date"
                className="input"
                value={draft.voucherDate}
                onChange={(e) => updateDraft({ voucherDate: e.target.value })}
              />
            </div>
            {settings.addTimeOnTxn ? (
              <div>
                <label className="field-label">Time</label>
                <input
                  type="time"
                  className="input"
                  value={draft.invoiceTime}
                  onChange={(e) => updateDraft({ invoiceTime: e.target.value })}
                />
              </div>
            ) : null}
            <div>
              <label className="field-label">State of Supply</label>
              <select
                className="select"
                value={draft.posCode}
                onChange={(e) => updateDraft({ posCode: e.target.value })}
              >
                {Object.entries(INDIAN_STATES).map(([c, s]) => (
                  <option key={c} value={c}>
                    {s} ({c})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid">
            <div>
              <label className="field-label">Party</label>
              <select
                className="select"
                value={draft.partyId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const p = parties.find((x) => x.id === id);
                  updateDraft({
                    partyId: id || '',
                    partyName: p?.name ?? 'Cash Customer (Walk-in)',
                    partyPhone: p?.phone ?? '',
                    partyGstin: p?.gstin ?? '',
                    billingAddress: p?.billingAddress ?? '',
                    shippingAddress: p?.shippingAddress ?? '',
                    posCode: p?.stateCode || company.stateCode
                  });
                }}
              >
                <option value="">Walk-in / Cash Customer</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.phone ? `(${p.phone})` : ''}
                  </option>
                ))}
              </select>
            </div>
            {settings.billingNameOfParties ? (
              <div>
                <label className="field-label">Billing Name (Optional)</label>
                <input
                  className="input"
                  value={draft.partyName}
                  onChange={(e) => updateDraft({ partyName: e.target.value })}
                />
              </div>
            ) : null}
            <div>
              <label className="field-label">Phone No.</label>
              <input
                className="input"
                value={draft.partyPhone}
                onChange={(e) => updateDraft({ partyPhone: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Billing Address</label>
              <input
                className="input"
                value={draft.billingAddress}
                onChange={(e) => updateDraft({ billingAddress: e.target.value })}
              />
            </div>
            {settings.enableShippingAddress ? (
              <div>
                <label className="field-label">Shipping Address</label>
                <input
                  className="input"
                  value={draft.shippingAddress}
                  onChange={(e) => updateDraft({ shippingAddress: e.target.value })}
                />
              </div>
            ) : null}
            {salesmen.length > 0 ? (
              <div>
                <label className="field-label">Salesman</label>
                <select
                  className="select"
                  value={draft.salesmanId ?? ''}
                  onChange={(e) => {
                    const id = Number(e.target.value) || null;
                    const sm = salesmen.find((s) => s.id === id);
                    updateDraft({ salesmanId: id, salesmanName: sm?.name ?? '' });
                  }}
                >
                  <option value="">None</option>
                  {salesmen.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </div>

        {/* Line Items Grid */}
        {!isPaymentOnly ? (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-amber btn-sm"
                  onClick={() => {
                    setScannedQueue([]);
                    setScanModalOpen(true);
                    setTimeout(() => scanInputRef.current?.focus(), 60);
                  }}
                >
                  <Barcode size={15} /> Scan Code / Serial
                </button>
                {settings.wholesalePriceOnInvoice ? (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={draft.wholesaleMode}
                      onChange={(e) => updateDraft({ wholesaleMode: e.target.checked })}
                    />
                    Wholesale Price
                  </label>
                ) : null}
                <select
                  className="select"
                  style={{ width: 145, padding: '4px 8px', fontSize: 12 }}
                  value={scalePort}
                  onFocus={() =>
                    window.nikibill.hw.listPorts().then((ports: Array<{ path: string; manufacturer?: string }>) => {
                      if (ports.length > 0 && !scalePort) setScalePort(ports[0].path);
                    })
                  }
                  onChange={(e) => setScalePort(e.target.value)}
                >
                  <option value="">Scale COM Port</option>
                  {scalePort ? <option value={scalePort}>{scalePort}</option> : null}
                </select>
                {scalePort ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      try {
                        const wt = await window.nikibill.hw.readScale(scalePort);
                        const next = [...draft.lines];
                        if (next[activeRowIdx]) {
                          next[activeRowIdx] = { ...next[activeRowIdx], qty: wt };
                          updateDraft({ lines: next });
                        }
                      } catch (err) {
                        void appAlert(err instanceof Error ? err.message : String(err), { variant: 'danger' });
                      }
                    }}
                  >
                    <Scale size={14} /> Read Weight
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setCustomColModal(true)}
              >
                <Plus size={14} /> Add Custom Column
              </button>
            </div>

            <div className="table-wrapper" style={{ maxBlockSize: '420px' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th style={{ minWidth: 210 }}>ITEM</th>
                    <th>MRP</th>
                    <th>QTY</th>
                    {settings.freeItemQty ? <th>FREE</th> : null}
                    <th>UNIT</th>
                    <th>PRICE/UNIT</th>
                    <th>DISC %</th>
                    <th>DISC ₹</th>
                    <th>GST %</th>
                    {draft.customColumns.map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                    <th className="num">AMOUNT</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {draft.lines.map((line, idx) => {
                    const calc = totals.items.find((_, cIdx) => {
                      let validSeen = 0;
                      for (let k = 0; k <= idx; k++) {
                        if (draft.lines[k].itemName.trim() !== '') {
                          if (k === idx) return validSeen === cIdx;
                          validSeen++;
                        }
                      }
                      return false;
                    });
                    return (
                      <tr key={idx} onFocus={() => setActiveRowIdx(idx)}>
                        <td>
                          {idx === activeRowIdx ? (
                            <Zap size={14} color="#f59e0b" />
                          ) : (
                            idx + 1
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <select
                              className="select"
                              style={{ minWidth: 180 }}
                              value={line.itemId ?? ''}
                              onChange={(e) => {
                                const id = Number(e.target.value);
                                const it = items.find((x) => x.id === id);
                                if (it) selectItemIntoRow(idx, it);
                              }}
                            >
                              <option value="">Select or scan item...</option>
                              {items.map((it) => (
                                <option key={it.id} value={it.id}>
                                  {it.name} ({it.stockQty} {it.baseUnit})
                                </option>
                              ))}
                            </select>
                            {settings.showLast5Prices && line.itemId ? (
                              <button
                                type="button"
                                className="btn btn-sm"
                                title="Last 5 Prices"
                                onClick={async () => {
                                  const rows = await window.nikibill.item.lastPrices(
                                    company.id,
                                    line.itemId!,
                                    draft.voucherType.startsWith('PURCHASE') ? 'PURCHASE' : 'SALE'
                                  );
                                  setLastPricesPopup({ itemName: line.itemName, rows });
                                }}
                              >
                                5
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input"
                            style={{ width: 74 }}
                            value={line.mrp ?? 0}
                            onChange={(e) => {
                              const next = [...draft.lines];
                              next[idx] = { ...next[idx], mrp: parseFloat(e.target.value) || 0 };
                              updateDraft({ lines: next });
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            className="input"
                            style={{ width: 72 }}
                            value={line.qty}
                            onChange={(e) => {
                              const next = [...draft.lines];
                              next[idx] = { ...next[idx], qty: parseFloat(e.target.value) || 0 };
                              updateDraft({ lines: next });
                            }}
                          />
                        </td>
                        {settings.freeItemQty ? (
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              className="input"
                              style={{ width: 64 }}
                              value={line.freeQty ?? 0}
                              onChange={(e) => {
                                const next = [...draft.lines];
                                next[idx] = {
                                  ...next[idx],
                                  freeQty: parseFloat(e.target.value) || 0
                                };
                                updateDraft({ lines: next });
                              }}
                            />
                          </td>
                        ) : null}
                        <td>
                          <select
                            className="select"
                            style={{ width: 94 }}
                            value={line.unit}
                            onChange={(e) => {
                              const next = [...draft.lines];
                              next[idx] = { ...next[idx], unit: e.target.value };
                              updateDraft({ lines: next });
                            }}
                          >
                            <option value="NONE">NONE</option>
                            <option value="METERS">METERS</option>
                            <option value="PIECES">PIECES</option>
                            <option value="NUMBERS">NUMBERS</option>
                            <option value="PCS">PCS</option>
                            <option value="BOX">BOX</option>
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            className="input"
                            style={{ width: 88 }}
                            value={line.rate}
                            onChange={(e) => {
                              const next = [...draft.lines];
                              next[idx] = { ...next[idx], rate: parseFloat(e.target.value) || 0 };
                              updateDraft({ lines: next });
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            className="input"
                            style={{ width: 64 }}
                            value={line.discountPercent}
                            onChange={(e) => {
                              const next = [...draft.lines];
                              next[idx] = {
                                ...next[idx],
                                discountPercent: parseFloat(e.target.value) || 0,
                                discountAmount: 0
                              };
                              updateDraft({ lines: next });
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            className="input"
                            style={{ width: 72 }}
                            value={line.discountAmount ?? 0}
                            onChange={(e) => {
                              const next = [...draft.lines];
                              next[idx] = {
                                ...next[idx],
                                discountAmount: parseFloat(e.target.value) || 0,
                                discountPercent: 0
                              };
                              updateDraft({ lines: next });
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input"
                            style={{ width: 60 }}
                            value={line.taxRate}
                            onChange={(e) => {
                              const next = [...draft.lines];
                              next[idx] = { ...next[idx], taxRate: parseFloat(e.target.value) || 0 };
                              updateDraft({ lines: next });
                            }}
                          />
                        </td>
                        {draft.customColumns.map((col) => (
                          <td key={col}>
                            <input
                              className="input"
                              style={{ width: 90 }}
                              value={line.customValues?.[col] ?? ''}
                              onChange={(e) => {
                                const next = [...draft.lines];
                                next[idx] = {
                                  ...next[idx],
                                  customValues: {
                                    ...(next[idx].customValues ?? {}),
                                    [col]: e.target.value
                                  }
                                };
                                updateDraft({ lines: next });
                              }}
                            />
                          </td>
                        ))}
                        <td className="num">
                          <strong>{formatINR(calc?.lineTotal ?? 0)}</strong>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              title="Confirm & Next Row"
                              onClick={() => {
                                if (idx === draft.lines.length - 1) {
                                  updateDraft({ lines: [...draft.lines, makeBlankRow()] });
                                }
                                setActiveRowIdx(idx + 1);
                              }}
                            >
                              <Check size={13} color="var(--ax-success)" />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => {
                                const next = draft.lines.filter((_, i) => i !== idx);
                                updateDraft({ lines: next.length > 0 ? next : [makeBlankRow()] });
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'var(--ax-surface-2)', fontWeight: 700 }}>
                    <td colSpan={3}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => updateDraft({ lines: [...draft.lines, makeBlankRow()] })}
                      >
                        <Plus size={14} /> ADD ROW
                      </button>
                    </td>
                    <td>{totalQtySum}</td>
                    {settings.freeItemQty ? <td /> : null}
                    <td colSpan={5 + draft.customColumns.length} className="num">
                      TOTAL
                    </td>
                    <td className="num">{formatINR(totals.grandTotal)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        ) : null}

        {/* Invoice Footer: Terms (Tamil), Attachments & Settlement */}
        <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="field-label" style={{ margin: 0 }}>
                Terms &amp; Conditions:
              </span>
              <select
                className="select"
                style={{ width: 190 }}
                value={draft.termsTemplate}
                onChange={(e) => {
                  const k = e.target.value;
                  updateDraft({
                    termsTemplate: k,
                    termsAndConditions: TERMS_TEMPLATES[k] ?? ''
                  });
                }}
              >
                <option value="SALE_TAMIL">Sale Invoice (Tamil)</option>
                <option value="RETAIL_ENG">Retail Standard</option>
                <option value="B2B_GST">B2B GST Terms</option>
              </select>
            </div>
            <textarea
              className="textarea tamil-font"
              rows={3}
              value={draft.termsAndConditions}
              onChange={(e) => updateDraft({ termsAndConditions: e.target.value })}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => updateDraft({ showNotesBox: !draft.showNotesBox })}
              >
                <FilePlus2 size={14} /> + ADD DESCRIPTION
              </button>
              <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                <ImagePlus size={14} /> + ADD IMAGE
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () =>
                      updateDraft({
                        attachments: [
                          ...draft.attachments,
                          { name: f.name, type: 'IMAGE', dataUrl: String(r.result || '') }
                        ]
                      });
                    r.readAsDataURL(f);
                  }}
                />
              </label>
              <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                <Paperclip size={14} /> + ADD DOCUMENT
                <input
                  type="file"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    updateDraft({
                      attachments: [
                        ...draft.attachments,
                        { name: f.name, type: 'DOCUMENT', dataUrl: '' }
                      ]
                    });
                  }}
                />
              </label>
            </div>
            {draft.showNotesBox ? (
              <input
                className="input"
                placeholder="Additional invoice description / notes..."
                value={draft.notes}
                onChange={(e) => updateDraft({ notes: e.target.value })}
              />
            ) : null}
            {draft.attachments.length > 0 ? (
              <div style={{ fontSize: 12, color: 'var(--ax-text-muted)' }}>
                Attached: {draft.attachments.map((a) => a.name).join(', ')}
              </div>
            ) : null}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {settings.txnWiseDiscount ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ minWidth: 85, fontSize: 13 }}>Discount:</span>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="%"
                  value={draft.invDiscPct || ''}
                  onChange={(e) =>
                    updateDraft({ invDiscPct: parseFloat(e.target.value) || 0, invDiscAmt: 0 })
                  }
                />
                <span>%</span>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="₹"
                  value={draft.invDiscAmt || ''}
                  onChange={(e) =>
                    updateDraft({ invDiscAmt: parseFloat(e.target.value) || 0, invDiscPct: 0 })
                  }
                />
                <span>₹</span>
              </div>
            ) : null}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={draft.roundOffEnabled}
                  onChange={(e) => updateDraft({ roundOffEnabled: e.target.checked })}
                />
                Round Off
              </label>
              <span>{formatINR(totals.roundOff)}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 700 }}>
              <span>Total:</span>
              <span>{formatINR(totals.grandTotal)}</span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 8,
                background: draft.isCredit ? 'rgba(217, 119, 6, 0.1)' : 'rgba(22, 163, 74, 0.08)',
                border: `1px solid ${draft.isCredit ? 'rgba(217, 119, 6, 0.35)' : 'rgba(22, 163, 74, 0.3)'}`
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={!draft.isCredit}
                  onChange={(e) => {
                    const isPaid = e.target.checked;
                    if (isPaid) {
                      updateDraft({
                        isCredit: false,
                        paymentMode: draft.paymentMode === 'CREDIT' ? 'CASH' : draft.paymentMode,
                        paidAmount: totals.grandTotal
                      });
                    } else {
                      updateDraft({
                        isCredit: true,
                        paymentMode: 'CREDIT',
                        paidAmount: 0
                      });
                    }
                  }}
                />
                <span>Paid (Payment Received)</span>
              </label>
              {draft.isCredit ? (
                <span className="badge badge-warn">Due Payment: {formatINR(totals.grandTotal)}</span>
              ) : (
                <span className="badge badge-success">Paid in Full</span>
              )}
            </div>

            {!draft.isCredit ? (
              <div className="form-grid">
                <div>
                  <label className="field-label">Payment Mode</label>
                  <select
                    className="select"
                    value={draft.paymentMode}
                    onChange={(e) => updateDraft({ paymentMode: e.target.value as PaymentMode })}
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">G-PAY / UPI</option>
                    <option value="CARD">Card</option>
                    <option value="BANK">Bank Transfer</option>
                    <option value="SPLIT">Split</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Received / Paid (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={draft.paidAmount}
                    onChange={(e) => updateDraft({ paidAmount: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>
            ) : null}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6, position: 'relative' }}>
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setPrintDropdownOpen((o) => !o)}
                >
                  <Printer size={15} /> Print &#9662;
                </button>
                {printDropdownOpen ? (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      bottom: '100%',
                      marginBottom: 4,
                      background: 'var(--ax-surface)',
                      border: '1px solid var(--ax-border)',
                      borderRadius: 8,
                      padding: 4,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      minWidth: 160,
                      zIndex: 20,
                      boxShadow: 'var(--ax-shadow)'
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setPrintDropdownOpen(false);
                        handleSaveVoucher('THERMAL');
                      }}
                    >
                      Save &amp; Print Thermal
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setPrintDropdownOpen(false);
                        handleSaveVoucher('REGULAR');
                      }}
                    >
                      Save &amp; Print Regular A4
                    </button>
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                className="btn btn-purchase-blue"
                onClick={() => handleSaveVoucher()}
              >
                Save
              </button>
            </div>
          </div>
        </div>

        {/* Continuous Barcode Scan Modal */}
        <ModalDialog
          open={scanModalOpen}
          onClose={() => setScanModalOpen(false)}
          title="Scan code/serial"
          footer={
            <>
              <button type="button" className="btn" onClick={() => setScanModalOpen(false)}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={applyScannedQueueToInvoice}>
                Save ({scannedQueue.length} Entered)
              </button>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge badge-info">{scannedQueue.length} Entered</span>
              <small style={{ color: 'var(--ax-text-muted)' }}>
                Scan repeatedly — press Enter after each barcode
              </small>
            </div>
            <form onSubmit={handleBarcodeScanSubmit} style={{ display: 'flex', gap: 8 }}>
              <input
                ref={scanInputRef}
                autoFocus
                className="input"
                placeholder="Enter code/serial..."
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" title="Add Scanned Item">
                <Check size={16} />
              </button>
            </form>
            <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--ax-border)', borderRadius: 8 }}>
              {scannedQueue.map((s, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '6px 10px',
                    borderBottom: '1px solid var(--ax-border)',
                    fontSize: 13
                  }}
                >
                  <span>
                    <strong>{s.item.name}</strong> ({s.code})
                  </span>
                  <span>{formatINR(s.item.salePrice)}</span>
                </div>
              ))}
              {scannedQueue.length === 0 ? (
                <div style={{ padding: 14, textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                  Waiting for barcode scan...
                </div>
              ) : null}
            </div>
          </div>
        </ModalDialog>

        {/* Add Custom Column Modal */}
        <ModalDialog
          open={customColModal}
          onClose={() => setCustomColModal(false)}
          title="Add Custom Line Column"
          footer={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (newColName.trim() && !draft.customColumns.includes(newColName.trim())) {
                  updateDraft({ customColumns: [...draft.customColumns, newColName.trim()] });
                }
                setNewColName('');
                setCustomColModal(false);
              }}
            >
              Add Column
            </button>
          }
        >
          <input
            className="input"
            placeholder="Column title (e.g. Color, Piece No, Tailor)"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
          />
        </ModalDialog>

        {/* Last 5 Prices Modal */}
        <ModalDialog
          open={Boolean(lastPricesPopup)}
          onClose={() => setLastPricesPopup(null)}
          title={lastPricesPopup ? `Last 5 Prices — ${lastPricesPopup.itemName}` : 'Last 5 Prices'}
        >
          {lastPricesPopup?.rows.length ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Invoice #</th>
                  <th>Party</th>
                  <th className="num">Qty</th>
                  <th className="num">Rate</th>
                </tr>
              </thead>
              <tbody>
                {lastPricesPopup.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.date}</td>
                    <td>{r.voucherNo}</td>
                    <td>{r.partyName}</td>
                    <td className="num">{r.qty}</td>
                    <td className="num">{formatINR(r.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div>No previous transactions found for this item.</div>
          )}
        </ModalDialog>
      </div>
    );
  }

  return (
    <>
      {/* 5.1 List View Header & Tabs */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {tabsForMode.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`tab-btn ${activeListType === t.value ? 'active' : ''}`}
              onClick={() => setActiveListType(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`btn ${mode === 'PURCHASE' ? 'btn-purchase-blue' : 'btn-sale-coral'}`}
          onClick={() => {
            setDrafts((prev) => [
              ...prev.filter((d) => d.lines.some((l) => l.itemName)),
              buildNewDraft(prev.length + 1, activeListType, godowns)
            ]);
            setActiveDraftIdx(0);
            setEditorOpen(true);
          }}
        >
          <Plus size={16} /> + Add {tabsForMode.find((t) => t.value === activeListType)?.label || 'Bill'}
        </button>
      </div>

      {/* Filter Bar & Financial Metric Banner */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="select"
            style={{ width: 150 }}
            value={dateFilterMode}
            onChange={(e) => setDateFilterMode(e.target.value as typeof dateFilterMode)}
          >
            <option value="THIS_MONTH">Filter: This Month</option>
            <option value="TODAY">Filter: Today</option>
            <option value="CUSTOM">Filter: Custom</option>
            <option value="ALL">Filter: All Dates</option>
          </select>
          {dateFilterMode === 'CUSTOM' ? (
            <>
              <input
                type="date"
                className="input"
                style={{ width: 145 }}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <span>To</span>
              <input
                type="date"
                className="input"
                style={{ width: 145 }}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </>
          ) : null}
          <select
            className="select"
            style={{ width: 160 }}
            value={godownFilter}
            onChange={(e) => setGodownFilter(e.target.value)}
          >
            <option value="ALL">All Godowns</option>
            {godowns.map((g) => (
              <option key={g.id} value={String(g.id)}>
                {g.name}
              </option>
            ))}
          </select>
          <input
            className="input"
            style={{ width: 200 }}
            placeholder="Search Invoice # or Party..."
            value={searchList}
            onChange={(e) => setSearchList(e.target.value)}
          />
          <select
            className="select"
            style={{ width: 130 }}
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
          >
            <option value="ALL">All Users</option>
            <option value={staff.name}>{staff.name}</option>
          </select>
        </div>

        <div
          style={{
            background: 'var(--ax-accent-soft)',
            border: '1px solid var(--ax-border)',
            borderRadius: 10,
            padding: '10px 14px',
            display: 'flex',
            gap: 24,
            flexWrap: 'wrap',
            fontSize: 13
          }}
        >
          <span>
            <strong>Total {mode === 'PURCHASE' ? 'Purchases' : 'Sales'} Amount:</strong>{' '}
            {formatINR(bannerTotal)}
          </span>
          <span>
            <strong>Received / Paid:</strong> {formatINR(bannerReceived)}
          </span>
          <span>
            <strong>Balance:</strong> {formatINR(bannerBalance)}
          </span>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="card">
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Invoice #</th>
                <th>Party Name</th>
                <th>Transaction</th>
                <th>Payment Type</th>
                <th className="num">Amount</th>
                <th className="num">Balance</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredList.map((v) => (
                <tr key={v.id}>
                  <td>{v.voucherDate}</td>
                  <td>
                    <strong>{v.voucherNo}</strong>
                  </td>
                  <td>{v.partyName}</td>
                  <td>{v.voucherType.replace(/_/g, ' ')}</td>
                  <td>{v.paymentMode === 'UPI' ? 'G-PAY / UPI' : v.paymentMode}</td>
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
                            : v.status === 'CONVERTED'
                              ? 'badge-info'
                              : 'badge-danger'
                      }`}
                    >
                      {v.status}
                    </span>
                  </td>
                  <td style={{ position: 'relative' }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Print"
                        onClick={() => onPrintVoucher(v)}
                      >
                        <Printer size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Share on WhatsApp"
                        onClick={() => {
                          const txt = encodeURIComponent(
                            `${company.name} Invoice ${v.voucherNo} dated ${v.voucherDate} for ${formatINR(v.grandTotal)}. Balance: ${formatINR(v.balanceDue)}`
                          );
                          window.open(`https://wa.me/?text=${txt}`, '_blank');
                        }}
                      >
                        <Share2 size={14} />
                      </button>
                      <RowActionMenu
                        ariaLabel={`Actions for ${v.voucherNo}`}
                        actions={[
                          {
                            label: 'View / Edit',
                            icon: <Edit3 size={14} />,
                            onClick: async () => {
                              const full = await window.nikibill.voucher.get(v.id);
                              if (!full) return;
                              const d = buildNewDraft(drafts.length + 1, full.voucherType, godowns);
                              d.editingVoucherId = full.id;
                              d.label = `Edit ${full.voucherNo}`;
                              d.voucherNo = full.voucherNo;
                              d.voucherDate = full.voucherDate;
                              d.invoiceTime = full.invoiceTime;
                              d.dueDate = full.dueDate;
                              d.godownId = full.godownId ?? null;
                              d.godownName = full.godownName ?? '';
                              d.salesmanId = full.salesmanId ?? null;
                              d.salesmanName = full.salesmanName ?? '';
                              d.partyId = full.partyId ?? '';
                              d.partyName = full.partyName;
                              d.partyPhone = full.partyPhone ?? '';
                              d.partyGstin = full.partyGstin ?? '';
                              d.billingAddress = full.billingAddress ?? '';
                              d.shippingAddress = full.shippingAddress ?? '';
                              d.posCode = full.placeOfSupplyCode;
                              d.paymentMode = full.paymentMode;
                              d.isCredit = full.balanceDue > 0 && full.paidAmount === 0;
                              d.paidAmount = full.paidAmount;
                              d.notes = full.notes ?? '';
                              d.termsAndConditions = full.termsAndConditions ?? '';
                              d.lines = full.items.length > 0 ? [...full.items, makeBlankRow()] : [makeBlankRow()];
                              setDrafts((prev) => [...prev, d]);
                              setActiveDraftIdx(drafts.length);
                              setEditorOpen(true);
                            }
                          },
                          {
                            label: 'Print / Microsoft Print',
                            icon: <Printer size={14} />,
                            onClick: async () => {
                              const full = await window.nikibill.voucher.get(v.id);
                              onPrintVoucher(full ?? v);
                            }
                          },
                          ...(v.balanceDue > 0
                            ? [
                                {
                                  label: 'Mark as Paid',
                                  icon: <CheckCircle2 size={14} />,
                                  onClick: async () => {
                                    const ok = await appConfirm(
                                      `Mark ${v.voucherNo} (${formatINR(v.balanceDue)} due) as fully paid?`,
                                      { title: 'Confirm Payment', variant: 'info', confirmText: 'Mark Paid' }
                                    );
                                    if (!ok) return;
                                    await window.nikibill.voucher.markPaid(v.id, v.grandTotal, 'CASH');
                                    await loadAll();
                                  }
                                }
                              ]
                            : []),
                          ...((v.voucherType === 'ESTIMATE' ||
                            v.voucherType === 'PROFORMA' ||
                            v.voucherType === 'SALE_ORDER') &&
                          v.status !== 'CONVERTED'
                            ? [
                                {
                                  label: 'Convert to Invoice',
                                  icon: <ArrowRightLeft size={14} />,
                                  onClick: () => {
                                    const d = buildNewDraft(drafts.length + 1, 'SALE_INVOICE', godowns);
                                    d.partyId = v.partyId ?? '';
                                    d.partyName = v.partyName;
                                    d.partyPhone = v.partyPhone ?? '';
                                    d.partyGstin = v.partyGstin ?? '';
                                    d.posCode = v.placeOfSupplyCode;
                                    d.convertedFromId = v.id;
                                    d.lines = [...v.items, makeBlankRow()];
                                    setDrafts((prev) => [...prev, d]);
                                    setActiveDraftIdx(drafts.length);
                                    setEditorOpen(true);
                                  }
                                }
                              ]
                            : []),
                          {
                            label: 'Delete',
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onClick: async () => {
                              const ok = await appConfirm(
                                `Delete ${v.voucherNo} (${v.partyName})? Stock and party balance will be reversed.`,
                                { title: 'Confirm Delete', variant: 'danger', confirmText: 'Delete' }
                              );
                              if (!ok) return;
                              await window.nikibill.voucher.delete(v.id, 'Owner');
                              await loadAll();
                            }
                          }
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              ))}
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                    No transactions match the selected filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};
