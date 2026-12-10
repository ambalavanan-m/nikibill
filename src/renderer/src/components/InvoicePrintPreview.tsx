import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { appAlert } from './DialogProvider';
import {
  DEFAULT_FIRM_SETTINGS,
  type Company,
  type InvoiceTemplate,
  type Voucher
} from '../../../shared/types';
import { amountInWordsINR, formatINR } from '../../../shared/gst';

interface InvoicePrintPreviewProps {
  open: boolean;
  onClose: () => void;
  voucher: Voucher | null;
  company: Company;
  partyBalance?: number;
}

export function buildVoucherHtml(
  voucher: Voucher,
  company: Company,
  isThermal: boolean,
  template: InvoiceTemplate,
  upiQr = '',
  partyBalance?: number
): string {
  const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;
  const decimals = settings.printFooter.amountWithDecimal ? 2 : 0;
  const fontSizePx =
    settings.printFontSize === 'LARGE' ? 14 : settings.printFontSize === 'SMALL' ? 10 : 12;
  const fontFamily = settings.localLanguagePrinting
    ? "'Nirmala UI', 'Latha', 'Noto Sans Tamil', Arial, sans-serif"
    : 'Arial, sans-serif';

    if (isThermal) {
      const mmWidth =
        settings.thermalWidth === '2_INCH' || template === 'THERMAL_58MM'
          ? '58mm'
          : settings.thermalWidth === '4_INCH'
            ? '88mm'
            : '80mm';
      const itemRows = voucher.items
        .map(
          (it, idx) => `
          <tr>
            <td colspan="3" style="font-weight:${settings.useTextStyling ? '700' : '400'};padding-top:4px;">
              ${settings.printCols.sno ? `${idx + 1}. ` : ''}${it.itemName}
              ${settings.printCols.mrp && it.mrp ? ` (MRP ₹${it.mrp})` : ''}
            </td>
          </tr>
          <tr>
            <td>${it.qty}${settings.printCols.unit ? ` ${it.unit}` : ''}</td>
            <td style="text-align:right">${it.rate.toFixed(decimals)}</td>
            <td style="text-align:right">${it.lineTotal.toFixed(decimals)}</td>
          </tr>`
        )
        .join('');

      const totalQty = voucher.items.reduce((s, i) => s + (i.qty || 0), 0);
      const saved = voucher.items.reduce((s, i) => {
        const mrpDiff = i.mrp && i.mrp > i.rate ? (i.mrp - i.rate) * i.qty : 0;
        return s + mrpDiff + (i.discountAmount || 0);
      }, 0);

      return `<!doctype html><html><head><meta charset="utf-8"><style>
        @page { size: ${mmWidth} auto; margin: 2mm; }
        body { font-family: ${fontFamily}; font-size: ${fontSizePx}px; width: calc(${mmWidth} - 4mm); margin: 0 auto; color: #000; }
        .c { text-align: center; }
        .b { font-weight: ${settings.useTextStyling ? '700' : '500'}; }
        hr { border: none; border-top: 1px dashed #000; margin: 5px 0; }
        table { width: 100%; border-collapse: collapse; font-size: ${Math.max(9, fontSizePx - 1)}px; }
        td, th { padding: 1px 0; }
      </style></head><body>
        <div class="c">
          ${settings.printHeader.companyLogo && company.logoDataUrl ? `<img src="${company.logoDataUrl}" style="max-height:42px;margin-bottom:4px;"/><br/>` : ''}
          ${settings.printHeader.companyName ? `<div class="b" style="font-size:${fontSizePx + 3}px">${company.name}</div>` : ''}
          ${settings.printHeader.address && company.address ? `<div>${company.address}</div>` : ''}
          ${settings.printHeader.phone && company.phone ? `<div>Ph: ${company.phone}</div>` : ''}
          ${settings.printHeader.gstinOnSale && company.gstin ? `<div>GSTIN: ${company.gstin}</div>` : ''}
        </div>
        <hr/>
        <div><b>${voucher.voucherType.replace(/_/g, ' ')}</b> #${voucher.voucherNo}</div>
        <div>Date: ${voucher.voucherDate}${settings.printTimeOnInvoices && voucher.invoiceTime ? ` ${voucher.invoiceTime}` : ''}</div>
        <div>Party: ${voucher.partyName}</div>
        <hr/>
        <table>
          <thead><tr><th align="left">Qty</th><th align="right">Rate</th><th align="right">Amt</th></tr></thead>
          <tbody>${itemRows}</tbody>
        </table>
        <hr/>
        ${settings.printFooter.totalItemQty ? `<div>Total Qty: ${totalQty}</div>` : ''}
        <div class="b" style="display:flex;justify-content:space-between;font-size:${fontSizePx + 2}px">
          <span>TOTAL</span><span>${formatINR(voucher.grandTotal, decimals)}</span>
        </div>
        ${settings.printFooter.receivedAmount ? `<div style="display:flex;justify-content:space-between"><span>Paid (${voucher.paymentMode})</span><span>${formatINR(voucher.paidAmount, decimals)}</span></div>` : ''}
        ${settings.printFooter.balanceAmount && voucher.balanceDue > 0 ? `<div style="display:flex;justify-content:space-between"><span>Balance</span><span>${formatINR(voucher.balanceDue, decimals)}</span></div>` : ''}
        ${settings.printFooter.youSavedBadge && saved > 0 ? `<div class="c b" style="margin-top:4px;border:1px solid #000;padding:2px;">You Saved ${formatINR(saved, decimals)}!</div>` : ''}
        ${upiQr ? `<div class="c" style="margin-top:6px"><img src="${upiQr}" width="96"/></div>` : ''}
        ${settings.printFooter.termsAndConditions && voucher.termsAndConditions ? `<hr/><div class="c" style="white-space:pre-line">${voucher.termsAndConditions}</div>` : ''}
      </body></html>`;
    }

    const themeAccentMap = {
      THEME_1: '#2563eb',
      THEME_2: '#0f766e',
      THEME_3: '#dc2626',
      THEME_4: '#111827'
    };
    const accent = themeAccentMap[settings.printTheme] ?? '#2563eb';
    const totalQty = voucher.items.reduce((s, i) => s + (i.qty || 0), 0);
    const saved = voucher.items.reduce((s, i) => {
      const mrpDiff = i.mrp && i.mrp > i.rate ? (i.mrp - i.rate) * i.qty : 0;
      return s + mrpDiff + (i.discountAmount || 0);
    }, 0);

    const rows = voucher.items
      .map(
        (it, i) => `
      <tr>
        ${settings.printCols.sno ? `<td>${i + 1}</td>` : ''}
        <td>
          <b>${it.itemName}</b>
          ${settings.printCols.description && it.description ? `<br/><small>${it.description}</small>` : ''}
          ${it.hsnSac ? `<br/><small>HSN: ${it.hsnSac}</small>` : ''}
          ${settings.printCols.batchNo && it.batchNo ? ` <small>Batch: ${it.batchNo}</small>` : ''}
          ${settings.printCols.expDate && it.expiryDate ? ` <small>Exp: ${it.expiryDate}</small>` : ''}
        </td>
        ${settings.printCols.mrp ? `<td style="text-align:right">${(it.mrp || 0).toFixed(decimals)}</td>` : ''}
        <td style="text-align:right">${it.qty}${settings.printCols.unit ? ` ${it.unit}` : ''}</td>
        <td style="text-align:right">${it.rate.toFixed(decimals)}</td>
        <td style="text-align:right">${it.taxRate}%</td>
        <td style="text-align:right">${it.lineTotal.toFixed(decimals)}</td>
      </tr>`
      )
      .join('');

    return `<!doctype html><html><head><meta charset="utf-8"><style>
      body{font-family:${fontFamily};padding:24px;color:#111;font-size:${fontSizePx}px;}
      .hdr{display:flex;justify-content:space-between;border-bottom:2px solid ${accent};padding-bottom:12px;margin-bottom:14px;}
      table{width:100%;border-collapse:collapse;margin-top:12px;}
      th,td{border:1px solid #d1d5db;padding:7px;}
      th{background:#f3f4f6;text-align:left;}
      .tot{margin-top:14px;display:flex;justify-content:space-between;gap:16px;}
      .saved{display:inline-block;background:#ecfdf5;color:#065f46;border:1px solid #10b981;padding:4px 10px;border-radius:6px;font-weight:700;margin-top:6px;}
    </style></head><body>
      <div class="hdr">
        <div style="display:flex;gap:12px;align-items:center;">
          ${settings.printHeader.companyLogo && company.logoDataUrl ? `<img src="${company.logoDataUrl}" style="max-height:56px;"/>` : ''}
          <div>
            ${settings.printHeader.companyName ? `<h2 style="margin:0;color:${accent}">${company.name}</h2>` : ''}
            ${settings.printHeader.address ? `<div>${company.address}</div>` : ''}
            <div>
              ${settings.printHeader.gstinOnSale ? `GSTIN: ${company.gstin || 'N/A'}` : ''}
              ${settings.printHeader.phone ? ` | Ph: ${company.phone}` : ''}
              ${settings.printHeader.email && company.email ? ` | ${company.email}` : ''}
            </div>
          </div>
        </div>
        <div style="text-align:right">
          <h3 style="margin:0;color:${accent}">${voucher.voucherType.replace(/_/g, ' ')}</h3>
          <div><b>No:</b> ${voucher.voucherNo}</div>
          <div><b>Date:</b> ${voucher.voucherDate}${settings.printTimeOnInvoices && voucher.invoiceTime ? ` ${voucher.invoiceTime}` : ''}</div>
          ${voucher.godownName ? `<div><small>Godown: ${voucher.godownName}</small></div>` : ''}
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;gap:16px;">
        <div>
          <b>Bill To:</b> ${voucher.partyName} ${voucher.partyGstin ? `(GSTIN: ${voucher.partyGstin})` : ''}
          ${voucher.billingAddress ? `<div>${voucher.billingAddress}</div>` : ''}
          ${voucher.partyPhone ? `<div>Ph: ${voucher.partyPhone}</div>` : ''}
        </div>
        ${settings.printShippingAddress && voucher.shippingAddress ? `<div><b>Ship To:</b><div>${voucher.shippingAddress}</div></div>` : ''}
      </div>
      <table>
        <thead>
          <tr>
            ${settings.printCols.sno ? '<th>#</th>' : ''}
            <th>Item & HSN</th>
            ${settings.printCols.mrp ? '<th style="text-align:right">MRP</th>' : ''}
            <th style="text-align:right">Qty</th>
            <th style="text-align:right">Rate</th>
            <th style="text-align:right">GST</th>
            <th style="text-align:right">Total</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="tot">
        <div>
          ${upiQr ? `<img src="${upiQr}" width="110" /><br/><small>Scan to Pay via UPI (${company.upiId})</small>` : ''}
          ${settings.printFooter.amountInWords ? `<div style="margin-top:8px"><b>Amount in Words:</b> ${amountInWordsINR(voucher.grandTotal)}</div>` : ''}
          ${settings.printFooter.youSavedBadge && saved > 0 ? `<div class="saved">You Saved ${formatINR(saved, decimals)}!</div>` : ''}
          ${settings.printFooter.termsAndConditions && voucher.termsAndConditions ? `<div style="margin-top:10px;white-space:pre-line"><b>Terms &amp; Conditions:</b><br/>${voucher.termsAndConditions}</div>` : ''}
        </div>
        <div style="min-width:250px">
          ${settings.printFooter.totalItemQty ? `<div>Total Qty: ${totalQty}</div>` : ''}
          <div>Taxable: ${formatINR(voucher.subtotal, decimals)}</div>
          <div>CGST: ${formatINR(voucher.totalCgst, decimals)} | SGST: ${formatINR(voucher.totalSgst, decimals)} | IGST: ${formatINR(voucher.totalIgst, decimals)}</div>
          ${voucher.roundOff ? `<div>Round Off: ${formatINR(voucher.roundOff, decimals)}</div>` : ''}
          <h3 style="margin:6px 0;color:${accent}">Grand Total: ${formatINR(voucher.grandTotal, decimals)}</h3>
          ${settings.printFooter.receivedAmount ? `<div>Paid (${voucher.paymentMode}): ${formatINR(voucher.paidAmount, decimals)}</div>` : ''}
          ${settings.printFooter.balanceAmount ? `<div>Balance: ${formatINR(voucher.balanceDue, decimals)}</div>` : ''}
          ${settings.printFooter.currentPartyBalance && partyBalance !== undefined ? `<div><b>Party Balance:</b> ${formatINR(partyBalance, decimals)}</div>` : ''}
        </div>
      </div>
    </body></html>`;
}

