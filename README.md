# NikiBill Enterprise POS & ERP 🧾🚀

[![Rust Edition 2024](https://img.shields.io/badge/Rust-Edition%202024%20(MSRV%201.95%2B)-DEA584?logo=rust&logoColor=white)](#)
[![Zero Panic Enforced](https://img.shields.io/badge/Crash--Proof-Zero--Panic%20Enforced-10B981)](#)
[![Forbid Unsafe Code](https://img.shields.io/badge/Unsafe%20Code-%23!%5Bforbid(unsafe__code)%5D-blue)](#)
[![Embedded SQLite WAL](https://img.shields.io/badge/Storage-Embedded%20SQLite%20(WAL)-003B57?logo=sqlite&logoColor=white)](#)
[![DirectX 12 / WGPU](https://img.shields.io/badge/GUI-egui%200.36%20%2B%20DirectX%2012-6366F1)](#)
[![Windows MSI Installer](https://img.shields.io/badge/Packaging-WiX%20Toolset%20v5-0078D4?logo=windows&logoColor=white)](#)

**NikiBill** is an enterprise-grade, offline-first, ultra-fast Windows Billing, Point of Sale (POS), Inventory, and Accounting ERP built in pure Rust (Edition 2024, MSRV 1.95+). Engineered with a zero-panic, crash-proof architecture, embedded ACID SQLite in Write-Ahead Logging (WAL) mode, full Indian GST tax compliance, hardware integrations (ESC/POS thermal printers, RS-232 weighing scales, barcode scanners), and an immediate-mode GUI with native DirectX 12 rendering.

---

## 📸 Brand Logo & Icon

The application embeds custom vector and high-resolution raster iconography:
- `assets/logo.svg`: Scalable vector branding with modern geometric styling.
- `assets/icon.png`: 256×256 high-density window and taskbar application icon.
- `assets/logo.png`: Brand splash asset.

---

## ⚡ Key Highlights & Engineering Principles

1. **Zero Crash & Panic-Free Architecture**:
   - `#![forbid(unsafe_code)]` enforced across all workspace crates.
   - Strict ban on `unwrap()`, `expect()`, `panic!()`, `todo!()`, and `unimplemented!()` in non-test business logic.
   - Comprehensive typed error handling using `Result<T, E>` and `thiserror`.

2. **Absolute Financial Precision**:
   - ZERO floating-point math (`f32`/`f64` strictly forbidden for monetary or tax calculations).
   - Powered exclusively by `rust_decimal::Decimal` with banker's rounding (`MidpointNearestEven`).

3. **100% Offline & Private**:
   - Zero telemetry, zero cloud lock-in, and zero external runtime background services.
   - Embedded SQLite running in WAL mode with immediate ACID transactions and foreign key integrity.

4. **Crash-Proof Hardware & Graphics (DirectX 12 First)**:
   - Built on `egui 0.36` and `eframe` with WGPU explicitly configured for **native DirectX 12** and OpenGL backends.
   - Completely immunizes systems against corrupt third-party Vulkan registry layers (e.g. Rockstar Games Social Club Vulkan layer) that trigger `STATUS_ACCESS_VIOLATION (0xc0000005)` on Intel HD Graphics.

5. **Dual Interface**:
   - **Interactive Immediate-Mode Desktop GUI**: High-contrast, responsive interface with keyboard shortcuts (<kbd>F1</kbd>-<kbd>F9</kbd>) and Command Palette (<kbd>Ctrl+K</kbd>).
   - **Headless High-Speed CLI**: Every single ERP module, audit, and tax calculation is executable via fast CLI subcommands.

---

## 🏗️ Workspace Architecture

The codebase follows strict separation of concerns across a clean Cargo workspace:

```text
nikibill/
├── apps/
│   └── nikibill/             # Main desktop executable & Headless CLI entry point
├── crates/
│   ├── nikibill-core/        # Pure domain models, GST tax engine, PAN/GSTIN validator, UOM conversions
│   ├── nikibill-db/          # SQLite migrations (WAL), transactional CRUD, double-entry ledger posting
│   ├── nikibill-hardware/    # ESC/POS thermal command builder, RS-232 weighing scale COM reader, Code-128 barcode
│   ├── nikibill-reports/     # GSTR-1 JSON, GSTR-3B, Tally ERP 9 / TallyPrime XML, Balance Sheet, P&L
│   ├── nikibill-ocr/         # Pure Rust offline image binarization (Otsu) and bill text parser
│   └── nikibill-ui/          # egui 0.36 immediate-mode GUI screens, tokens, and navigation
├── assets/                   # Vector and raster logo and icon assets
├── packaging/windows/        # WiX Toolset v5 pos.wxs installer definition and build scripts
└── xtask/                    # Task runner for CI validation, lint checks, tests, and MSI builds
```

---

## 💼 Functional Modules (All 7 ERP Modules)

### 1. 🧾 Billing & GST Invoicing
- **Multi-Type Vouchers**: Tax Invoices, Bills of Supply, Retail Cash Memos, Estimates/Quotations, Proforma Bills, Delivery Challans, Credit Notes, and Debit Notes.
- **Automated Tax Calculation**: Automatic split of CGST + SGST (intra-state) or IGST (inter-state) based on company state code vs party billing state code, plus compensation Cess.
- **1-Click Estimate to Invoice**: Convert accepted customer quotations into official tax invoices with automated stock deduction.
- **High-Speed Counter POS**: Auto-focus barcode scanner input, hotkeys (<kbd>F1</kbd>-<kbd>F12</kbd>), RS-232 weighing scale reading, and split tender payments (Cash + Card + UPI).
- **Thermal Printing**: ESC/POS command generation for 58mm and 80mm printers, with live receipt text preview and spooler output.

### 2. 📦 Inventory & Stock Master
- **Item Master**: Multi-UOM conversions (e.g. 1 Box = 10 Packs = 100 Pcs), HSN/SAC classification, MRP, wholesale, and retail pricing.
- **Batch & Expiry Tracking**: Batch tracking with color-coded shelf-life alerts (batches expiring within 45 days highlighted).
- **Barcode Generator**: Built-in Code-128 SVG and raster barcode generation and label printing.
- **Low Stock Warnings**: Visual alerts and badges for items falling below safety threshold.

### 3. 👥 Party (Customer & Supplier) CRM
- **Party Records**: Unified master for Customers and Suppliers with credit limits and billing/shipping addresses.
- **Live GSTIN Verification**: Verifies Indian GSTIN format, valid state codes (01-38), and validates Mod-36 checksum algorithm.
- **Receivables & Payables Aging**: Real-time ledger balances with aging buckets: `0-30 days`, `31-60 days`, `61-90 days`, and `90+ days`.

### 4. 🛒 Purchases & Operational Expenses
- **Purchase Vouchers**: Inward supplier invoices with automated item cost and inventory quantity increment.
- **Categorized Expenses**: Direct recording of overheads (Rent, Electricity, Logistics, Packaging) with dual GST credit tracking.

### 5. 💰 Cash & Bank Drawer Shifts
- **Counter Session Management**: Daily opening cash balance, cash sale inflows, expense payouts, and closing cash reconciliation.
- **Drawer Audit**: Tracks discrepancies between counted cash and recorded transactions.

### 6. 📊 Reports, Analytics & Tax Filing
- **Government GSTR-1 JSON**: Export official JSON files ready for direct upload to the GST Portal (B2B, B2CL, B2CS, CDNR, and HSN summary table).
- **GSTR-3B Summary**: Monthly tax liability and Input Tax Credit (ITC) breakdown.
- **Tally XML Export**: Generates Tally ERP 9 / TallyPrime importable XML vouchers.
- **Financial Statements**: Real-time Profit & Loss (P&L), Balance Sheet, Day Book, and CSV valuation exports.

### 7. 🔍 Offline OCR Bill Scanner
- **Local OCR Extraction**: Uses Otsu threshold binarization and key-value regex heuristics to extract Vendor Name, GSTIN, Invoice Number, Date, Line Items, and Grand Total from scanned paper receipts without internet access.
- **1-Click Draft Inwarding**: Converts scanned data directly into draft purchase bills.

---

## 🚀 Getting Started

### Prerequisites
- **Operating System**: Windows 10 / Windows 11 (64-bit)
- **Rust Toolchain**: Rust 1.95+ or stable (`rustup default stable`)
- **WiX Toolset (Optional, for MSI packaging)**: WiX v4 or v5

### Launch Desktop Application
To launch the interactive GUI desktop software, execute:

```powershell
cargo run -p nikibill
```

---

## ⌨️ Headless CLI Commands

NikiBill provides a robust CLI interface for headless server setups, batch jobs, and command-line management:

| Command | Description |
|---|---|
| `cargo run -p nikibill -- seed-demo` | Seeds demo items, batches, parties, and vouchers |
| `cargo run -p nikibill -- item-list` | Displays inventory master with current stock and prices |
| `cargo run -p nikibill -- party-list` | Lists customers and suppliers with ledger balances |
| `cargo run -p nikibill -- invoice-list` | Lists recent sales and purchase vouchers |
| `cargo run -p nikibill -- report-gstr1 --year 2026 --month 11` | Generates official GSTR-1 JSON payload |
| `cargo run -p nikibill -- report-gstr3b` | Computes monthly GSTR-3B tax summary |
| `cargo run -p nikibill -- report-pl` | Prints real-time Profit and Loss statement |
| `cargo run -p nikibill -- report-balance-sheet` | Prints real-time Balance Sheet |
| `cargo run -p nikibill -- report-tally --out tally_export.xml` | Exports vouchers to Tally ERP 9 / TallyPrime XML |
| `cargo run -p nikibill -- ocr-scan --text "..."` | Parses receipt text into structured bill items |
| `cargo run -p nikibill -- scale-test --port COM1` | Tests RS-232 weighing scale reading |
| `cargo run -p nikibill -- backup --out backup.db` | Creates hot SQLite database backup in WAL mode |

---

## 🛠️ CI & Development Automation (`xtask`)

NikiBill uses an `xtask` binary to run automated CI checks, zero-panic audits, and packaging:

```powershell
# 1. Run zero-panic and Clippy validation across the workspace
cargo run -p xtask -- check

# 2. Run all unit and integration tests across all crates
cargo run -p xtask -- test

# 3. Generate high-resolution PNG and SVG application icons
cargo run -p xtask -- generate-icon

# 4. Compile optimized release binary and generate Windows MSI installer
cargo run -p xtask -- package-msi
```

---

## 📦 Windows MSI Installer

To produce a production Windows installer:
1. Ensure WiX Toolset is installed:
   ```powershell
   wix --version
   ```
2. Build the MSI package:
   ```powershell
   cargo run -p xtask -- package-msi
   ```
   The installer is compiled directly to `dist/CraftPOS-1.0.0-windows-x64.msi`.

---

## 🔒 Security & License

- **Offline by Design**: No network sockets opened for ERP processing; 100% data sovereign.
- **Safety First**: Zero `unsafe` blocks across all application crates.
- **License**: Proprietary / Enterprise Commercial License. All rights reserved.
