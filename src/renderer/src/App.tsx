import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  Copy,
  FolderSync,
  Gift,
  HelpCircle,
  Home,
  Landmark,
  Lock,
  Minus,
  Moon,
  MoreVertical,
  Package,
  Phone,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  ScanText,
  Search,
  Settings,
  ShoppingCart,
  Square,
  Store,
  Sun,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
  X
} from 'lucide-react';
import {
  DEFAULT_FIRM_SETTINGS,
  DEFAULT_KEYBOARD_SHORTCUTS,
  type AstryxThemeName,
  type ColorSchemeMode,
  type Company,
  type Item,
  type Party,
  type StaffUser,
  type Voucher,
  type VoucherType
} from '../../shared/types';
import { DashboardPage } from './pages/DashboardPage';
import { BillingPage } from './pages/BillingPage';
import { PartiesPage } from './pages/PartiesPage';
import { ItemsPage } from './pages/ItemsPage';
import { ExpensesCashPage } from './pages/ExpensesCashPage';
import { ReportsPage, type ReportTabId } from './pages/ReportsPage';
import { OcrScannerPage } from './pages/OcrScannerPage';
import { SettingsPage } from './pages/SettingsPage';
import { UtilitiesPage, type UtilityTabId } from './pages/UtilitiesPage';
import { GrowBusinessPage } from './pages/GrowBusinessPage';
import { CommandPalette, type PaletteAction } from './components/CommandPalette';
import { InvoicePrintPreview } from './components/InvoicePrintPreview';
import { ModalDialog } from './components/ModalDialog';
import { appAlert } from './components/DialogProvider';
import { BrandLogo } from './components/BrandLogo';
import { ErrorBoundary } from './components/ErrorBoundary';

