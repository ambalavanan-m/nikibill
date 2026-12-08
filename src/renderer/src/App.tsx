import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Command,
  Copy,
  HelpCircle,
  Home,
  LayoutDashboard,
  Minus,
  Moon,
  Package,
  Plus,
  Receipt,
  ScanText,
  Settings,
  ShoppingCart,
  Square,
  Store,
  Sun,
  UserCheck,
  Users,
  Wallet,
  X
} from 'lucide-react';
import type {
  AstryxThemeName,
  ColorSchemeMode,
  Company,
  StaffUser,
  Voucher
} from '../../shared/types';
import { DashboardPage } from './pages/DashboardPage';
import { BillingPage } from './pages/BillingPage';
import { PartiesPage } from './pages/PartiesPage';
import { ItemsPage } from './pages/ItemsPage';
import { ExpensesCashPage } from './pages/ExpensesCashPage';
import { ReportsPage } from './pages/ReportsPage';
import { OcrScannerPage } from './pages/OcrScannerPage';
import { SettingsPage } from './pages/SettingsPage';
import { CommandPalette, type PaletteAction } from './components/CommandPalette';
import { InvoicePrintPreview } from './components/InvoicePrintPreview';
import { ModalDialog } from './components/ModalDialog';
import { BrandLogo } from './components/BrandLogo';

type PageId =
  | 'DASHBOARD'
  | 'POS'
  | 'SALE'
  | 'PURCHASE'
  | 'PARTIES'
  | 'ITEMS'
  | 'EXPENSES'
  | 'REPORTS'
  | 'OCR'
  | 'SETTINGS';

