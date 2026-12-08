# NikiBill — Business Accounting, GST Billing & POS ERP

Built with **Electron 35**, **React 19**, **TypeScript**, **Meta Astryx Design System** (`@astryxdesign/core` + `@astryxdesign/theme-neutral`), and **Drizzle ORM + SQLite (WAL)**.

## Key Features (Vyapar-Grade)

- **Billing & Counter POS**: Tax Invoices, Bills of Supply, Estimates/Quotations (1-click Convert to Invoice), Proforma Invoices, Delivery Challans, Sale Orders, Sale Returns (Credit Notes), Payment-In/Out, Purchase Bills, Purchase Orders, Purchase Returns (Debit Notes), and High-Speed Counter POS (`F2`) with barcode scanner auto-focus and split tender (Cash + UPI + Card).
- **Inventory & Stock Master**: Products & Services, HSN/SAC, Multi-UOM, Sale/Wholesale/Purchase/MRP pricing, Tax Inclusive/Exclusive toggle, Batch & Expiry alerts, Low-Stock alerts, and Code-128 Barcode label generation.
- **Parties CRM & Aging**: Customers & Suppliers, Live Mod-36 GSTIN verification, Credit Limits, and Receivables/Payables Aging (`0-30`, `31-60`, `61-90`, `90+` days).
- **Expenses & Cash Drawer**: GST/Non-GST expenses with ITC tracking and daily Cash Drawer Shift open/close reconciliation.
- **GST & Accounting Reports**: Official GSTR-1 JSON, GSTR-3B Monthly Summary, E-Way Bill / E-Invoice JSON, Profit & Loss, Balance Sheet, Trial Balance, Day Book, and Tally ERP 9 / TallyPrime XML export.
- **Offline OCR Bill Scanner**: Local receipt/bill scanning (`tesseract.js`) into draft purchase bills.
- **Printing & Hardware**: Modern A4, Classic A4, Compact A5, and 58mm/80mm Thermal ESC/POS receipt previews, UPI QR code generation, and RS-232 weighing scale support.
- **Multi-Company & Staff Roles**: Multi-firm switching, Financial Year settings, Staff PIN roles (`ADMIN`, `CASHIER`, `ACCOUNTANT`), Astryx Theme Switcher + Light/Dark/System mode, and SQLite hot backup.

## Development & Build

```powershell
pnpm install
pnpm typecheck
pnpm dev
```

### Build Windows Installer (NSIS / MSI)

```powershell
pnpm build:win
```
