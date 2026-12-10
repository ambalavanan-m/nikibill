import React, { useState } from 'react';
import { FileCheck, ScanText, Upload } from 'lucide-react';
import type { Company, OcrParsedBill } from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { appAlert } from '../components/DialogProvider';

interface OcrScannerPageProps {
  company: Company;
  onDraftCreated: () => void;
}

export const OcrScannerPage: React.FC<OcrScannerPageProps> = ({ company, onDraftCreated }) => {
  const [rawText, setRawText] = useState('');
  const [parsed, setParsed] = useState<OcrParsedBill | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      try {
        const res = await window.nikibill.ocr.scanImage(reader.result as string);
        setParsed(res);
        setRawText(res.rawText);
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleParseText = async () => {
    const res = await window.nikibill.ocr.parseText(rawText);
    setParsed(res);
  };

  const handleCreatePurchaseDraft = async () => {
    if (!parsed) return;
    await window.nikibill.voucher.create({
      companyId: company.id,
      voucherType: 'PURCHASE_BILL',
      voucherDate: parsed.invoiceDate || new Date().toISOString().slice(0, 10),
      voucherNo: parsed.invoiceNo || undefined,
      partyName: parsed.vendorName || 'Scanned Vendor',
      partyGstin: parsed.vendorGstin || '',
      placeOfSupplyCode: company.stateCode,
      paymentMode: 'CREDIT',
      paidAmount: 0,
      items:
        parsed.items.length > 0
          ? parsed.items.map((it) => ({
              itemName: it.name,
              hsnSac: '',
              unit: 'PCS',
              qty: it.qty || 1,
              rate: it.rate || it.amount,
              discountPercent: 0,
              taxRate: 18,
              cessRate: 0,
              taxInclusive: false
            }))
          : [
              {
                itemName: 'Scanned Bill Total',
                hsnSac: '',
                unit: 'NOS',
                qty: 1,
                rate: parsed.grandTotal || 0,
                discountPercent: 0,
                taxRate: 0,
                cessRate: 0,
                taxInclusive: true
              }
            ]
    });
    void appAlert('Purchase Bill created from scanned receipt!', { variant: 'success' });
    onDraftCreated();
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <ScanText size={18} /> Offline OCR Bill Scanner
        </h3>
        <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
          <Upload size={16} /> {busy ? 'Scanning Image...' : 'Upload Bill Image'}
          <input type="file" accept="image/*" hidden onChange={handleFile} />
        </label>
      </div>

      <div>
        <label className="field-label">Extracted or Pasted Receipt Text</label>
        <textarea
          className="textarea"
          rows={6}
          placeholder="Upload a bill image above or paste receipt text here..."
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
        />
        <div style={{ marginTop: 8 }}>
          <button type="button" className="btn" onClick={handleParseText}>
            Parse Receipt Text
          </button>
        </div>
      </div>

      {parsed ? (
        <div style={{ background: 'var(--ax-surface-2)', padding: 14, borderRadius: 10 }}>
          <div>
            <strong>Vendor:</strong> {parsed.vendorName} | <strong>GSTIN:</strong>{' '}
            {parsed.vendorGstin || 'Not detected'}
          </div>
          <div>
            <strong>Invoice No:</strong> {parsed.invoiceNo || '-'} | <strong>Date:</strong>{' '}
            {parsed.invoiceDate} | <strong>Grand Total:</strong> {formatINR(parsed.grandTotal)}
          </div>
          <div style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-primary" onClick={handleCreatePurchaseDraft}>
              <FileCheck size={16} /> Convert to Purchase Bill
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