type PageId =
  | 'DASHBOARD'
  | 'POS'
  | 'SALE'
  | 'PURCHASE'
  | 'PARTIES'
  | 'ITEMS'
  | 'EXPENSES'
  | 'GROW'
  | 'REPORTS'
  | 'UTILITIES'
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
  const [refreshTick, setRefreshTick] = useState(0);

  // Sub-route state
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    PARTIES: false,
    ITEMS: false,
    SALE: false,
    PURCHASE: false,
    GROW: false,
    CASH_BANK: false,
    UTILITIES: false
  });
  const [partiesSubTab, setPartiesSubTab] = useState<'DETAILS' | 'AGING' | 'LOYALTY' | 'WHATSAPP' | 'NETWORK'>('DETAILS');
  const [partiesNewTrigger, setPartiesNewTrigger] = useState(0);
  const [itemsSubTab, setItemsSubTab] = useState<'PRODUCTS' | 'SERVICES' | 'CATEGORY' | 'UNITS' | 'GODOWNS'>('PRODUCTS');
  const [itemsNewTrigger, setItemsNewTrigger] = useState(0);
  const [billingVoucherType, setBillingVoucherType] = useState<VoucherType | undefined>(undefined);
  const [billingCreateTrigger, setBillingCreateTrigger] = useState(0);
  const [cashBankSubTab, setCashBankSubTab] = useState<'CASH' | 'EXPENSES' | 'BANK' | 'CHEQUES' | 'LOANS'>('CASH');
  const [reportTab, setReportTab] = useState<ReportTabId>('SALE_REPORT');
  const [utilityTab, setUtilityTab] = useState<UtilityTabId>('IMPORT_ITEMS');
  const [growTab, setGrowTab] = useState<'STORE' | 'LISTING' | 'MARKETING'>('STORE');

  // Global search data
  const [searchParties, setSearchParties] = useState<Party[]>([]);
  const [searchItems, setSearchItems] = useState<Item[]>([]);
  const [searchVouchers, setSearchVouchers] = useState<Voucher[]>([]);

  // Header menus & modals
  const [fastCreateOpen, setFastCreateOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [referralOpen, setReferralOpen] = useState(false);

  // Passcode Lock
  const [unlocked, setUnlocked] = useState(true);
  const [lockInput, setLockInput] = useState('');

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
      if (active.settings?.enablePasscode && refreshTick === 0 && !company) {
        setUnlocked(false);
      }
      if (active.settings?.screenZoom) {
        window.nikibill.windowControls.setZoomFactor(active.settings.screenZoom / 100);
      }
      const [staffList, p, it, v] = await Promise.all([
        window.nikibill.staff.list(active.id),
        window.nikibill.party.list(active.id),
        window.nikibill.item.list(active.id),
        window.nikibill.voucher.list(active.id, undefined, false)
      ]);
      setSearchParties(p);
      setSearchItems(it);
      setSearchVouchers(v);

      if (staffList.length > 0 && !staff) {
        setStaff({ ...staffList[0], role: 'OWNER' });
      } else if (!staff) {
        const fallback = await window.nikibill.staff.upsert({
          companyId: active.id,
          name: 'Owner',
          username: 'owner',
          role: 'OWNER',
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
  }, [refreshTick]);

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
    const syncMax = async () => {
      try {
        const max = await window.nikibill.windowControls?.isMaximized();
        if (typeof max === 'boolean') setIsMaximized(max);
      } catch {
        // ignore
      }
    };
    syncMax();
    window.addEventListener('resize', syncMax);
    return () => window.removeEventListener('resize', syncMax);
  }, []);

  useEffect(() => {
    const shortcuts = company?.settings?.keyboardShortcuts ?? DEFAULT_KEYBOARD_SHORTCUTS;
    const matches = (e: KeyboardEvent, combo?: string): boolean => {
      if (!combo) return false;
      const parts = combo
        .split('+')
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean);
      if (parts.length === 0) return false;
      const keyPart = parts[parts.length - 1];
      const needCtrl = parts.includes('ctrl') || parts.includes('cmd');
      const needAlt = parts.includes('alt');
      const needShift = parts.includes('shift');
      if ((e.ctrlKey || e.metaKey) !== needCtrl) return false;
      if (e.altKey !== needAlt) return false;
      if (e.shiftKey !== needShift) return false;
      return e.key.toLowerCase() === keyPart;
    };

    const onKey = (e: KeyboardEvent) => {
      if (matches(e, shortcuts.quickSearch) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (matches(e, shortcuts.newSale)) {
        e.preventDefault();
        setPage('SALE');
        setBillingVoucherType('SALE_INVOICE');
        setBillingCreateTrigger((t) => t + 1);
      } else if (matches(e, shortcuts.save)) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('nikibill:shortcut-save'));
      } else if (matches(e, shortcuts.saveAndPrint)) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('nikibill:shortcut-save-print'));
      } else if (matches(e, shortcuts.navDashboard)) {
        e.preventDefault();
        setPage('DASHBOARD');
      } else if (matches(e, shortcuts.navBilling) || e.key === 'F2') {
        e.preventDefault();
        setPage('POS');
      } else if (matches(e, shortcuts.navItems)) {
        e.preventDefault();
        setPage('ITEMS');
      } else if (matches(e, shortcuts.navParties)) {
        e.preventDefault();
        setPage('PARTIES');
      } else if (matches(e, shortcuts.navExpenses)) {
        e.preventDefault();
        setPage('EXPENSES');
      } else if (matches(e, shortcuts.navReports)) {
        e.preventDefault();
        setPage('REPORTS');
      } else if (matches(e, shortcuts.navSettings)) {
        e.preventDefault();
        setPage('SETTINGS');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [company?.settings?.keyboardShortcuts]);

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

  const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;

  if (settings.enablePasscode && !unlocked) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--ax-bg)'
        }}
      >
        <form
          className="card"
          style={{ width: 340, display: 'flex', flexDirection: 'column', gap: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (lockInput === (settings.passcode || '1234')) {
              setUnlocked(true);
              setLockInput('');
            } else {
              void appAlert('Incorrect passcode', { variant: 'danger' });
            }
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={18} color="var(--ax-accent)" />
            <h3 style={{ margin: 0 }}>Enter Passcode — {company.name}</h3>
          </div>
          <input
            type="password"
            autoFocus
            className="input"
            placeholder="Passcode"
            value={lockInput}
            onChange={(e) => setLockInput(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Unlock Workspace
          </button>
        </form>
      </div>
    );
  }

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const triggerNewSale = (vType: VoucherType = 'SALE_INVOICE') => {
    setBillingVoucherType(vType);
    setPage('SALE');
    setBillingCreateTrigger((c) => c + 1);
  };

  const triggerNewPurchase = (vType: VoucherType = 'PURCHASE_BILL') => {
    setBillingVoucherType(vType);
    setPage('PURCHASE');
    setBillingCreateTrigger((c) => c + 1);
  };

  const paletteActions: PaletteAction[] = [
    { id: 'nav-home', label: 'Home Dashboard', category: 'Page', run: () => setPage('DASHBOARD') },
    { id: 'nav-pos', label: 'Vyapar Counter POS', category: 'Page', hint: 'F2', run: () => setPage('POS') },
    { id: 'nav-add-sale', label: '+ Add Sale Invoice', category: 'Action', run: () => triggerNewSale('SALE_INVOICE') },
    { id: 'nav-add-purchase', label: '+ Add Purchase Bill', category: 'Action', run: () => triggerNewPurchase('PURCHASE_BILL') },
    { id: 'nav-parties', label: 'Parties & Ledger', category: 'Page', run: () => setPage('PARTIES') },
    { id: 'nav-items', label: 'Items & Stock Catalog', category: 'Page', run: () => setPage('ITEMS') },
    { id: 'nav-reports', label: 'GST & Financial Reports', category: 'Page', run: () => setPage('REPORTS') },
    { id: 'nav-ocr', label: 'OCR Bill Scanner', category: 'Page', run: () => setPage('OCR') },
    { id: 'nav-utilities', label: 'Utilities & Excel Import/Export', category: 'Page', run: () => setPage('UTILITIES') },
    { id: 'nav-settings', label: 'Settings & Firms', category: 'Page', run: () => setPage('SETTINGS') },
    ...searchParties.slice(0, 30).map((p) => ({
      id: `p-${p.id}`,
      label: `${p.name}${p.phone ? ` (${p.phone})` : ''}`,
      category: 'Party',
      run: () => {
        setPartiesSubTab('DETAILS');
        setPage('PARTIES');
      }
    })),
    ...searchItems.slice(0, 40).map((it) => ({
      id: `i-${it.id}`,
      label: `${it.name} (${it.stockQty} ${it.baseUnit})`,
      category: 'Item',
      hint: `₹${it.salePrice}`,
      run: () => {
        setItemsSubTab(it.type === 'SERVICE' ? 'SERVICES' : 'PRODUCTS');
        setPage('ITEMS');
      }
    })),
    ...searchVouchers.slice(0, 30).map((v) => ({
      id: `v-${v.id}`,
      label: `${v.voucherNo} — ${v.partyName}`,
      category: 'Invoice',
      hint: `₹${v.grandTotal}`,
      run: async () => {
        const full = await window.nikibill.voucher.get(v.id);
        setPrintVoucher(full ?? v);
      }
    }))
  ];

  return (
    <div className="app-root">
      <header className="titlebar" aria-label="Window Title Bar">
        <div className="titlebar-group">
          <div className="titlebar-brand" title="NikiBill ERP">
            <BrandLogo size={22} />
            <span>NikiBill</span>
          </div>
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
          <span className="badge badge-success" title="Active Profile">
            <UserCheck size={13} style={{ marginInlineEnd: 4 }} /> Owner
          </span>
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
        {/* Collapsible Hierarchical Left Sidebar */}
        <aside className="sidebar" aria-label="Primary Navigation">
          <div className="sidebar-nav-scroll">
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'DASHBOARD' ? 'active' : ''}`}
              onClick={() => setPage('DASHBOARD')}
              title="Home"
            >
              <span className="sidebar-group-left">
                <Home size={16} />
                {!collapsed ? <span>Home</span> : null}
              </span>
            </button>

            {/* Parties ▾ */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'PARTIES' ? 'active' : ''}`}
              onClick={() => (collapsed ? setPage('PARTIES') : toggleGroup('PARTIES'))}
              title="Parties"
            >
              <span className="sidebar-group-left">
                <Users size={16} />
                {!collapsed ? <span>Parties</span> : null}
              </span>
              {!collapsed ? (expandedGroups.PARTIES ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}
            </button>
            {!collapsed && expandedGroups.PARTIES ? (
              <div className="sidebar-sublist">
                <button
                  type="button"
                  className={`sidebar-subitem ${page === 'PARTIES' && partiesSubTab === 'DETAILS' ? 'active' : ''}`}
                  onClick={() => {
                    setPartiesSubTab('DETAILS');
                    setPage('PARTIES');
                  }}
                >
                  <span>Party Details</span>
                  <span
                    className="sidebar-sub-plus"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPartiesSubTab('DETAILS');
                      setPage('PARTIES');
                      setPartiesNewTrigger((n) => n + 1);
                    }}
                  >
                    +
                  </span>
                </button>
                <button
                  type="button"
                  className={`sidebar-subitem ${page === 'PARTIES' && partiesSubTab === 'LOYALTY' ? 'active' : ''}`}
                  onClick={() => {
                    setPartiesSubTab('LOYALTY');
                    setPage('PARTIES');
                  }}
                >
                  <span>Loyalty Points</span>
                </button>
                <button
                  type="button"
                  className={`sidebar-subitem ${page === 'PARTIES' && partiesSubTab === 'WHATSAPP' ? 'active' : ''}`}
                  onClick={() => {
                    setPartiesSubTab('WHATSAPP');
                    setPage('PARTIES');
                  }}
                >
                  <span>Whatsapp Connect</span>
                </button>
                <button
                  type="button"
                  className={`sidebar-subitem ${page === 'PARTIES' && partiesSubTab === 'NETWORK' ? 'active' : ''}`}
                  onClick={() => {
                    setPartiesSubTab('NETWORK');
                    setPage('PARTIES');
                  }}
                >
                  <span>Vyapar Network</span>
                </button>
              </div>
            ) : null}

            {/* Items ▾ */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'ITEMS' ? 'active' : ''}`}
              onClick={() => (collapsed ? setPage('ITEMS') : toggleGroup('ITEMS'))}
              title="Items"
            >
              <span className="sidebar-group-left">
                <Package size={16} />
                {!collapsed ? <span>Items</span> : null}
              </span>
              {!collapsed ? (expandedGroups.ITEMS ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}
            </button>
            {!collapsed && expandedGroups.ITEMS ? (
              <div className="sidebar-sublist">
                <button
                  type="button"
                  className={`sidebar-subitem ${page === 'ITEMS' && itemsSubTab === 'PRODUCTS' ? 'active' : ''}`}
                  onClick={() => {
                    setItemsSubTab('PRODUCTS');
                    setPage('ITEMS');
                  }}
                >
                  <span>Item Details</span>
                  <span
                    className="sidebar-sub-plus"
                    onClick={(e) => {
                      e.stopPropagation();
                      setItemsSubTab('PRODUCTS');
                      setPage('ITEMS');
                      setItemsNewTrigger((n) => n + 1);
                    }}
                  >
                    +
                  </span>
                </button>
                <button
                  type="button"
                  className={`sidebar-subitem ${page === 'ITEMS' && itemsSubTab === 'GODOWNS' ? 'active' : ''}`}
                  onClick={() => {
                    setItemsSubTab('GODOWNS');
                    setPage('ITEMS');
                  }}
                >
                  <span>Godown Management</span>
                </button>
              </div>
            ) : null}

            {/* Sale ▾ */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'SALE' || page === 'POS' ? 'active' : ''}`}
              onClick={() => (collapsed ? setPage('SALE') : toggleGroup('SALE'))}
              title="Sale"
            >
              <span className="sidebar-group-left">
                <Receipt size={16} />
                {!collapsed ? <span>Sale</span> : null}
              </span>
              {!collapsed ? (expandedGroups.SALE ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}
            </button>
            {!collapsed && expandedGroups.SALE ? (
              <div className="sidebar-sublist">
                {(
                  [
                    ['SALE_INVOICE', 'Sale Invoices'],
                    ['ESTIMATE', 'Estimate / Quotation'],
                    ['PROFORMA', 'Proforma Invoice'],
                    ['PAYMENT_IN', 'Payment-In'],
                    ['SALE_ORDER', 'Sale Order'],
                    ['DELIVERY_CHALLAN', 'Delivery Challan'],
                    ['SALE_RETURN', 'Sale Return / Credit Note']
                  ] as Array<[VoucherType, string]>
                ).map(([vType, label]) => (
                  <button
                    key={vType}
                    type="button"
                    className="sidebar-subitem"
                    onClick={() => {
                      setBillingVoucherType(vType);
                      setPage('SALE');
                    }}
                  >
                    <span>{label}</span>
                    <span
                      className="sidebar-sub-plus"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerNewSale(vType);
                      }}
                    >
                      +
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`sidebar-subitem ${page === 'POS' ? 'active' : ''}`}
                  onClick={() => setPage('POS')}
                >
                  <span>Vyapar POS (F2)</span>
                </button>
              </div>
            ) : null}

            {/* Purchase & Expense ▾ */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'PURCHASE' ? 'active' : ''}`}
              onClick={() => (collapsed ? setPage('PURCHASE') : toggleGroup('PURCHASE'))}
              title="Purchase & Expense"
            >
              <span className="sidebar-group-left">
                <ShoppingCart size={16} />
                {!collapsed ? <span>Purchase &amp; Expense</span> : null}
              </span>
              {!collapsed ? (expandedGroups.PURCHASE ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}
            </button>
            {!collapsed && expandedGroups.PURCHASE ? (
              <div className="sidebar-sublist">
                {(
                  [
                    ['PURCHASE_BILL', 'Purchase Bills'],
                    ['PAYMENT_OUT', 'Payment-Out'],
                    ['PURCHASE_ORDER', 'Purchase Order'],
                    ['PURCHASE_RETURN', 'Purchase Return / Debit Note']
                  ] as Array<[VoucherType, string]>
                ).map(([vType, label]) => (
                  <button
                    key={vType}
                    type="button"
                    className="sidebar-subitem"
                    onClick={() => {
                      setBillingVoucherType(vType);
                      setPage('PURCHASE');
                    }}
                  >
                    <span>{label}</span>
                    <span
                      className="sidebar-sub-plus"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerNewPurchase(vType);
                      }}
                    >
                      +
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  className="sidebar-subitem"
                  onClick={() => {
                    setCashBankSubTab('EXPENSES');
                    setPage('EXPENSES');
                  }}
                >
                  <span>Expenses</span>
                </button>
                <button
                  type="button"
                  className={`sidebar-subitem ${page === 'OCR' ? 'active' : ''}`}
                  onClick={() => setPage('OCR')}
                >
                  <span>OCR Bill Scanner</span>
                </button>
              </div>
            ) : null}

            {/* Grow Your Business ▾ */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'GROW' ? 'active' : ''}`}
              onClick={() => (collapsed ? setPage('GROW') : toggleGroup('GROW'))}
              title="Grow Your Business"
            >
              <span className="sidebar-group-left">
                <TrendingUp size={16} />
                {!collapsed ? <span>Grow Your Business</span> : null}
              </span>
              {!collapsed ? (expandedGroups.GROW ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}
            </button>
            {!collapsed && expandedGroups.GROW ? (
              <div className="sidebar-sublist">
                <button type="button" className="sidebar-subitem" onClick={() => { setGrowTab('STORE'); setPage('GROW'); }}>
                  <span>Online Store</span>
                </button>
                <button type="button" className="sidebar-subitem" onClick={() => { setGrowTab('LISTING'); setPage('GROW'); }}>
                  <span>Business Listing</span>
                </button>
                <button type="button" className="sidebar-subitem" onClick={() => { setGrowTab('MARKETING'); setPage('GROW'); }}>
                  <span>Customer Marketing</span>
                </button>
              </div>
            ) : null}

            {/* Cash & Bank ▾ */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'EXPENSES' ? 'active' : ''}`}
              onClick={() => (collapsed ? setPage('EXPENSES') : toggleGroup('CASH_BANK'))}
              title="Cash & Bank"
            >
              <span className="sidebar-group-left">
                <Landmark size={16} />
                {!collapsed ? <span>Cash &amp; Bank</span> : null}
              </span>
              {!collapsed ? (expandedGroups.CASH_BANK ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}
            </button>
            {!collapsed && expandedGroups.CASH_BANK ? (
              <div className="sidebar-sublist">
                <button type="button" className="sidebar-subitem" onClick={() => { setCashBankSubTab('BANK'); setPage('EXPENSES'); }}>
                  <span>Bank Accounts</span>
                </button>
                <button type="button" className="sidebar-subitem" onClick={() => { setCashBankSubTab('CASH'); setPage('EXPENSES'); }}>
                  <span>Cash-in-Hand</span>
                </button>
                <button type="button" className="sidebar-subitem" onClick={() => { setCashBankSubTab('CHEQUES'); setPage('EXPENSES'); }}>
                  <span>Cheques</span>
                </button>
                <button type="button" className="sidebar-subitem" onClick={() => { setCashBankSubTab('LOANS'); setPage('EXPENSES'); }}>
                  <span>Loan Accounts</span>
                </button>
              </div>
            ) : null}

            {/* Reports */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'REPORTS' ? 'active' : ''}`}
              onClick={() => setPage('REPORTS')}
              title="Reports"
            >
              <span className="sidebar-group-left">
                <BarChart3 size={16} />
                {!collapsed ? <span>Reports</span> : null}
              </span>
            </button>

            {/* Sync, Share & Backup */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'UTILITIES' && utilityTab === 'SYNC_BACKUP' ? 'active' : ''}`}
              onClick={() => {
                setUtilityTab('SYNC_BACKUP');
                setPage('UTILITIES');
              }}
              title="Sync, Share & Backup"
            >
              <span className="sidebar-group-left">
                <FolderSync size={16} />
                {!collapsed ? <span>Sync, Share &amp; Backup</span> : null}
              </span>
            </button>

            {/* Utilities ▾ */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'UTILITIES' && utilityTab !== 'SYNC_BACKUP' ? 'active' : ''}`}
              onClick={() => (collapsed ? setPage('UTILITIES') : toggleGroup('UTILITIES'))}
              title="Utilities"
            >
              <span className="sidebar-group-left">
                <Wrench size={16} />
                {!collapsed ? <span>Utilities</span> : null}
              </span>
              {!collapsed ? (expandedGroups.UTILITIES ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}
            </button>
            {!collapsed && expandedGroups.UTILITIES ? (
              <div className="sidebar-sublist">
                {(
                  [
                    ['IMPORT_ITEMS', 'Import Items'],
                    ['BARCODE_GEN', 'Barcode Generator'],
                    ['BULK_UPDATE', 'Update Items In Bulk'],
                    ['TALLY', 'Import / Export Tally'],
                    ['IMPORT_PARTIES', 'Import Parties'],
                    ['SALESMEN', 'Track Your Salesmen'],
                    ['VERIFY', 'Verify My Data'],
                    ['RECYCLE_BIN', 'Recycle Bin'],
                    ['AUDIT', 'Audit Trail'],
                    ['CLOSE_FY', 'Close Financial Year']
                  ] as Array<[UtilityTabId, string]>
                ).map(([uId, label]) => (
                  <button
                    key={uId}
                    type="button"
                    className={`sidebar-subitem ${page === 'UTILITIES' && utilityTab === uId ? 'active' : ''}`}
                    onClick={() => {
                      setUtilityTab(uId);
                      setPage('UTILITIES');
                    }}
                  >
                    <span>{label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="sidebar-subitem"
                  onClick={async () => {
                    const res = await window.nikibill.excel.exportItems(company.id);
                    if (res) void appAlert(`Exported ${res.count} items to ${res.filePath}`, { variant: 'success' });
                  }}
                >
                  <span>Export Items (.xlsx)</span>
                </button>
                <button
                  type="button"
                  className="sidebar-subitem"
                  onClick={() => setPage('SETTINGS')}
                >
                  <span>Set Up My Business</span>
                </button>
              </div>
            ) : null}

            {/* Settings */}
            <button
              type="button"
              className={`sidebar-group-btn ${page === 'SETTINGS' ? 'active' : ''}`}
              onClick={() => setPage('SETTINGS')}
              title="Settings"
            >
              <span className="sidebar-group-left">
                <Settings size={16} />
                {!collapsed ? <span>Settings</span> : null}
              </span>
            </button>
          </div>

          {/* Bottom Dock */}
          <div className="sidebar-bottom-dock">
            {!collapsed ? (
              <div className="dock-firm-pill">
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {company.name}
                </span>
                <span className="badge badge-success">ACTIVE</span>
              </div>
            ) : null}
            <button
              type="button"
              className="sidebar-group-btn"
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              style={{ border: '1px solid var(--ax-border)' }}
            >
              <span className="sidebar-group-left">
                {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                {!collapsed ? <span>Collapse</span> : null}
              </span>
            </button>
          </div>
        </aside>

        <main className="main-area">
          {/* Workspace Sub-Header: Multi-Firm Switcher, Global Search Ctrl+F, + Add Sale / Purchase, Refresh, Support */}
          <div className="workspace-subheader">
            <div className="subheader-left">
              <select
                className="select"
                style={{ width: 220, fontWeight: 700 }}
                aria-label="Multi-Firm Switcher"
                value={company.id}
                onChange={async (e) => {
                  await window.nikibill.company.switch(Number(e.target.value));
                  await loadCompanies();
                }}
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <div
                className="global-search-box"
                onClick={() => setPaletteOpen(true)}
                style={{ cursor: 'pointer' }}
              >
                <Search size={15} />
                <input
                  className="input"
                  readOnly
                  placeholder="Search Transactions or Open Anything..."
                />
                <span className="global-search-kbd">Ctrl+F</span>
              </div>
            </div>

            <div className="subheader-right">
              <button
                type="button"
                className="btn btn-sale-coral btn-sm"
                onClick={() => triggerNewSale('SALE_INVOICE')}
              >
                <Plus size={14} /> Add Sale
              </button>
              <button
                type="button"
                className="btn btn-purchase-blue btn-sm"
                onClick={() => triggerNewPurchase('PURCHASE_BILL')}
              >
                <Plus size={14} /> Add Purchase
              </button>

              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="Fast Create"
                  onClick={() => setFastCreateOpen((o) => !o)}
                >
                  <Plus size={15} />
                </button>
                {fastCreateOpen ? (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '100%',
                      marginTop: 4,
                      zIndex: 30,
                      background: 'var(--ax-surface)',
                      border: '1px solid var(--ax-border)',
                      borderRadius: 8,
                      padding: 6,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      minWidth: 160,
                      boxShadow: 'var(--ax-shadow)'
                    }}
                  >
                    <button type="button" className="btn btn-sm" onClick={() => { setFastCreateOpen(false); triggerNewSale('SALE_INVOICE'); }}>
                      + Sale Invoice
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => { setFastCreateOpen(false); triggerNewPurchase('PURCHASE_BILL'); }}>
                      + Purchase Bill
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => { setFastCreateOpen(false); setPartiesSubTab('DETAILS'); setPage('PARTIES'); setPartiesNewTrigger((n) => n + 1); }}>
                      + Add Party
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => { setFastCreateOpen(false); setItemsSubTab('PRODUCTS'); setPage('ITEMS'); setItemsNewTrigger((n) => n + 1); }}>
                      + Add Item
                    </button>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                className="btn btn-sm"
                title="Print Latest Invoice"
                onClick={async () => {
                  if (searchVouchers.length > 0) {
                    const full = await window.nikibill.voucher.get(searchVouchers[0].id);
                    setPrintVoucher(full ?? searchVouchers[0]);
                  } else {
                    void appAlert('No saved invoices to print yet.', { variant: 'warning' });
                  }
                }}
              >
                <Printer size={15} />
              </button>

              <button
                type="button"
                className="btn btn-sm"
                title="Refresh Workspace"
                onClick={() => setRefreshTick((t) => t + 1)}
              >
                <RefreshCw size={15} />
              </button>

              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="Utility Menu & Support"
                  onClick={() => setOverflowOpen((o) => !o)}
                >
                  <MoreVertical size={15} />
                </button>
                {overflowOpen ? (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '100%',
                      marginTop: 4,
                      zIndex: 30,
                      background: 'var(--ax-surface)',
                      border: '1px solid var(--ax-border)',
                      borderRadius: 8,
                      padding: 6,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      minWidth: 185,
                      boxShadow: 'var(--ax-shadow)'
                    }}
                  >
                    <button type="button" className="btn btn-sm" onClick={() => { setOverflowOpen(false); setPage('SETTINGS'); }}>
                      Company Settings
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => { setOverflowOpen(false); setHelpOpen(true); }}>
                      Keyboard Shortcuts
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => { setOverflowOpen(false); setSupportOpen(true); }}>
                      <Phone size={13} /> Support Helplines
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="content-scroll">
            <ErrorBoundary onReset={() => setPage('DASHBOARD')}>
            {page === 'DASHBOARD' ? (
              <DashboardPage
                company={company}
                onQuickAction={(act) => {
                  if (act === 'SALE') triggerNewSale('SALE_INVOICE');
                  else if (act === 'PURCHASE') triggerNewPurchase('PURCHASE_BILL');
                  else setPage(act);
                }}
                onOpenReportTab={(t) => {
                  setReportTab(t as ReportTabId);
                  setPage('REPORTS');
                }}
                onPrintVoucher={(v) => setPrintVoucher(v)}
                onCompanyUpdated={loadCompanies}
              />
            ) : null}

            {page === 'POS' || page === 'SALE' || page === 'PURCHASE' ? (
              <BillingPage
                company={company}
                companies={companies}
                staff={staff}
                mode={page}
                initialVoucherType={billingVoucherType}
                openCreateTrigger={billingCreateTrigger}
                onPrintVoucher={(v) => setPrintVoucher(v)}
              />
            ) : null}

            {page === 'PARTIES' ? (
              <PartiesPage
                company={company}
                initialSubTab={partiesSubTab}
                openNewTrigger={partiesNewTrigger}
                onPrintVoucher={(v) => setPrintVoucher(v)}
              />
            ) : null}

            {page === 'ITEMS' ? (
              <ItemsPage
                company={company}
                initialSubTab={itemsSubTab}
                openNewTrigger={itemsNewTrigger}
                onOpenVoucher={(v) => setPrintVoucher(v)}
              />
            ) : null}

            {page === 'EXPENSES' ? (
              <ExpensesCashPage
                company={company}
                staff={staff}
                initialSubTab={cashBankSubTab}
              />
            ) : null}

            {page === 'GROW' ? (
              <GrowBusinessPage company={company} initialTab={growTab} />
            ) : null}

            {page === 'REPORTS' ? (
              <ReportsPage company={company} initialTab={reportTab} />
            ) : null}

            {page === 'UTILITIES' ? (
              <UtilitiesPage
                company={company}
                initialTab={utilityTab}
                onCompanyUpdated={loadCompanies}
                onNavigateSettings={() => setPage('SETTINGS')}
              />
            ) : null}

            {page === 'OCR' ? (
              <OcrScannerPage
                company={company}
                onDraftCreated={() => {
                  setBillingVoucherType('PURCHASE_BILL');
                  setPage('PURCHASE');
                }}
              />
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
            </ErrorBoundary>
          </div>
        </main>
      </div>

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
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="NikiBill Shortcuts, Versions & Help"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div><strong>{(settings.keyboardShortcuts ?? DEFAULT_KEYBOARD_SHORTCUTS).quickSearch}</strong> — Quick Search / Command Palette</div>
          <div><strong>{(settings.keyboardShortcuts ?? DEFAULT_KEYBOARD_SHORTCUTS).newSale}</strong> — New Sale</div>
          <div><strong>{(settings.keyboardShortcuts ?? DEFAULT_KEYBOARD_SHORTCUTS).save}</strong> — Save Current Bill</div>
          <div><strong>{(settings.keyboardShortcuts ?? DEFAULT_KEYBOARD_SHORTCUTS).saveAndPrint}</strong> — Save &amp; Print</div>
          <div><strong>{(settings.keyboardShortcuts ?? DEFAULT_KEYBOARD_SHORTCUTS).navBilling}</strong> / <strong>F2</strong> — Counter POS</div>
          <div><strong>Barcode Scanner</strong> — Scan inside POS/Add Sale or open Continuous Scan Modal</div>
          <div><strong>App Version:</strong> NikiBill Enterprise v0.0.2 (Offline SQLite + GST Engine)</div>
          <hr />
          <div>
            <strong>Support Helplines:</strong> +91-9333911911, +91-7795687633
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        title="Support Helplines & Online Support"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div><strong>Dedicated Support Numbers:</strong></div>
          <div>+91-9333911911</div>
          <div>+91-7795687633</div>
          <a
            href="https://wa.me/919333911911"
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary"
          >
            Get Instant Online Support
          </a>
        </div>
      </ModalDialog>

      <ModalDialog
        open={referralOpen}
        onClose={() => setReferralOpen(false)}
        title="Get 1 Month Free — Referral Code"
      >
        <p style={{ marginTop: 0 }}>
          Share your local NikiBill referral code <strong>NIKIBILL-PRO</strong> with partner shops.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            navigator.clipboard?.writeText('NIKIBILL-PRO');
            void appAlert('Referral code copied!', { variant: 'success' });
          }}
        >
          Copy Referral Code
        </button>
      </ModalDialog>
    </div>
  );
}