export function App() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [company, setCompany] = useState<Company | null>(null);
  const [staff, setStaff] = useState<StaffUser | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState<PageId>('DASHBOARD');
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [printVoucher, setPrintVoucher] = useState<Voucher | null>(null);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [isMaximized, setIsMaximized] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [astryxTheme, setAstryxTheme] = useState<AstryxThemeName>(
    () => (localStorage.getItem('nikibill-astryx-theme') as AstryxThemeName) || 'neutral'
  );
  const [colorScheme, setColorScheme] = useState<ColorSchemeMode>(
    () => (localStorage.getItem('nikibill-color-scheme-mode') as ColorSchemeMode) || 'system'
  );

  const loadCompanies = async () => {
    try {
      setLoadError(null);
      if (!window.nikibill) {
        throw new Error('Preload bridge (window.nikibill) is not available.');
      }
      const [list, active] = await Promise.all([
        window.nikibill.company.list(),
        window.nikibill.company.active()
      ]);
      setCompanies(list);
      setCompany(active);
      const staffList = await window.nikibill.staff.list(active.id);
      if (staffList.length > 0 && !staff) {
        setStaff(staffList[0]);
      } else if (!staff) {
        const fallback = await window.nikibill.staff.upsert({
          companyId: active.id,
          name: 'Owner Admin',
          username: 'admin',
          role: 'ADMIN',
          pin: '1234'
        });
        setStaff(fallback);
      }
    } catch (err) {
      console.error('Failed to load workspace:', err);
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    loadCompanies();
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-astryx-theme', astryxTheme);
    localStorage.setItem('nikibill-astryx-theme', astryxTheme);
  }, [astryxTheme]);

  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (colorScheme === 'system') {
      localStorage.removeItem('nikibill-color-scheme');
      if (meta) meta.setAttribute('content', 'light dark');
    } else {
      localStorage.setItem('nikibill-color-scheme', colorScheme);
      if (meta) meta.setAttribute('content', colorScheme);
    }
    localStorage.setItem('nikibill-color-scheme-mode', colorScheme);
  }, [colorScheme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === 'F2') {
        e.preventDefault();
        setPage('POS');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loadError) {
    return (
      <div style={{ padding: 40, maxWidth: 640, margin: '40px auto' }} className="card">
        <h2 style={{ marginTop: 0, color: 'var(--ax-danger)' }}>Workspace Initialization Error</h2>
        <pre style={{ whiteSpace: 'pre-wrap', background: 'var(--ax-surface-2)', padding: 12, borderRadius: 8 }}>
          {loadError}
        </pre>
        <button type="button" className="btn btn-primary" onClick={loadCompanies}>
          Retry
        </button>
      </div>
    );
  }

  if (!company || !staff) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        Loading NikiBill Workspace...
      </div>
    );
  }

  const navItems: Array<{ id: PageId; label: string; icon: React.ReactNode }> = [
    { id: 'DASHBOARD', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { id: 'POS', label: 'Counter POS (F2)', icon: <Store size={18} /> },
    { id: 'SALE', label: 'Sales & Estimates', icon: <Receipt size={18} /> },
    { id: 'PURCHASE', label: 'Purchases & Returns', icon: <ShoppingCart size={18} /> },
    { id: 'PARTIES', label: 'Parties & Aging', icon: <Users size={18} /> },
    { id: 'ITEMS', label: 'Items & Stock', icon: <Package size={18} /> },
    { id: 'EXPENSES', label: 'Expenses & Cash', icon: <Wallet size={18} /> },
    { id: 'REPORTS', label: 'GST & Reports', icon: <BarChart3 size={18} /> },
    { id: 'OCR', label: 'OCR Bill Scanner', icon: <ScanText size={18} /> },
    { id: 'SETTINGS', label: 'Settings & Firms', icon: <Settings size={18} /> }
  ];

  const paletteActions: PaletteAction[] = navItems.map((n) => ({
    id: n.id,
    label: `Go to ${n.label}`,
    hint: n.id === 'POS' ? 'F2' : undefined,
    run: () => setPage(n.id)
  }));

  const handleSwitchStaffPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const matched = await window.nikibill.staff.verifyPin(company.id, pinInput);
    if (!matched) {
      alert('Invalid PIN');
      return;
    }
    setStaff(matched);
    setPinInput('');
    setPinModalOpen(false);
  };

  return (
    <div className="app-root">
      <header className="titlebar" aria-label="Window Title Bar">
        <div className="titlebar-group">
          <button
            type="button"
            className={`titlebar-home-btn ${page === 'DASHBOARD' ? 'active' : ''}`}
            onClick={() => setPage('DASHBOARD')}
            title="Home / Dashboard"
            aria-label="Home / Dashboard"
          >
            <Home size={16} />
          </button>
          <button
            type="button"
            className="titlebar-action-btn"
            onClick={() => setPage('SALE')}
          >
            <Plus size={15} /> New Sale
          </button>
          <button
            type="button"
            className="titlebar-action-btn"
            onClick={() => setPage('POS')}
          >
            <Store size={15} /> POS (F2)
          </button>
          <button
            type="button"
            className="titlebar-action-btn"
            onClick={() => setPage('PURCHASE')}
          >
            <ShoppingCart size={15} /> Purchase
          </button>
          <button
            type="button"
            className="titlebar-action-btn"
            onClick={() => setPaletteOpen(true)}
            title="Command Palette (Ctrl+K)"
          >
            <Command size={14} /> Quick Jump
          </button>
        </div>

        <div className="titlebar-group">
          <span className="badge badge-info" style={{ marginInlineEnd: 4 }}>
            {company.name} • FY {company.financialYearStart.slice(2, 4)}-
            {company.financialYearEnd.slice(2, 4)}
          </span>
          <button
            type="button"
            className="titlebar-action-btn"
            onClick={() => setPinModalOpen(true)}
            title="Switch Staff User"
          >
            <UserCheck size={14} /> {staff.name}
          </button>
          <button
            type="button"
            className="titlebar-icon-btn"
            onClick={() => setHelpOpen(true)}
            title="Shortcuts & Help"
            aria-label="Shortcuts & Help"
          >
            <HelpCircle size={16} />
          </button>
          <button
            type="button"
            className="titlebar-icon-btn"
            onClick={() => setColorScheme((m) => (m === 'dark' ? 'light' : 'dark'))}
            title="Toggle Light / Dark Mode"
            aria-label="Toggle Light / Dark Mode"
          >
            {colorScheme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <button
            type="button"
            className="titlebar-icon-btn"
            onClick={() => setPage('SETTINGS')}
            title="Settings & Firms"
            aria-label="Settings & Firms"
          >
            <Settings size={16} />
          </button>
          <button
            type="button"
            className="win-ctrl-btn"
            onClick={() => window.nikibill.windowControls?.minimize()}
            aria-label="Minimize"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="win-ctrl-btn"
            onClick={async () => {
              const next = await window.nikibill.windowControls?.maximizeToggle();
              if (typeof next === 'boolean') setIsMaximized(next);
            }}
            aria-label="Maximize or Restore"
          >
            {isMaximized ? <Copy size={12} /> : <Square size={12} />}
          </button>
          <button
            type="button"
            className="win-ctrl-btn close"
            onClick={() => window.nikibill.windowControls?.close()}
            aria-label="Close"
          >
            <X size={15} />
          </button>
        </div>
      </header>

      <div className={`app-shell ${collapsed ? 'collapsed' : ''}`}>
        <aside className="sidebar" aria-label="Primary Navigation">
          <div className="brand-row">
            <div className="brand-logo">
              <BrandLogo size={26} />
              {!collapsed ? <span>NikiBill</span> : null}
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            </button>
          </div>

          {!collapsed ? (
            <div className="nav-section-label">
              {company.name}
            </div>
          ) : null}

          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${page === item.id ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
              title={item.label}
            >
              {item.icon}
              {!collapsed ? <span>{item.label}</span> : null}
            </button>
          ))}
        </aside>

        <div className="main-area">
          <main className="content-scroll">
          {page === 'DASHBOARD' ? (
            <DashboardPage
              company={company}
              onQuickAction={(a) => setPage(a)}
              onPrintVoucher={setPrintVoucher}
            />
          ) : null}
          {page === 'POS' || page === 'SALE' || page === 'PURCHASE' ? (
            <BillingPage
              company={company}
              staff={staff}
              mode={page}
              onPrintVoucher={setPrintVoucher}
            />
          ) : null}
          {page === 'PARTIES' ? <PartiesPage company={company} /> : null}
          {page === 'ITEMS' ? <ItemsPage company={company} /> : null}
          {page === 'EXPENSES' ? <ExpensesCashPage company={company} staff={staff} /> : null}
          {page === 'REPORTS' ? <ReportsPage company={company} /> : null}
          {page === 'OCR' ? (
            <OcrScannerPage company={company} onDraftCreated={() => setPage('PURCHASE')} />
          ) : null}
          {page === 'SETTINGS' ? (
            <SettingsPage
              company={company}
              companies={companies}
              onCompanyUpdated={loadCompanies}
              astryxTheme={astryxTheme}
              onAstryxThemeChange={setAstryxTheme}
              colorScheme={colorScheme}
              onColorSchemeChange={setColorScheme}
            />
          ) : null}
        </main>
        </div>
      </div>

      <ModalDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="NikiBill Shortcuts & Help"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div><strong>F2</strong> — Open Counter POS Billing</div>
          <div><strong>Ctrl + K</strong> — Open Quick Command Palette</div>
          <div><strong>Default Staff PINs</strong> — Admin: <code>1234</code>, Cashier: <code>0000</code>, Accountant: <code>2026</code></div>
        </div>
      </ModalDialog>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        actions={paletteActions}
      />

      <InvoicePrintPreview
        open={Boolean(printVoucher)}
        onClose={() => setPrintVoucher(null)}
        voucher={printVoucher}
        company={company}
      />

      <ModalDialog
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title="Switch Staff User (Enter PIN)"
      >
        <form onSubmit={handleSwitchStaffPin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, color: 'var(--ax-text-muted)' }}>
            Default PINs: Admin <code>1234</code>, Cashier <code>0000</code>, Accountant{' '}
            <code>2026</code>
          </p>
          <input
            type="password"
            className="input"
            autoFocus
            placeholder="Enter Staff PIN"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setPinModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Switch User
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

export default App;
