import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { Company, Item, Party, Voucher } from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { appAlert } from '../components/DialogProvider';

export type ReportTabId =
  | 'SALE_REPORT'
  | 'ALL_TXN'
  | 'DAYBOOK'
  | 'PARTY_STATEMENT'
  | 'STOCK_REPORT'
  | 'PL'
  | 'BS'
  | 'TB'
  | 'GSTR1'
  | 'GSTR3B'
  | 'TALLY';

interface ReportsPageProps {
  company: Company;
  initialTab?: ReportTabId;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ company, initialTab = 'SALE_REPORT' }) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [tab, setTab] = useState<ReportTabId>(initialTab);
  const [daybookDate, setDaybookDate] = useState(now.toISOString().slice(0, 10));
  const [partyFilterId, setPartyFilterId] = useState<string>('ALL');

  const [financials, setFinancials] = useState<any>(null);
  const [gstr1, setGstr1] = useState<any>(null);
  const [gstr3b, setGstr3b] = useState<any>(null);
  const [tallyXml, setTallyXml] = useState('');
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [parties, setParties] = useState<Party[]>([]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    window.nikibill.report.financials(company.id).then(setFinancials);
    window.nikibill.report.gstr1(company.id, year, month).then(setGstr1);
    window.nikibill.report.gstr3b(company.id, year, month).then(setGstr3b);
    window.nikibill.report.tallyXml(company.id).then(setTallyXml);
    window.nikibill.voucher.list(company.id, undefined, false).then(setVouchers);
    window.nikibill.item.list(company.id).then(setItems);
    window.nikibill.party.list(company.id).then(setParties);
  }, [company.id, year, month]);

  const saleVouchers = vouchers.filter((v) =>
    ['SALE_INVOICE', 'POS_BILL', 'BILL_OF_SUPPLY'].includes(v.voucherType)
  );
  const daybookVouchers = vouchers.filter((v) => v.voucherDate === daybookDate);
  const partyVouchers =
    partyFilterId === 'ALL'
      ? vouchers
      : vouchers.filter((v) => String(v.partyId ?? '') === partyFilterId);

  return (
    <>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {[
            { id: 'SALE_REPORT', label: 'Sale Report' },
            { id: 'ALL_TXN', label: 'All Transactions' },
            { id: 'DAYBOOK', label: 'Daybook' },
            { id: 'PARTY_STATEMENT', label: 'Party Statement' },
            { id: 'STOCK_REPORT', label: 'Stock Summary' },
            { id: 'PL', label: 'Profit & Loss' },
            { id: 'BS', label: 'Balance Sheet' },
            { id: 'TB', label: 'Trial Balance' },
            { id: 'GSTR1', label: 'GSTR-1 JSON' },
            { id: 'GSTR3B', label: 'GSTR-3B' },
            { id: 'TALLY', label: 'Tally XML' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id as ReportTabId)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="number"
            className="input"
            style={{ width: 90 }}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
          <select
            className="select"
            style={{ width: 90 }}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                M{String(m).padStart(2, '0')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tab === 'SALE_REPORT' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Sale Report ({saleVouchers.length} Invoices)</h3>
            <strong>Total: {formatINR(saleVouchers.reduce((s, v) => s + v.grandTotal, 0))}</strong>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Invoice #</th>
                  <th>Party</th>
                  <th>Mode</th>
                  <th className="num">Taxable</th>
                  <th className="num">Tax</th>
                  <th className="num">Total</th>
                  <th className="num">Balance</th>
                </tr>
              </thead>
              <tbody>
                {saleVouchers.map((v) => (
                  <tr key={v.id}>
                    <td>{v.voucherDate}</td>
                    <td><strong>{v.voucherNo}</strong></td>
                    <td>{v.partyName}</td>
                    <td>{v.paymentMode}</td>
                    <td className="num">{formatINR(v.subtotal)}</td>
                    <td className="num">{formatINR(v.totalCgst + v.totalSgst + v.totalIgst)}</td>
                    <td className="num"><strong>{formatINR(v.grandTotal)}</strong></td>
                    <td className="num">{formatINR(v.balanceDue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'ALL_TXN' ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>All Transactions ({vouchers.length})</h3>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Number</th>
                  <th>Party</th>
                  <th>Status</th>
                  <th className="num">Amount</th>
                  <th className="num">Balance</th>
                </tr>
              </thead>
              <tbody>
                {vouchers.map((v) => (
                  <tr key={v.id}>
                    <td>{v.voucherDate}</td>
                    <td>{v.voucherType.replace(/_/g, ' ')}</td>
                    <td><strong>{v.voucherNo}</strong></td>
                    <td>{v.partyName}</td>
                    <td><span className="badge badge-info">{v.status}</span></td>
                    <td className="num">{formatINR(v.grandTotal)}</td>
                    <td className="num">{formatINR(v.balanceDue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'DAYBOOK' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Daybook Report</h3>
            <input
              type="date"
              className="input"
              style={{ width: 160 }}
              value={daybookDate}
              onChange={(e) => setDaybookDate(e.target.value)}
            />
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Voucher #</th>
                  <th>Type</th>
                  <th>Party</th>
                  <th>Payment</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {daybookVouchers.map((v) => (
                  <tr key={v.id}>
                    <td>{v.invoiceTime || '—'}</td>
                    <td><strong>{v.voucherNo}</strong></td>
                    <td>{v.voucherType.replace(/_/g, ' ')}</td>
                    <td>{v.partyName}</td>
                    <td>{v.paymentMode}</td>
                    <td className="num">{formatINR(v.grandTotal)}</td>
                  </tr>
                ))}
                {daybookVouchers.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                      No transactions on {daybookDate}.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'PARTY_STATEMENT' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
            <h3 style={{ margin: 0 }}>Party Statement</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <select
                className="select"
                style={{ width: 240 }}
                value={partyFilterId}
                onChange={(e) => setPartyFilterId(e.target.value)}
              >
                <option value="ALL">All Parties</option>
                {parties.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name} ({formatINR(p.currentBalance)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-sm"
                onClick={async () => {
                  const pName =
                    parties.find((p) => String(p.id) === partyFilterId)?.name || 'All-Parties';
                  const res = await window.nikibill.excel.exportPartyLedger(pName, partyVouchers);
                  if (res) void appAlert(`Exported ${res.count} rows to ${res.filePath}`, { variant: 'success' });
                }}
              >
                <FileSpreadsheet size={14} /> Export Excel
              </button>
            </div>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Number</th>
                  <th>Party</th>
                  <th className="num">Amount</th>
                  <th className="num">Paid</th>
                  <th className="num">Balance</th>
                </tr>
              </thead>
              <tbody>
                {partyVouchers.map((v) => (
                  <tr key={v.id}>
                    <td>{v.voucherDate}</td>
                    <td>{v.voucherType.replace(/_/g, ' ')}</td>
                    <td><strong>{v.voucherNo}</strong></td>
                    <td>{v.partyName}</td>
                    <td className="num">{formatINR(v.grandTotal)}</td>
                    <td className="num">{formatINR(v.paidAmount)}</td>
                    <td className="num">{formatINR(v.balanceDue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'STOCK_REPORT' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Stock Summary ({items.length} Items)</h3>
            <strong>
              Total Stock Value:{' '}
              {formatINR(
                items.reduce(
                  (s, i) => s + (i.stockQty > 0 ? i.stockQty * i.purchasePrice : 0),
                  0
                )
              )}
            </strong>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item Name</th>
                  <th>Category</th>
                  <th className="num">Stock Qty</th>
                  <th className="num">Purchase Price</th>
                  <th className="num">Sale Price</th>
                  <th className="num">Stock Value</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td><strong>{it.name}</strong></td>
                    <td>{it.category}</td>
                    <td className="num">{it.stockQty} {it.baseUnit}</td>
                    <td className="num">{formatINR(it.purchasePrice)}</td>
                    <td className="num">{formatINR(it.salePrice)}</td>
                    <td className="num">
                      {formatINR(Math.max(0, it.stockQty) * it.purchasePrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'PL' && financials ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Profit &amp; Loss Statement</h3>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Net Sales</div>
              <div className="kpi-value">{formatINR(financials.profitAndLoss.netSales)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Net Purchases</div>
              <div className="kpi-value">{formatINR(financials.profitAndLoss.netPurchases)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Closing Stock Value</div>
              <div className="kpi-value">{formatINR(financials.profitAndLoss.closingStockValue)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Net Profit</div>
              <div
                className="kpi-value"
                style={{
                  color:
                    financials.profitAndLoss.netProfit >= 0
                      ? 'var(--ax-success)'
                      : 'var(--ax-danger)'
                }}
              >
                {formatINR(financials.profitAndLoss.netProfit)}
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'BS' && financials ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Balance Sheet Summary</h3>
          <div className="form-grid">
            <div className="card">
              <h4>Assets</h4>
              <div>Closing Stock: <strong>{formatINR(financials.balanceSheet.assets.closingStock)}</strong></div>
              <div>Sundry Debtors: <strong>{formatINR(financials.balanceSheet.assets.sundryDebtors)}</strong></div>
              <div>Cash &amp; Bank: <strong>{formatINR(financials.balanceSheet.assets.cashAndBank)}</strong></div>
              <hr />
              <div>Total Assets: <strong>{formatINR(financials.balanceSheet.assets.total)}</strong></div>
            </div>
            <div className="card">
              <h4>Liabilities &amp; Equity</h4>
              <div>Sundry Creditors: <strong>{formatINR(financials.balanceSheet.liabilities.sundryCreditors)}</strong></div>
              <div>Net Profit: <strong>{formatINR(financials.balanceSheet.liabilities.netProfit)}</strong></div>
              <hr />
              <div>Total Liabilities: <strong>{formatINR(financials.balanceSheet.liabilities.total)}</strong></div>
            </div>
          </div>
        </div>
      ) : tab === 'TB' && financials ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Trial Balance</h3>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Account Head</th>
                  <th className="num">Debit (₹)</th>
                  <th className="num">Credit (₹)</th>
                </tr>
              </thead>
              <tbody>
                {financials.trialBalance.map((row: any) => (
                  <tr key={row.accountName}>
                    <td><strong>{row.accountName}</strong></td>
                    <td className="num">{formatINR(row.debit)}</td>
                    <td className="num">{formatINR(row.credit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'GSTR1' && gstr1 ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>GSTR-1 Return JSON (B2B, B2CL, B2CS, HSN)</h3>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const path = await window.nikibill.file.saveText(
                  `GSTR1-${gstr1.fp}.json`,
                  JSON.stringify(gstr1, null, 2)
                );
                if (path) void appAlert(`Saved GSTR-1 JSON to ${path}`, { variant: 'success' });
              }}
            >
              <Download size={15} /> Export GSTR-1 JSON
            </button>
          </div>
          <pre style={{ background: 'var(--ax-surface-2)', padding: 14, borderRadius: 10, maxHeight: 420, overflow: 'auto', fontSize: 12 }}>
            {JSON.stringify(gstr1, null, 2)}
          </pre>
        </div>
      ) : tab === 'GSTR3B' && gstr3b ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>GSTR-3B Monthly Tax Summary</h3>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Outward Taxable Value</div>
              <div className="kpi-value">{formatINR(gstr3b.outwardSupplies.taxableValue)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Output Tax (CGST+SGST+IGST)</div>
              <div className="kpi-value">
                {formatINR(gstr3b.outwardSupplies.cgst + gstr3b.outwardSupplies.sgst + gstr3b.outwardSupplies.igst)}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Eligible Input Tax Credit</div>
              <div className="kpi-value" style={{ color: 'var(--ax-success)' }}>
                {formatINR(gstr3b.eligibleItc.cgst + gstr3b.eligibleItc.sgst + gstr3b.eligibleItc.igst)}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Net GST Payable</div>
              <div className="kpi-value" style={{ color: 'var(--ax-accent)' }}>
                {formatINR(gstr3b.netTaxPayable.cgst + gstr3b.netTaxPayable.sgst + gstr3b.netTaxPayable.igst)}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Tally Prime / ERP9 XML Export</h3>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const path = await window.nikibill.file.saveText(
                  `nikibill-tally-${company.id}.xml`,
                  tallyXml
                );
                if (path) void appAlert(`Exported Tally XML to ${path}`, { variant: 'success' });
              }}
            >
              <FileSpreadsheet size={15} /> Export Tally XML
            </button>
          </div>
          <pre style={{ background: 'var(--ax-surface-2)', padding: 14, borderRadius: 10, maxHeight: 420, overflow: 'auto', fontSize: 12 }}>
            {tallyXml}
          </pre>
        </div>
      )}
    </>
  );
};