export async function printVoucherDirect(
  voucher: Voucher,
  company: Company,
  mode: 'REGULAR' | 'THERMAL'
): Promise<void> {
  const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;
  let upiQr = '';
  if (company.upiId && voucher.balanceDue >= 0) {
    try {
      upiQr = await window.nikibill.hw.upiQr(
        company.upiId,
        company.name,
        voucher.balanceDue > 0 ? voucher.balanceDue : voucher.grandTotal,
        voucher.voucherNo
      );
    } catch {
      upiQr = '';
    }
  }
  const isThermal = mode === 'THERMAL';
  const html = buildVoucherHtml(
    voucher,
    company,
    isThermal,
    company.defaultTemplate || 'MODERN_A4',
    upiQr
  );
  const res = await window.nikibill.hw.printHtml(html, {
    silent: false,
    escPosComPort: isThermal ? settings.escPosComPort : undefined,
    autoCut: isThermal ? settings.autoCutPaper : false,
    openCashDrawer: isThermal ? settings.openCashDrawer : false
  });
  if (res && res.success === false && res.failureReason && res.failureReason !== 'cancelled') {
    await appAlert(`Print failed: ${res.failureReason}`, { variant: 'danger' });
  }
}

export const InvoicePrintPreview: React.FC<InvoicePrintPreviewProps> = ({
  open,
  onClose,
  voucher,
  company,
  partyBalance
}) => {
  const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;
  const [printerMode, setPrinterMode] = useState<'REGULAR' | 'THERMAL'>(settings.printerMode);
  const [template, setTemplate] = useState<InvoiceTemplate>(company.defaultTemplate || 'MODERN_A4');
  const [upiQr, setUpiQr] = useState('');
  const [thermalText, setThermalText] = useState('');

  useEffect(() => {
    setPrinterMode(settings.printerMode);
  }, [settings.printerMode, open]);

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
    const widthMm: 58 | 68 | 80 | 88 =
      settings.thermalWidth === '2_INCH' || template === 'THERMAL_58MM'
        ? 58
        : settings.thermalWidth === '4_INCH'
          ? 88
          : 80;
    const customCols = settings.thermalWidth === 'CUSTOM_48' ? 48 : undefined;
    if (printerMode === 'THERMAL' || template === 'THERMAL_80MM' || template === 'THERMAL_58MM') {
      window.nikibill.hw
        .thermalPreview(voucher, company, widthMm, customCols)
        .then(setThermalText)
        .catch(() => setThermalText(''));
    }
  }, [open, voucher, company, template, printerMode, settings.thermalWidth]);

  if (!voucher) return null;

  const isThermal =
    printerMode === 'THERMAL' || template === 'THERMAL_80MM' || template === 'THERMAL_58MM';

  const buildPrintableHtml = () =>
    buildVoucherHtml(voucher, company, isThermal, template, upiQr, partyBalance);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Print Preview — ${voucher.voucherNo}`}
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              try {
                const res = await window.nikibill.hw.printHtml(buildPrintableHtml(), {
                  silent: false,
                  escPosComPort: isThermal ? settings.escPosComPort : undefined,
                  autoCut: isThermal ? settings.autoCutPaper : false,
                  openCashDrawer: isThermal ? settings.openCashDrawer : false
                });
                if (res && res.success === false && res.failureReason && res.failureReason !== 'cancelled') {
                  await appAlert(`Print failed: ${res.failureReason}`, { variant: 'danger' });
                }
              } catch (err) {
                await appAlert(err instanceof Error ? err.message : String(err), { variant: 'danger' });
              }
            }}
          >
            <Printer size={16} /> {isThermal ? 'Print Thermal Receipt' : 'Print / Microsoft Print'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 12, marginBottom: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="field-label" style={{ margin: 0 }}>
          Printer Mode:
        </span>
        <select
          className="select"
          style={{ width: 170 }}
          value={printerMode}
          onChange={(e) => setPrinterMode(e.target.value as 'REGULAR' | 'THERMAL')}
        >
          <option value="REGULAR">Regular Printer (A4)</option>
          <option value="THERMAL">Thermal Printer (POS)</option>
        </select>

        {!isThermal ? (
          <select
            className="select"
            style={{ width: 220 }}
            value={template}
            onChange={(e) => setTemplate(e.target.value as InvoiceTemplate)}
          >
            <option value="MODERN_A4">Modern A4 GST Tax Invoice</option>
            <option value="CLASSIC_A4">Classic A4 Formal</option>
            <option value="TALLY_A5">Compact A5 Invoice</option>
          </select>
        ) : null}

        <span className="badge badge-info">
          Theme: {settings.printTheme.replace('_', ' ')} |{' '}
          {isThermal ? settings.thermalWidth.replace('_', ' ') : 'A4'}
        </span>
      </div>

      {isThermal ? (
        <pre
          style={{
            background: '#111827',
            color: '#f9fafb',
            padding: 16,
            borderRadius: 10,
            fontFamily: 'monospace',
            maxWidth: 400,
            margin: '0 auto',
            whiteSpace: 'pre-wrap'
          }}
        >
          {thermalText || 'Generating thermal preview...'}
        </pre>
      ) : (
        <div
          style={{
            border: '1px solid var(--ax-border)',
            borderRadius: 10,
            background: '#fff',
            color: '#111',
            overflow: 'hidden'
          }}
          dangerouslySetInnerHTML={{ __html: buildPrintableHtml() }}
        />
      )}
    </ModalDialog>
  );
};
