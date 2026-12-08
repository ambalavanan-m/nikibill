import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import type { Company, InvoiceTemplate, Voucher } from '../../../shared/types';
import { formatINR } from '../../../shared/gst';

interface InvoicePrintPreviewProps {
  open: boolean;
  onClose: () => void;
  voucher: Voucher | null;
  company: Company;
}

export const InvoicePrintPreview: React.FC<InvoicePrintPreviewProps> = ({
  open,
  onClose,
  voucher,
  company
}) => {
  const [template, setTemplate] = useState<InvoiceTemplate>(company.defaultTemplate || 'MODERN_A4');
  const [upiQr, setUpiQr] = useState('');
  const [thermalText, setThermalText] = useState('');

  useEffect(() => {
    if (!open || !voucher) return;
    if (company.upiId && voucher.balanceDue >= 0) {
      window.nikibill.hw
        .upiQr(
          company.upiId,
          company.name,
          voucher.balanceDue > 0 ? voucher.balanceDue : voucher.grandTotal,
          voucher.voucherNo
        )
        .then(setUpiQr)
        .catch(() => setUpiQr(''));
    }
    if (template === 'THERMAL_80MM' || template === 'THERMAL_58MM') {
      window.nikibill.hw
        .thermalPreview(voucher, company, template === 'THERMAL_58MM' ? 58 : 80)
        .then(setThermalText)
        .catch(() => setThermalText(''));
    }
  }, [open, voucher, company, template]);

  if (!voucher) return null;

  const isThermal = template === 'THERMAL_80MM' || template === 'THERMAL_58MM';

  const buildPrintableHtml = () => {
    if (isThermal) {
      return `<!doctype html><html><body style="font-family:monospace;white-space:pre;font-size:12px;margin:8px;">${thermalText}</body></html>`;
    }
    const accent = template === 'MODERN_A4' ? '#2563eb' : '#111827';
    const rows = voucher.items
      .map(
        (it, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><b>${it.itemName}</b><br/><small>HSN: ${it.hsnSac || '-'}</small></td>
        <td style="text-align:right">${it.qty} ${it.unit}</td>
        <td style="text-align:right">${it.rate.toFixed(2)}</td>
        <td style="text-align:right">${it.taxRate}%</td>
        <td style="text-align:right">${it.lineTotal.toFixed(2)}</td>
      </tr>`
      )
      .join('');
    return `<!doctype html><html><head><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#111;font-size:12px;}
      .hdr{display:flex;justify-content:space-between;border-bottom:2px solid ${accent};padding-bottom:12px;margin-bottom:14px;}
      table{width:100%;border-collapse:collapse;margin-top:12px;}
      th,td{border:1px solid #d1d5db;padding:7px;}
      th{background:#f3f4f6;text-align:left;}
      .tot{margin-top:14px;display:flex;justify-content:space-between;}
    </style></head><body>
      <div class="hdr">
        <div><h2 style="margin:0;color:${accent}">${company.name}</h2>
          <div>${company.address}</div>
          <div>GSTIN: ${company.gstin || 'N/A'} | Ph: ${company.phone}</div>
        </div>
        <div style="text-align:right">
          <h3 style="margin:0">${voucher.voucherType.replace(/_/g, ' ')}</h3>
          <div><b>No:</b> ${voucher.voucherNo}</div>
          <div><b>Date:</b> ${voucher.voucherDate}</div>
        </div>
      </div>
      <div><b>Bill To:</b> ${voucher.partyName} ${voucher.partyGstin ? `(GSTIN: ${voucher.partyGstin})` : ''}</div>
      <table>
        <thead><tr><th>#</th><th>Item & HSN</th><th style="text-align:right">Qty</th><th style="text-align:right">Rate</th><th style="text-align:right">GST</th><th style="text-align:right">Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="tot">
        <div>
          ${upiQr ? `<img src="${upiQr}" width="110" /><br/><small>Scan to Pay via UPI (${company.upiId})</small>` : ''}
        </div>
        <div style="min-width:240px">
          <div>Taxable: ${formatINR(voucher.subtotal)}</div>
          <div>CGST: ${formatINR(voucher.totalCgst)} | SGST: ${formatINR(voucher.totalSgst)} | IGST: ${formatINR(voucher.totalIgst)}</div>
          <h3 style="margin:6px 0">Grand Total: ${formatINR(voucher.grandTotal)}</h3>
          <div>Paid: ${formatINR(voucher.paidAmount)} | Balance: ${formatINR(voucher.balanceDue)}</div>
        </div>
      </div>
    </body></html>`;
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Invoice Preview — ${voucher.voucherNo}`}
      wide
      footer={
        <>
          <select
            className="select"
            style={{ width: 200 }}
            value={template}
            onChange={(e) => setTemplate(e.target.value as InvoiceTemplate)}
          >
            <option value="MODERN_A4">Modern A4 GST</option>
            <option value="CLASSIC_A4">Classic A4 GST</option>
            <option value="TALLY_A5">Compact A5</option>
            <option value="THERMAL_80MM">Thermal 80mm ESC/POS</option>
            <option value="THERMAL_58MM">Thermal 58mm ESC/POS</option>
          </select>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.nikibill.hw.printHtml(buildPrintableHtml())}
          >
            <Printer size={16} /> Print / Save PDF
          </button>
        </>
      }
    >
      {isThermal ? (
        <pre
          style={{
            fontFamily: 'monospace',
            background: '#fff',
            color: '#111',
            padding: 16,
            borderRadius: 8,
            maxWidth: template === 'THERMAL_58MM' ? 300 : 420,
            margin: '0 auto',
            overflowX: 'auto',
            border: '1px solid var(--ax-border)'
          }}
        >
          {thermalText}
        </pre>
      ) : (
        <div
          style={{
            background: '#fff',
            color: '#111',
            padding: 24,
            borderRadius: 8,
            border: '1px solid #d1d5db'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              borderBottom: `2px solid ${template === 'MODERN_A4' ? '#2563eb' : '#111827'}`,
              paddingBottom: 12,
              marginBottom: 14
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>{company.name}</h2>
              <div>{company.address}</div>
              <div>
                GSTIN: {company.gstin || 'Unregistered'} | Ph: {company.phone}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 700 }}>{voucher.voucherType.replace(/_/g, ' ')}</div>
              <div>No: {voucher.voucherNo}</div>
              <div>Date: {voucher.voucherDate}</div>
            </div>
          </div>
          <div style={{ marginBottom: 12 }}>
            <strong>Bill To:</strong> {voucher.partyName}{' '}
            {voucher.partyGstin ? `| GSTIN: ${voucher.partyGstin}` : ''}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f3f4f6' }}>
                <th style={{ border: '1px solid #d1d5db', padding: 6 }}>#</th>
                <th style={{ border: '1px solid #d1d5db', padding: 6 }}>Item &amp; HSN</th>
                <th style={{ border: '1px solid #d1d5db', padding: 6, textAlign: 'right' }}>Qty</th>
                <th style={{ border: '1px solid #d1d5db', padding: 6, textAlign: 'right' }}>Rate</th>
                <th style={{ border: '1px solid #d1d5db', padding: 6, textAlign: 'right' }}>GST</th>
                <th style={{ border: '1px solid #d1d5db', padding: 6, textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {voucher.items.map((it, idx) => (
                <tr key={idx}>
                  <td style={{ border: '1px solid #d1d5db', padding: 6 }}>{idx + 1}</td>
                  <td style={{ border: '1px solid #d1d5db', padding: 6 }}>
                    {it.itemName} <small style={{ color: '#6b7280' }}>({it.hsnSac || '-'})</small>
                  </td>
                  <td style={{ border: '1px solid #d1d5db', padding: 6, textAlign: 'right' }}>
                    {it.qty} {it.unit}
                  </td>
                  <td style={{ border: '1px solid #d1d5db', padding: 6, textAlign: 'right' }}>
                    {formatINR(it.rate)}
                  </td>
                  <td style={{ border: '1px solid #d1d5db', padding: 6, textAlign: 'right' }}>
                    {it.taxRate}%
                  </td>
                  <td style={{ border: '1px solid #d1d5db', padding: 6, textAlign: 'right' }}>
                    {formatINR(it.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <div>
              {upiQr ? (
                <div>
                  <img src={upiQr} alt="UPI QR" width={100} height={100} />
                  <div style={{ fontSize: 11, color: '#4b5563' }}>Scan &amp; Pay ({company.upiId})</div>
                </div>
              ) : null}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div>Taxable Value: {formatINR(voucher.subtotal)}</div>
              <div>
                CGST: {formatINR(voucher.totalCgst)} | SGST: {formatINR(voucher.totalSgst)} | IGST:{' '}
                {formatINR(voucher.totalIgst)}
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 6 }}>
                Grand Total: {formatINR(voucher.grandTotal)}
              </div>
              <div>
                Paid: {formatINR(voucher.paidAmount)} | Balance: {formatINR(voucher.balanceDue)}
              </div>
            </div>
          </div>
        </div>
      )}
    </ModalDialog>
  );
};
