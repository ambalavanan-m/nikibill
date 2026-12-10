import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  IndianRupee,
  MessageCircle,
  Package,
  Plus,
  Printer,
  Star,
  Store,
  TrendingDown,
  TrendingUp,
  Wallet
} from 'lucide-react';
import {
  DEFAULT_FIRM_SETTINGS,
  type Company,
  type DashboardPeriod,
  type DashboardSummary,
  type Voucher
} from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';

interface DashboardPageProps {
  company: Company;
  onQuickAction: (action: 'POS' | 'SALE' | 'PURCHASE' | 'ITEMS' | 'REPORTS' | 'PARTIES') => void;
  onOpenReportTab: (tab: string) => void;
  onPrintVoucher: (v: Voucher) => void;
  onCompanyUpdated: () => Promise<void>;
}

const ALL_OPTIONAL_WIDGETS = [
  { id: 'WHATSAPP_CONNECT', label: 'WhatsApp Connect' },
  { id: 'GOOGLE_PROFILE', label: 'Google Profile Manager' },
  { id: 'LOW_STOCK', label: 'Stock & Expiry Alerts' },
  { id: 'CASH_DRAWER', label: 'Cash-in-Hand Drawer' }
];

export const DashboardPage: React.FC<DashboardPageProps> = ({
  company,
  onQuickAction,
  onOpenReportTab,
  onPrintVoucher,
  onCompanyUpdated
}) => {
  const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;
  const [period, setPeriod] = useState<DashboardPeriod>('THIS_MONTH');
  const [customStart, setCustomStart] = useState(() =>
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [widgetModalOpen, setWidgetModalOpen] = useState(false);

  const load = async () => {
    const data = await window.nikibill.dashboard.summary(
      company.id,
      period,
      period === 'CUSTOM' ? customStart : undefined,
      period === 'CUSTOM' ? customEnd : undefined
    );
    setSummary(data);
  };

  useEffect(() => {
    load();
  }, [company.id, period, customStart, customEnd]);

  const toggleSettingFlag = async (key: 'whatsappConnected' | 'googleProfileConnected') => {
    const next = { ...settings, [key]: !settings[key] };
    await window.nikibill.company.saveSettings(company.id, next);
    await onCompanyUpdated();
  };

  const toggleWidget = async (widgetId: string) => {
    const cur = settings.dashboardWidgets ?? ['WHATSAPP_CONNECT', 'GOOGLE_PROFILE', 'LOW_STOCK'];
    const nextWidgets = cur.includes(widgetId)
      ? cur.filter((w) => w !== widgetId)
      : [...cur, widgetId];
    await window.nikibill.company.saveSettings(company.id, {
      ...settings,
      dashboardWidgets: nextWidgets
    });
    await onCompanyUpdated();
  };

  if (!summary) {
    return <div className="card">Loading business dashboard...</div>;
  }

  const activeWidgets = settings.dashboardWidgets ?? ['WHATSAPP_CONNECT', 'GOOGLE_PROFILE', 'LOW_STOCK'];
  const series = summary.dailySeries.length > 0 ? summary.dailySeries : [{ label: 'Today', date: '', sales: 0, purchases: 0 }];
  const maxVal = Math.max(40000, ...series.map((d) => d.sales));
  const yStep = Math.ceil(maxVal / 4 / 1000) * 1000 || 10000;
  const chartMax = yStep * 4;

  // SVG dimensions
  const svgW = 680;
  const svgH = 210;
  const padL = 46;
  const padR = 16;
  const padT = 14;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const points = series.map((d, idx) => {
    const x =
      series.length === 1
        ? padL + plotW / 2
        : padL + (idx / (series.length - 1)) * plotW;
    const y = padT + plotH - (Math.min(chartMax, d.sales) / chartMax) * plotH;
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const periodLabel =
    period === 'THIS_MONTH'
      ? 'last month'
      : period === 'TODAY'
        ? 'yesterday'
        : period === 'THIS_WEEK'
          ? 'last week'
          : period === 'THIS_YEAR'
            ? 'last year'
            : 'previous cycle';

  return (
    <>
      {/* 2.1 Financial KPI Cards */}
      <div className="kpi-grid">
        <div
          className="kpi-card"
          style={{ cursor: 'pointer' }}
          onClick={() => onQuickAction('PARTIES')}
        >
          <div className="kpi-label">
            <span>Total Receivable</span>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: 'var(--ax-success-soft)',
                color: 'var(--ax-success)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <ArrowDownLeft size={16} />
            </span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--ax-success)' }}>
            {formatINR(summary.totalReceivable, settings.decimalPlaces)}
          </div>
          <small style={{ color: 'var(--ax-text-muted)' }}>
            From {summary.receivablePartyCount} {summary.receivablePartyCount === 1 ? 'Party' : 'Parties'}
          </small>
        </div>

        <div
          className="kpi-card"
          style={{ cursor: 'pointer' }}
          onClick={() => onQuickAction('PARTIES')}
        >
          <div className="kpi-label">
            <span>Total Payable</span>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: 'var(--ax-danger-soft)',
                color: 'var(--ax-danger)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <ArrowUpRight size={16} />
            </span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--ax-danger)' }}>
            {formatINR(summary.totalPayable, settings.decimalPlaces)}
          </div>
          <small style={{ color: 'var(--ax-text-muted)' }}>
            From {summary.payablePartyCount} {summary.payablePartyCount === 1 ? 'Party' : 'Parties'}
          </small>
        </div>

        <div
          className="kpi-card"
          style={{ cursor: 'pointer' }}
          onClick={() => onQuickAction('ITEMS')}
        >
          <div className="kpi-label">
            <span>Stock Value</span>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: 'var(--ax-accent-soft)',
                color: 'var(--ax-accent)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Package size={16} />
            </span>
          </div>
          <div className="kpi-value">
            {formatINR(summary.stockValue, settings.decimalPlaces)}
          </div>
          <small style={{ color: 'var(--ax-text-muted)' }}>As of Now</small>
        </div>
      </div>

      {/* 2.2 Sales Analytics & Trend Graph + 2.3 Side Widget Dock */}
      <div className="dashboard-main-grid">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ax-text-muted)' }}>
                Total Sale
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {formatINR(summary.periodSales, settings.decimalPlaces)}
                </span>
                {period !== 'CUSTOM' ? (
                  <span
                    className={`badge ${
                      summary.salesChangePct >= 0 ? 'badge-success' : 'badge-danger'
                    }`}
                  >
                    {summary.salesChangePct >= 0 ? (
                      <TrendingUp size={12} />
                    ) : (
                      <TrendingDown size={12} />
                    )}
                    {Math.abs(summary.salesChangePct)}%{' '}
                    {summary.salesChangePct >= 0 ? 'more' : 'less'} than {periodLabel}
                  </span>
                ) : null}
              </div>
              <small style={{ color: 'var(--ax-text-muted)' }}>
                Today: {formatINR(summary.todaySales, settings.decimalPlaces)} • Month Purchases:{' '}
                {formatINR(summary.monthPurchases, settings.decimalPlaces)}
              </small>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="select"
                style={{ width: 150 }}
                value={period}
                onChange={(e) => setPeriod(e.target.value as DashboardPeriod)}
              >
                <option value="THIS_MONTH">This Month</option>
                <option value="TODAY">Today</option>
                <option value="THIS_WEEK">This Week</option>
                <option value="THIS_YEAR">This Year</option>
                <option value="CUSTOM">Custom</option>
              </select>
              {period === 'CUSTOM' ? (
                <>
                  <input
                    type="date"
                    className="input"
                    style={{ width: 138 }}
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                  />
                  <input
                    type="date"
                    className="input"
                    style={{ width: 138 }}
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                  />
                </>
              ) : null}
            </div>
          </div>

          {/* Daily Sales Area Chart */}
          <div style={{ position: 'relative', width: '100%' }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
              <defs>
                <linearGradient id="nikibillSalesArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--ax-accent)" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="var(--ax-accent)" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 1, 2, 3, 4].map((stepIdx) => {
                const val = stepIdx * yStep;
                const y = padT + plotH - (val / chartMax) * plotH;
                const label = val === 0 ? '0' : `${Math.round(val / 1000)}k`;
                return (
                  <g key={stepIdx}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="var(--ax-border)"
                      strokeDasharray={stepIdx === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--ax-text-muted)"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {areaPath ? <path d={areaPath} fill="url(#nikibillSalesArea)" /> : null}
              {linePath ? (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--ax-accent)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {points.map((pt, idx) => {
                const showTick =
                  points.length <= 12 || idx % Math.max(1, Math.floor(points.length / 9)) === 0;
                return (
                  <g key={pt.label + idx}>
                    {showTick ? (
                      <text
                        x={pt.x}
                        y={svgH - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--ax-text-muted)"
                      >
                        {pt.label}
                      </text>
                    ) : null}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoverIdx === idx ? 5 : 2.5}
                      fill="var(--ax-accent)"
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoverIdx(idx)}
                      onMouseLeave={() => setHoverIdx(null)}
                    />
                  </g>
                );
              })}
            </svg>
            {hoverIdx !== null && points[hoverIdx] ? (
              <div
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 12,
                  background: 'var(--ax-surface-2)',
                  border: '1px solid var(--ax-border)',
                  borderRadius: 8,
                  padding: '4px 10px',
                  fontSize: 12
                }}
              >
                <strong>{points[hoverIdx].label}:</strong>{' '}
                {formatINR(points[hoverIdx].sales, settings.decimalPlaces)}
              </div>
            ) : null}
          </div>
        </div>

        {/* 2.3 Side Widget Dock */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {activeWidgets.includes('WHATSAPP_CONNECT') ? (
            <div className="card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <MessageCircle size={16} color="#16a34a" /> WhatsApp Connect
                </strong>
                <span
                  className={`badge ${
                    settings.whatsappConnected ? 'badge-success' : 'badge-danger'
                  }`}
                >
                  {settings.whatsappConnected ? 'CONNECTED' : 'LOGGED OUT'}
                </span>
              </div>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--ax-text-muted)' }}>
                65% of Indian businesses use WhatsApp daily for invoices &amp; payment reminders.
              </p>
              <button
                type="button"
                className="btn btn-sm"
                style={{ width: '100%' }}
                onClick={() => toggleSettingFlag('whatsappConnected')}
              >
                {settings.whatsappConnected ? 'Disconnect WhatsApp' : 'Connect WhatsApp'}
              </button>
            </div>
          ) : null}

          {activeWidgets.includes('GOOGLE_PROFILE') ? (
            <div className="card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <Store size={16} color="var(--ax-accent)" /> Google Profile Manager
                </strong>
                <span
                  className={`badge ${
                    settings.googleProfileConnected ? 'badge-success' : 'badge-info'
                  }`}
                >
                  {settings.googleProfileConnected ? 'LINKED' : 'LOCAL'}
                </span>
              </div>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--ax-text-muted)' }}>
                Collect customer reviews &amp; showcase your store hours and catalog.
              </p>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                style={{ width: '100%' }}
                onClick={() => toggleSettingFlag('googleProfileConnected')}
              >
                <Star size={14} />{' '}
                {settings.googleProfileConnected ? 'Manage Profile' : 'Connect Now'}
              </button>
            </div>
          ) : null}

          {activeWidgets.includes('LOW_STOCK') ? (
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
                Stock &amp; Expiry Alerts
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => onQuickAction('ITEMS')}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={14} color="var(--ax-warn)" /> Low Stock Items
                  </span>
                  <strong>{summary.lowStockCount}</strong>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => onQuickAction('ITEMS')}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={14} color="var(--ax-danger)" /> Expiring (&le;45d)
                  </span>
                  <strong>{summary.expiringBatchCount}</strong>
                </button>
              </div>
            </div>
          ) : null}

          {activeWidgets.includes('CASH_DRAWER') ? (
            <div className="card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ax-text-muted)' }}>
                  Cash in Hand
                </span>
                <Wallet size={15} color="var(--ax-accent)" />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
                {formatINR(summary.cashInHand, settings.decimalPlaces)}
              </div>
            </div>
          ) : null}

          <button
            type="button"
            className="btn"
            style={{ borderStyle: 'dashed' }}
            onClick={() => setWidgetModalOpen(true)}
          >
            <Plus size={15} /> Add Widget of Your Choice
          </button>
        </div>
      </div>

      {/* 2.4 Quick Report Launcher Pills */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <IndianRupee size={17} /> Quick Reports
          </h3>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onQuickAction('REPORTS')}
          >
            View All
          </button>
        </div>
        <div className="quick-report-pills">
          <button
            type="button"
            className="report-pill-btn"
            onClick={() => onOpenReportTab('SALE_REPORT')}
          >
            <span>Sale Report</span>
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className="report-pill-btn"
            onClick={() => onOpenReportTab('ALL_TXN')}
          >
            <span>All Transactions</span>
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className="report-pill-btn"
            onClick={() => onOpenReportTab('DAYBOOK')}
          >
            <span>Daybook Report</span>
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className="report-pill-btn"
            onClick={() => onOpenReportTab('PARTY_STATEMENT')}
          >
            <span>Party Statement</span>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Recent Transactions */}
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
                  <td className="num">{formatINR(v.grandTotal, settings.decimalPlaces)}</td>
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
                    No transactions yet. Click + Add Sale or Counter POS to create your first bill.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <ModalDialog
        open={widgetModalOpen}
        onClose={() => setWidgetModalOpen(false)}
        title="Customize Dashboard Widgets"
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setWidgetModalOpen(false)}>
            Done
          </button>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {ALL_OPTIONAL_WIDGETS.map((w) => (
            <label key={w.id} className="toggle-row" style={{ cursor: 'pointer' }}>
              <span>{w.label}</span>
              <input
                type="checkbox"
                checked={activeWidgets.includes(w.id)}
                onChange={() => toggleWidget(w.id)}
              />
            </label>
          ))}
        </div>
      </ModalDialog>
    </>
  );
};
