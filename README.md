# NikiBill: Industrial-Grade Zero-Crash Windows Billing & Invoicing System

**NikiBill** is a commercial-grade, offline-first, native Windows billing and retail management system architected for Indian retail textile shops. Built entirely in pure Rust, the software adheres to strict engineering invariants, zero-panic runtime safety, unidirectional layered workspace architecture, deterministic fixed-point monetary arithmetic, and full Model Context Protocol (MCP) headless automation.

---

## 1. Architectural Philosophy & Safety Invariants ("Never Crash")

The application is engineered under zero-crash and financial compliance mandates:

1. **Pure Rust Multi-Crate Workspace**:
   - `unsafe_code = "forbid"` enforced across every workspace crate.
   - Denies `clippy::unwrap_used`, `clippy::expect_used`, `clippy::panic`, `clippy::todo`, `clippy::unimplemented`.
   - Comprehensive error modeling via `thiserror`, propagating typed errors via `Result<T, AppError>`.
2. **Fixed-Point Decimal Arithmetic**:
   - Floating-point arithmetic (`f32`/`f64`) is strictly forbidden for financial calculations.
   - Core currency calculations use 128-bit fixed-point arithmetic (`billing_money::Decimal`) scaled to 4 decimal places with Banker's (Half-Even) and Half-Up deterministic rounding.
3. **Atomic Persistence & Non-Destructive History**:
   - Storage uses embedded SQLite in Write-Ahead Logging (WAL) mode with foreign key constraints and transactional atomic commit guards.
   - Non-destructive history with full **Undo / Redo** (`Command` pattern) and SHA-256 hash-chained immutable fiscal audit trail.

---

## 2. Layered Workspace Hierarchy (L0 to L8)

The codebase strictly enforces unidirectional dependency layers where crates only import lower tiers:

```
[Layer 8: Executables & Tooling]
  apps/billing-desktop   (Native Windows Desktop Application)
  apps/billing-cli       (Headless CLI & MCP Automation Runner)
  xtask                  (Developer Automation & Quality Gate)
         │
[Layer 7: Presentation & UI]
  crates/billing-ui-egui (UI State, Theme Modes, Loopback IPC Control)
         │
[Layer 6: Headless Automation]
  crates/billing-automation (MCP Server, Tool Registry, JSON-RPC 2.0)
         │
[Layer 5: Orchestration Engine Facade]
  crates/billing-engine  (Central Facade, Undo/Redo Stacks, Event Dispatcher)
         │
[Layer 4: Feature Modules]
  crates/billing-invoicing (Invoice State Machine: Draft -> Finalized -> Void)
  crates/billing-payments  (Cash, UPI, Card, Store Credit, Overpayment Guards)
  crates/billing-audit     (SHA-256 Hash Chaining & Block Verification)
  crates/billing-reports   (GSTR-1, GSTR-3B Tax Liability & Sales Analytics)
         │
[Layer 3: Core Domain Services]
  crates/billing-calc      (Tax Calculation Engine: CGST, SGST, IGST, Round-Off)
  crates/billing-ledger    (Double-Entry Bookkeeping & Balance Invariants)
  crates/billing-numbering (Gap-Free Sequential Number Generation: INV-2026-0001)
         │
[Layer 2: Core Domain Models]
  crates/billing-model     (Validated Domain Entities: Customer, ItemCatalog, Invoice)
         │
[Layer 1: Storage & Persistence]
  crates/billing-store     (Atomic SQLite WAL Connection Pool & DDL Migrations)
         │
[Layer 0: Foundation Primitives]
  crates/billing-money     (128-bit Fixed-Point Decimal, ISO 4217, Rounding Rules)
  crates/billing-crypto    (Cryptographic Hash Chaining & Checksums)
  crates/billing-time      (Indian Fiscal Calendar Apr 1 - Mar 31, Timestamps)
```

---

## 3. Indian GST Textile Compliance

- **Intra-State Invoices (e.g. Tamil Nadu State Code 33)**: Deterministic split into 50% CGST and 50% SGST.
- **Inter-State Invoices**: Full IGST allocation based on customer place of supply.
- **Textile Units & Meter Fabrics**: Native support for decimal quantities (e.g., `2.5000` meters) and pieces (`PCS`, `MTR`, `SETS`).
- **HSN Code Support**: Full line-item tracking (e.g., `5007` Silk Sarees, `5208` Woven Cotton Fabrics, `6205` Men's Shirts).
- **Rounding Math**: Half-Up rounding to the nearest Rupee (₹) with exact calculation and display of the round-off delta.

---

## 4. Developer Automation & `xtask` Framework

The workspace includes a dedicated `xtask` automation runner:

```bash
# 1. Assert unidirectional dependency hierarchy (L0 to L8)
cargo run --bin xtask -- layers

# 2. Validate feature parity against parity/features.toml
cargo run --bin xtask -- parity

# 3. Seed demo textile database with sample customers & finalized GST invoices
cargo run --bin xtask -- demo

# 4. Run full quality gate (compilation, lints, and all workspace tests)
cargo run --bin xtask -- ci
```

---

## 5. Headless Automation & Model Context Protocol (MCP)

NikiBill provides native AI agent integration via the Model Context Protocol (MCP):

```bash
# Start the headless MCP Server over stdio:
cargo run --bin billing-cli -- mcp
```

### Registered Tools
| Tool Name | Description | Required Parameters |
| :--- | :--- | :--- |
| `customer_list` | Lists all registered retail and B2B customer accounts | None |
| `customer_create` | Creates customer with state code for GST compliance | `id`, `name`, `state_code` |
| `invoice_create` | Drafts, calculates GST, and finalizes sequential invoice | `invoice_id`, `date`, `items` |
| `invoice_get` | Retrieves finalized invoice details and tax breakdown | `invoice_id` |

---

## 6. Headless Desktop UI Loopback Testing

The native desktop application accepts `--control <action>` for automated headless testing:

```bash
# Inspect active desktop UI view and theme state:
cargo run --bin billing-desktop -- --control inspect

# Drive headless UI navigation via the CLI:
cargo run --bin billing-cli -- ui inspect
```

Sample output:
```json
{
  "success": true,
  "screen": "POS_BILLING",
  "active_view": "MainBillingView",
  "data": {
    "status": "ready",
    "theme": "Light"
  }
}
```

---

## 7. Build, Verification & Execution

```bash
# Compile and check all workspace crates:
cargo check --workspace --offline

# Execute all property and unit test suites across all 18 crates:
cargo test --workspace --offline

# Run the native desktop application:
cargo run --bin billing-desktop

# Run the CLI batch/automation tool:
cargo run --bin billing-cli
```

---

## 8. License
Proprietary commercial desktop software for retail textile billing.
