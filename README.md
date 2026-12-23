# NikiBill — Business Accounting, GST Billing & POS ERP

Built with **Electron 35**, **React 19**, **TypeScript**, **Meta Astryx Design System** (`@astryxdesign/core` + `@astryxdesign/theme-neutral`), **SheetJS (`xlsx`)**, and **Drizzle ORM + SQLite (WAL)**.

## Key Features

- **Workspace Shell & Hierarchical Navigation**: Multi-Firm Switcher, Global Search (`Ctrl+F` / `Ctrl+K`), quick `+ Add Sale` / `+ Add Purchase` actions, collapsible nested sidebar, and active firm bottom dock.
- **Home Dashboard**: Total Receivable & Total Payable (with party counts), live Stock Value ($\sum \text{Current Stock} \times \text{Purchase Price}$), period-filtered Daily Sales Area Chart, customizable Side Widget Dock, and Quick Report Launcher pills.
- **Parties CRM & 2-Pane Split Ledger**: Searchable directory, SMS / WhatsApp (`wa.me`) / Payment Reminder Alarm, Billing & Shipping addresses, GSTIN validation, Loyalty Points, Aging Report (`0-30`, `31-60`, `61-90`, `90+` days), and Excel (`.xlsx`) ledger export.
- **Items Master & Godowns**: `PRODUCTS`, `SERVICES`, `CATEGORY`, `UNITS`, and `GODOWNS` tabs; 2-pane catalog with Godown filter; negative & fractional stock support; Stock Adjustments & Godown Transfers; Item Transaction Audit; and comprehensive Add/Edit modal (`Pricing | Stock | Online Store`, auto barcode assignment).
- **Sales, Purchases & Counter POS**: Multi-invoice draft tabs (`Sale #1`, `+`), Credit/Cash toggle, **Continuous Barcode Scan Modal**, inline Line Items Grid with custom columns, Last 5 Prices lookup, Tamil/English Terms & Conditions, invoice-level pro-rata discounts, Round-Off, and Counter POS (`F2`).
- **Thermal & Regular Printing + Hardware**: 4 print themes, Regular A4 & Thermal (`58mm` / `68-80mm` / `88mm` / `48 Chars`) widths, Tamil Unicode rendering, UPI QR code, "You Saved" badge, Indian Lakhs/Crores Amount in Words, RS-232 weighing scale support, and optional COM-port ESC/POS Auto-Cut & Cash Drawer kick.
- **Settings, Cash & Bank, Reports & Utilities**: General/Transaction/Print/Tax-Party-Item settings, Passcode lock, Screen Zoom (`70%`–`130%`), Cash Drawer shifts, Bank Accounts, Cheques, Loan Accounts, GSTR-1 JSON, GSTR-3B Summary, P&L / Balance Sheet / Trial Balance, Daybook, Excel `.xlsx` Import/Export (`Export Items.xlsx`), Bulk Item Update, Barcode Sticker Generator, Salesmen Tracking, Verify My Data, Recycle Bin, Audit Trail, Tally XML Import/Export, and Close Financial Year.

## Recommended Commands

### 1. Setup & Development

```powershell
# Install dependencies
pnpm install

# Start Electron + Vite dev server with hot reload
pnpm dev
```

### 2. Typechecking

```powershell
# Run both Node (main/preload) and Web (renderer) TypeScript checks
pnpm typecheck

# Or run individually:
pnpm typecheck:node
pnpm typecheck:web
```

### 3. Production Build & Preview

```powershell
# Build main, preload, and renderer bundles into out/
pnpm build

# Preview the production Electron build locally
pnpm preview
# (alias: pnpm start)
```

### 4. Package Windows Installer (NSIS / MSI)

```powershell
# Runs pnpm build and packages Windows distributable via electron-builder
pnpm build:win
```

For MSI installation, fixing Windows SmartScreen ("Don't run"), and code-signing instructions, see [SETUP_GUIDE.md](./SETUP_GUIDE.md).

### 5. Astryx CLI

```powershell
pnpm astryx
```

## Keyboard Shortcuts

- `Ctrl + F` or `Ctrl + K` — Open Global Search / Command Palette (Parties, Invoices, Items, Settings)
- `F2` — Jump directly to Counter POS billing

---

For installation and troubleshooting details, refer to [SETUP_GUIDE.md](./SETUP_GUIDE.md).

