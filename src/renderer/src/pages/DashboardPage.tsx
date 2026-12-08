import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  IndianRupee,
  Package,
  Printer,
  ShoppingBag,
  Wallet
} from 'lucide-react';
import type { Company, DashboardSummary, Voucher } from '../../../shared/types';
import { formatINR } from '../../../shared/gst';

interface DashboardPageProps {
  company: Company;
  onQuickAction: (action: 'POS' | 'SALE' | 'PURCHASE' | 'ITEMS') => void;
  onPrintVoucher: (v: Voucher) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  company,
  onQuickAction,
  onPrintVoucher
}) => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    window.nikibill.dashboard.summary(company.id).then(setSummary);
  }, [company.id]);

  if (!summary) {
    return <div className="card">Loading business dashboard...</div>;
  }

  return (
    <>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Total Receivable (You&apos;ll Get)</span>
            <ArrowDownLeft size={16} color="var(--ax-success)" />
          </div>
          <div className="kpi-value" style={{ color: 'var(--ax-success)' }}>
            {formatINR(summary.totalReceivable)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Total Payable (You&apos;ll Pay)</span>
            <ArrowUpRight size={16} color="var(--ax-danger)" />
          </div>
          <div className="kpi-value" style={{ color: 'var(--ax-danger)' }}>
            {formatINR(summary.totalPayable)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">
            <span>This Month&apos;s Sales</span>
            <IndianRupee size={16} color="var(--ax-accent)" />
          </div>
          <div className="kpi-value">{formatINR(summary.monthSales)}</div>
          <small style={{ color: 'var(--ax-text-muted)' }}>
            Today: {formatINR(summary.todaySales)}
          </small>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Cash in Hand (Drawer)</span>
            <Wallet size={16} color="var(--ax-accent)" />
          </div>
          <div className="kpi-value">{formatINR(summary.cashInHand)}</div>
          <small style={{ color: 'var(--ax-text-muted)' }}>
            Month Expenses: {formatINR(summary.monthExpenses)}
          </small>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Package size={18} /> Stock &amp; Expiry Alerts
          </h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              onClick={() => onQuickAction('ITEMS')}
            >
              <AlertTriangle size={15} color="var(--ax-warn)" />
              Low Stock Items: <strong>{summary.lowStockCount}</strong>
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onQuickAction('ITEMS')}
            >
              <AlertTriangle size={15} color="var(--ax-danger)" />
              Expiring (&le;45d): <strong>{summary.expiringBatchCount}</strong>
            </button>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShoppingBag size={18} /> Quick Actions
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => onQuickAction('POS')}>
              Counter POS (F2)
            </button>
            <button type="button" className="btn" onClick={() => onQuickAction('SALE')}>
              + Sale Invoice
            </button>
            <button type="button" className="btn" onClick={() => onQuickAction('PURCHASE')}>
              + Purchase Bill
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Recent Transactions</h3>
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Recent Transactions">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Voucher No</th>
                <th>Type</th>
                <th>Party</th>
                <th>Status</th>
                <th className="num">Amount</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {summary.recentVouchers.map((v) => (
                <tr key={v.id}>
                  <td>{v.voucherDate}</td>
                  <td>
                    <strong>{v.voucherNo}</strong>
                  </td>
                  <td>{v.voucherType.replace(/_/g, ' ')}</td>
                  <td>{v.partyName}</td>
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
                  <td className="num">{formatINR(v.grandTotal)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onPrintVoucher(v)}
                    >
                      <Printer size={14} /> Print
                    </button>
                  </td>
                </tr>
              ))}
              {summary.recentVouchers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                    No transactions yet. Create your first Sale Invoice or POS Bill.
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
