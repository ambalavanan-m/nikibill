import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { Company } from '../../../shared/types';
import { formatINR } from '../../../shared/gst';

interface ReportsPageProps {
  company: Company;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ company }) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [tab, setTab] = useState<'PL' | 'BS' | 'TB' | 'GSTR1' | 'GSTR3B' | 'TALLY'>('PL');

  const [financials, setFinancials] = useState<any>(null);
  const [gstr1, setGstr1] = useState<any>(null);
  const [gstr3b, setGstr3b] = useState<any>(null);
  const [tallyXml, setTallyXml] = useState('');

  useEffect(() => {
    window.nikibill.report.financials(company.id).then(setFinancials);
    window.nikibill.report.gstr1(company.id, year, month).then(setGstr1);
    window.nikibill.report.gstr3b(company.id, year, month).then(setGstr3b);
    window.nikibill.report.tallyXml(company.id).then(setTallyXml);
  }, [company.id, year, month]);

  return (
    <>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {[
            { id: 'PL', label: 'Profit & Loss' },
            { id: 'BS', label: 'Balance Sheet' },
            { id: 'TB', label: 'Trial Balance' },
            { id: 'GSTR1', label: 'GSTR-1 JSON' },
            { id: 'GSTR3B', label: 'GSTR-3B Summary' },
            { id: 'TALLY', label: 'Tally XML' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id as typeof tab)}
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

      {tab === 'PL' && financials ? (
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
      ) : null}

      {tab === 'BS' && financials ? (
        <div className="card" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <h3>Assets</h3>
            <div>Closing Stock: {formatINR(financials.balanceSheet.assets.closingStock)}</div>
            <div>Sundry Debtors: {formatINR(financials.balanceSheet.assets.sundryDebtors)}</div>
            <hr />
            <strong>Total Assets: {formatINR(financials.balanceSheet.assets.totalAssets)}</strong>
          </div>
          <div>
            <h3>Liabilities &amp; Equity</h3>
            <div>Sundry Creditors: {formatINR(financials.balanceSheet.liabilities.sundryCreditors)}</div>
            <div>Retained Earnings: {formatINR(financials.balanceSheet.liabilities.retainedEarnings)}</div>
            <hr />
            <strong>
              Total Liabilities: {formatINR(financials.balanceSheet.liabilities.totalLiabilities)}
            </strong>
          </div>
        </div>
      ) : null}

      {tab === 'TB' && financials ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Trial Balance</h3>
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Trial balance">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ledger Account</th>
                  <th className="num">Debit</th>
                  <th className="num">Credit</th>
                </tr>
              </thead>
              <tbody>
                {financials.trialBalance.map((r: any) => (
                  <tr key={r.account}>
                    <td>{r.account}</td>
                    <td className="num">{formatINR(r.debit)}</td>
                    <td className="num">{formatINR(r.credit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'GSTR1' && gstr1 ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>GSTR-1 Official JSON Payload</h3>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                window.nikibill.file.saveText(
                  `GSTR1_${company.gstin || 'UNREG'}_${year}_${month}.json`,
                  JSON.stringify(gstr1, null, 2)
                )
              }
            >
              <Download size={16} /> Export GSTR-1 JSON
            </button>
          </div>
          <pre style={{ maxHeight: 400, overflow: 'auto', background: 'var(--ax-surface-2)', padding: 12, borderRadius: 8 }}>
            {JSON.stringify(gstr1, null, 2)}
          </pre>
        </div>
      ) : null}

      {tab === 'GSTR3B' && gstr3b ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>GSTR-3B Monthly Tax &amp; ITC Summary ({gstr3b.period})</h3>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Outward Taxable Value</div>
              <div className="kpi-value">{formatINR(gstr3b.outwardSupplies.taxableValue)}</div>
              <small>
                CGST: {formatINR(gstr3b.outwardSupplies.cgst)} | SGST: {formatINR(gstr3b.outwardSupplies.sgst)} | IGST: {formatINR(gstr3b.outwardSupplies.igst)}
              </small>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Eligible ITC</div>
              <div className="kpi-value">
                {formatINR(gstr3b.itcAvailable.cgst + gstr3b.itcAvailable.sgst + gstr3b.itcAvailable.igst)}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Net Tax Payable</div>
              <div className="kpi-value" style={{ color: 'var(--ax-danger)' }}>
                {formatINR(
                  gstr3b.netTaxPayable.cgst + gstr3b.netTaxPayable.sgst + gstr3b.netTaxPayable.igst
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'TALLY' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Tally ERP 9 / TallyPrime XML Export</h3>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.nikibill.file.saveText('tally_export.xml', tallyXml)}
            >
              <FileSpreadsheet size={16} /> Export Tally XML
            </button>
          </div>
          <pre style={{ maxHeight: 400, overflow: 'auto', background: 'var(--ax-surface-2)', padding: 12, borderRadius: 8 }}>
            {tallyXml}
          </pre>
        </div>
      ) : null}
    </>
  );
};
