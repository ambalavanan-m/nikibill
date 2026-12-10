import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { ensureCompanyDefaults, getDb, getRawSqlite } from '../db';
import {
  auditLogs,
  bankAccounts,
  cashDrawerSessions,
  cheques,
  companies,
  expenses,
  godowns,
  itemCategories,
  itemGodownStock,
  items,
  itemUnits,
  ledgerEntries,
  loanAccounts,
  loyaltyTransactions,
  parties,
  recycleBin,
  salesmen,
  staffUsers,
  stockAdjustments,
  voucherItems,
  vouchers
} from '../db/schema';
import { calculateVoucherTotals, round2 } from '../../shared/gst';
import {
  DEFAULT_FIRM_SETTINGS,
  type AgingRow,
  type AuditLogEntry,
  type BankAccount,
  type ChequeRecord,
  type Company,
  type CreateVoucherInput,
  type DashboardPeriod,
  type DashboardSummary,
  type DataVerificationIssue,
  type Expense,
  type FirmSettings,
  type Godown,
  type Item,
  type ItemCategory,
  type ItemTransactionRow,
  type ItemUnit,
  type LoanAccount,
  type LoyaltyTransaction,
  type Party,
  type RecycleBinEntry,
  type Salesman,
  type StaffUser,
  type StockAdjustment,
  type Voucher,
  type VoucherType
} from '../../shared/types';

function nowIso(): string {
  return new Date().toISOString();
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseSettings(raw: string | null | undefined): FirmSettings {
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      ...DEFAULT_FIRM_SETTINGS,
      ...parsed,
      prefixes: { ...DEFAULT_FIRM_SETTINGS.prefixes, ...(parsed.prefixes || {}) },
      printHeader: { ...DEFAULT_FIRM_SETTINGS.printHeader, ...(parsed.printHeader || {}) },
      printCols: { ...DEFAULT_FIRM_SETTINGS.printCols, ...(parsed.printCols || {}) },
      printFooter: { ...DEFAULT_FIRM_SETTINGS.printFooter, ...(parsed.printFooter || {}) },
      customPartyFields:
        Array.isArray(parsed.customPartyFields) && parsed.customPartyFields.length === 4
          ? parsed.customPartyFields
          : DEFAULT_FIRM_SETTINGS.customPartyFields
    };
  } catch {
    return { ...DEFAULT_FIRM_SETTINGS };
  }
}

function hydrateCompany(row: typeof companies.$inferSelect): Company {
  return {
    ...(row as unknown as Company),
    settings: parseSettings(row.settingsJson)
  };
}

function logAudit(
  companyId: number,
  actor: string,
  action: string,
  entityType: string,
  entityName: string,
  details = ''
) {
  const db = getDb();
  const comp = db.select().from(companies).where(eq(companies.id, companyId)).get();
  const settings = parseSettings(comp?.settingsJson);
  if (!settings.auditTrailEnabled) return;
  db.insert(auditLogs)
    .values({
      companyId,
      actor,
      action,
      entityType,
      entityName,
      details,
      createdAt: nowIso()
    })
    .run();
}

// ---------------- COMPANIES & STAFF ----------------

export function listCompanies(): Company[] {
  const db = getDb();
  return db.select().from(companies).all().map(hydrateCompany);
}

export function getActiveCompany(): Company {
  const db = getDb();
  const active = db.select().from(companies).where(eq(companies.isActive, true)).get();
  if (active) return hydrateCompany(active);
  const first = db.select().from(companies).get();
  if (!first) throw new Error('No company configured');
  return hydrateCompany(first);
}

export function switchCompany(companyId: number): Company {
  const sqlite = getRawSqlite();
  const tx = sqlite.transaction(() => {
    const db = getDb();
    db.update(companies).set({ isActive: false }).run();
    db.update(companies).set({ isActive: true }).where(eq(companies.id, companyId)).run();
  });
  tx();
  return getActiveCompany();
}

export function upsertCompany(input: Partial<Company> & { name: string }): Company {
  const db = getDb();
  if (input.id) {
    const existing = db.select().from(companies).where(eq(companies.id, input.id)).get();
    const mergedSettings = input.settings
      ? JSON.stringify({ ...parseSettings(existing?.settingsJson), ...input.settings })
      : (existing?.settingsJson ?? JSON.stringify(DEFAULT_FIRM_SETTINGS));

    db.update(companies)
      .set({
        name: input.name,
        legalName: input.legalName ?? existing?.legalName ?? '',
        gstin: input.gstin ?? existing?.gstin ?? '',
        pan: input.pan ?? existing?.pan ?? '',
        stateCode: input.stateCode ?? existing?.stateCode ?? '27',
        stateName: input.stateName ?? existing?.stateName ?? 'Maharashtra',
        address: input.address ?? existing?.address ?? '',
        phone: input.phone ?? existing?.phone ?? '',
        email: input.email ?? existing?.email ?? '',
        upiId: input.upiId ?? existing?.upiId ?? '',
        bankName: input.bankName ?? existing?.bankName ?? '',
        bankAccount: input.bankAccount ?? existing?.bankAccount ?? '',
        bankIfsc: input.bankIfsc ?? existing?.bankIfsc ?? '',
        financialYearStart: input.financialYearStart ?? existing?.financialYearStart ?? '2026-04-01',
        financialYearEnd: input.financialYearEnd ?? existing?.financialYearEnd ?? '2027-03-31',
        invoicePrefix: input.invoicePrefix ?? existing?.invoicePrefix ?? 'INV',
        defaultTemplate: input.defaultTemplate ?? existing?.defaultTemplate ?? 'MODERN_A4',
        logoDataUrl: input.logoDataUrl ?? existing?.logoDataUrl ?? '',
        settingsJson: mergedSettings
      })
      .where(eq(companies.id, input.id))
      .run();
    return hydrateCompany(
      db.select().from(companies).where(eq(companies.id, input.id)).get()!
    );
  }

  const [created] = db
    .insert(companies)
    .values({
      name: input.name,
      legalName: input.legalName ?? input.name,
      gstin: input.gstin ?? '',
      pan: input.pan ?? '',
      stateCode: input.stateCode ?? '33',
      stateName: input.stateName ?? 'Tamil Nadu',
      address: input.address ?? '',
      phone: input.phone ?? '',
      email: input.email ?? '',
      upiId: input.upiId ?? '',
      bankName: input.bankName ?? '',
      bankAccount: input.bankAccount ?? '',
      bankIfsc: input.bankIfsc ?? '',
      financialYearStart: input.financialYearStart ?? '2026-04-01',
      financialYearEnd: input.financialYearEnd ?? '2027-03-31',
      invoicePrefix: input.invoicePrefix ?? 'INV',
      defaultTemplate: input.defaultTemplate ?? 'MODERN_A4',
      logoDataUrl: input.logoDataUrl ?? '',
      settingsJson: JSON.stringify(input.settings ?? DEFAULT_FIRM_SETTINGS),
      isActive: false,
      createdAt: nowIso()
    })
    .returning()
    .all();

  ensureCompanyDefaults(db, created.id);
  db.insert(staffUsers)
    .values({
      companyId: created.id,
      name: 'Owner Admin',
      username: 'admin',
      role: 'ADMIN',
      pin: '1234',
      isActive: true,
      createdAt: nowIso()
    })
    .run();

  return hydrateCompany(created);
}

export function saveFirmSettings(companyId: number, settings: FirmSettings): Company {
  const db = getDb();
  db.update(companies)
    .set({ settingsJson: JSON.stringify(settings) })
    .where(eq(companies.id, companyId))
    .run();
  logAudit(companyId, 'Owner', 'UPDATE', 'SETTINGS', 'Firm Settings', 'Updated configuration');
  return hydrateCompany(db.select().from(companies).where(eq(companies.id, companyId)).get()!);
}

export function deleteCompany(id: number): void {
  const db = getDb();
  const all = db.select().from(companies).all();
  if (all.length <= 1) {
    throw new Error('Cannot delete the only remaining business firm.');
  }
  const target = all.find((c) => c.id === id);
  if (!target) return;
  db.delete(companies).where(eq(companies.id, id)).run();
  if (target.isActive) {
    const next = all.find((c) => c.id !== id);
    if (next) switchCompany(next.id);
  }
}

export function listStaff(companyId: number): StaffUser[] {
  const db = getDb();
  return db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.companyId, companyId))
    .all() as StaffUser[];
}

export function upsertStaff(
  input: Partial<StaffUser> & { companyId: number; name: string; username: string }
): StaffUser {
  const db = getDb();
  if (input.id) {
    db.update(staffUsers)
      .set({
        name: input.name,
        username: input.username,
        role: 'OWNER',
        pin: input.pin ?? '1234',
        isActive: input.isActive ?? true
      })
      .where(eq(staffUsers.id, input.id))
      .run();
    return db.select().from(staffUsers).where(eq(staffUsers.id, input.id)).get() as StaffUser;
  }
  const [created] = db
    .insert(staffUsers)
    .values({
      companyId: input.companyId,
      name: input.name,
      username: input.username,
      role: 'OWNER',
      pin: input.pin ?? '1234',
      isActive: input.isActive ?? true,
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as StaffUser;
}

export function verifyStaffPin(companyId: number, pin: string): StaffUser | null {
  const db = getDb();
  const user = db
    .select()
    .from(staffUsers)
    .where(
      and(
        eq(staffUsers.companyId, companyId),
        eq(staffUsers.pin, pin),
        eq(staffUsers.isActive, true)
      )
    )
    .get();
  return (user as StaffUser) ?? null;
}

// ---------------- PARTIES & LOYALTY ----------------

export function listParties(companyId: number): Party[] {
  const db = getDb();
  return db
    .select()
    .from(parties)
    .where(eq(parties.companyId, companyId))
    .orderBy(parties.name)
    .all() as Party[];
}

export function upsertParty(input: Partial<Party> & { companyId: number; name: string }): Party {
  const db = getDb();
  if (input.id) {
    db.update(parties)
      .set({
        name: input.name,
        type: input.type ?? 'CUSTOMER',
        groupName: input.groupName ?? 'General',
        phone: input.phone ?? '',
        email: input.email ?? '',
        gstin: (input.gstin ?? '').toUpperCase(),
        stateCode: input.stateCode ?? '33',
        billingAddress: input.billingAddress ?? '',
        shippingAddress: input.shippingAddress ?? '',
        creditLimit: input.creditLimit ?? 0,
        status: input.status ?? 'ACTIVE',
        reminderDays: input.reminderDays ?? 7,
        customField1: input.customField1 ?? '',
        customField2: input.customField2 ?? '',
        customField3: input.customField3 ?? '',
        customField4: input.customField4 ?? ''
      })
      .where(eq(parties.id, input.id))
      .run();
    logAudit(input.companyId, 'Admin', 'UPDATE', 'PARTY', input.name);
    return db.select().from(parties).where(eq(parties.id, input.id)).get() as Party;
  }
  const opening = input.openingBalance ?? 0;
  const [created] = db
    .insert(parties)
    .values({
      companyId: input.companyId,
      name: input.name,
      type: input.type ?? 'CUSTOMER',
      groupName: input.groupName ?? 'General',
      phone: input.phone ?? '',
      email: input.email ?? '',
      gstin: (input.gstin ?? '').toUpperCase(),
      stateCode: input.stateCode ?? '33',
      billingAddress: input.billingAddress ?? '',
      shippingAddress: input.shippingAddress ?? '',
      openingBalance: opening,
      creditLimit: input.creditLimit ?? 0,
      currentBalance: opening,
      loyaltyPoints: input.loyaltyPoints ?? 0,
      status: input.status ?? 'ACTIVE',
      reminderDays: input.reminderDays ?? 7,
      customField1: input.customField1 ?? '',
      customField2: input.customField2 ?? '',
      customField3: input.customField3 ?? '',
      customField4: input.customField4 ?? '',
      createdAt: nowIso()
    })
    .returning()
    .all();
  logAudit(input.companyId, 'Admin', 'CREATE', 'PARTY', created.name);
  return created as Party;
}

export function deleteParty(id: number, deletedBy = 'Owner'): void {
  const db = getDb();
  const linked = db.select({ id: vouchers.id }).from(vouchers).where(eq(vouchers.partyId, id)).get();
  if (linked) {
    throw new Error('Cannot delete party with existing transactions. Delete their vouchers first.');
  }
  const row = db.select().from(parties).where(eq(parties.id, id)).get();
  if (row) {
    db.insert(recycleBin)
      .values({
        companyId: row.companyId,
        entityType: 'PARTY',
        entityId: row.id,
        displayName: row.name,
        payloadJson: JSON.stringify(row),
        deletedBy,
        deletedAt: nowIso()
      })
      .run();
    db.delete(parties).where(eq(parties.id, id)).run();
    logAudit(row.companyId, deletedBy, 'DELETE', 'PARTY', row.name);
  }
}

export function listLoyaltyTransactions(companyId: number): LoyaltyTransaction[] {
  const db = getDb();
  return db
    .select()
    .from(loyaltyTransactions)
    .where(eq(loyaltyTransactions.companyId, companyId))
    .orderBy(desc(loyaltyTransactions.id))
    .all() as LoyaltyTransaction[];
}

export function adjustLoyaltyPoints(
  companyId: number,
  partyId: number,
  pointsDelta: number,
  reason: string
): Party {
  const db = getDb();
  const p = db.select().from(parties).where(eq(parties.id, partyId)).get();
  if (!p) throw new Error('Party not found');
  db.update(parties)
    .set({ loyaltyPoints: sql`${parties.loyaltyPoints} + ${pointsDelta}` })
    .where(eq(parties.id, partyId))
    .run();
  db.insert(loyaltyTransactions)
    .values({
      companyId,
      partyId,
      partyName: p.name,
      pointsDelta,
      reason,
      date: todayStr(),
      createdAt: nowIso()
    })
    .run();
  return db.select().from(parties).where(eq(parties.id, partyId)).get() as Party;
}

// ---------------- GODOWNS, CATEGORIES, UNITS & ITEMS ----------------

export function listGodowns(companyId: number): Godown[] {
  const db = getDb();
  return db.select().from(godowns).where(eq(godowns.companyId, companyId)).all() as Godown[];
}

export function upsertGodown(input: Partial<Godown> & { companyId: number; name: string }): Godown {
  const db = getDb();
  if (input.id) {
    db.update(godowns)
      .set({
        name: input.name,
        code: input.code ?? 'MAIN',
        address: input.address ?? '',
        isDefault: input.isDefault ?? false
      })
      .where(eq(godowns.id, input.id))
      .run();
    return db.select().from(godowns).where(eq(godowns.id, input.id)).get() as Godown;
  }
  const [created] = db
    .insert(godowns)
    .values({
      companyId: input.companyId,
      name: input.name,
      code: input.code ?? input.name.slice(0, 4).toUpperCase(),
      address: input.address ?? '',
      isDefault: input.isDefault ?? false,
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as Godown;
}

export function deleteGodown(id: number): void {
  const db = getDb();
  const row = db.select().from(godowns).where(eq(godowns.id, id)).get();
  if (!row) return;
  if (row.isDefault) {
    throw new Error('Cannot delete the default godown.');
  }
  db.delete(godowns).where(eq(godowns.id, id)).run();
}

export function listCategories(companyId: number): ItemCategory[] {
  const db = getDb();
  const explicit = db
    .select()
    .from(itemCategories)
    .where(eq(itemCategories.companyId, companyId))
    .all();
  const allItems = db.select().from(items).where(eq(items.companyId, companyId)).all();
  const map = new Map<string, ItemCategory>();
  for (const c of explicit) {
    map.set(c.name, { id: c.id, companyId, name: c.name, itemCount: 0 });
  }
  for (const it of allItems) {
    const catName = it.category || 'General';
    const cur = map.get(catName) ?? { id: 0, companyId, name: catName, itemCount: 0 };
    cur.itemCount = (cur.itemCount ?? 0) + 1;
    map.set(catName, cur);
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function createCategory(companyId: number, name: string): ItemCategory {
  const db = getDb();
  const clean = name.trim();
  const existing = db
    .select()
    .from(itemCategories)
    .where(and(eq(itemCategories.companyId, companyId), eq(itemCategories.name, clean)))
    .get();
  if (existing) return existing as ItemCategory;
  const [created] = db
    .insert(itemCategories)
    .values({ companyId, name: clean })
    .returning()
    .all();
  return created as ItemCategory;
}

export function updateCategory(id: number, name: string): ItemCategory {
  const db = getDb();
  const clean = name.trim();
  const existing = db.select().from(itemCategories).where(eq(itemCategories.id, id)).get();
  if (!existing) throw new Error('Category not found');
  db.update(itemCategories).set({ name: clean }).where(eq(itemCategories.id, id)).run();
  db.update(items)
    .set({ category: clean })
    .where(and(eq(items.companyId, existing.companyId), eq(items.category, existing.name)))
    .run();
  return { id, companyId: existing.companyId, name: clean };
}

export function deleteCategory(id: number): void {
  const db = getDb();
  if (id > 0) db.delete(itemCategories).where(eq(itemCategories.id, id)).run();
}

export function listUnits(companyId: number): ItemUnit[] {
  const db = getDb();
  return db.select().from(itemUnits).where(eq(itemUnits.companyId, companyId)).all() as ItemUnit[];
}

export function createUnit(companyId: number, name: string, shortCode: string): ItemUnit {
  const db = getDb();
  const [created] = db
    .insert(itemUnits)
    .values({ companyId, name: name.trim().toUpperCase(), shortCode: shortCode.trim().toUpperCase() })
    .returning()
    .all();
  return created as ItemUnit;
}

export function updateUnit(id: number, name: string, shortCode: string): ItemUnit {
  const db = getDb();
  db.update(itemUnits)
    .set({ name: name.trim().toUpperCase(), shortCode: shortCode.trim().toUpperCase() })
    .where(eq(itemUnits.id, id))
    .run();
  return db.select().from(itemUnits).where(eq(itemUnits.id, id)).get() as ItemUnit;
}

export function deleteUnit(id: number): void {
  const db = getDb();
  db.delete(itemUnits).where(eq(itemUnits.id, id)).run();
}

export function listItems(companyId: number, godownId?: number | null): Item[] {
  const db = getDb();
  const all = db
    .select()
    .from(items)
    .where(eq(items.companyId, companyId))
    .orderBy(items.name)
    .all() as Item[];

  if (!godownId) return all;

  const godownRows = db
    .select()
    .from(itemGodownStock)
    .where(and(eq(itemGodownStock.companyId, companyId), eq(itemGodownStock.godownId, godownId)))
    .all();
  const gMap = new Map(godownRows.map((r) => [r.itemId, r.qty]));
  return all.map((it) => ({
    ...it,
    godownStockQty: gMap.get(it.id) ?? 0
  }));
}

export function upsertItem(input: Partial<Item> & { companyId: number; name: string }): Item {
  const db = getDb();
  const godownList = listGodowns(input.companyId);
  const defaultGodownId =
    input.godownId ?? godownList.find((g) => g.isDefault)?.id ?? godownList[0]?.id ?? null;

  if (input.id) {
    db.update(items)
      .set({
        name: input.name,
        type: input.type ?? 'PRODUCT',
        sku: input.sku ?? '',
        barcode: input.barcode ?? '',
        hsnSac: input.hsnSac ?? '',
        category: input.category ?? 'General',
        baseUnit: input.baseUnit ?? 'PCS',
        secondaryUnit: input.secondaryUnit ?? '',
        conversionRate: input.conversionRate ?? 1,
        salePrice: input.salePrice ?? 0,
        wholesalePrice: input.wholesalePrice ?? 0,
        minWholesaleQty: input.minWholesaleQty ?? 1,
        purchasePrice: input.purchasePrice ?? 0,
        mrp: input.mrp ?? 0,
        mrpDiscountSalePct: input.mrpDiscountSalePct ?? 0,
        mrpDiscountWholesalePct: input.mrpDiscountWholesalePct ?? 0,
        saleDiscountValue: input.saleDiscountValue ?? 0,
        saleDiscountType: input.saleDiscountType ?? 'PERCENT',
        taxRate: input.taxRate ?? 18,
        cessRate: input.cessRate ?? 0,
        taxInclusive: input.taxInclusive ?? false,
        stockQty: input.stockQty ?? 0,
        minStockAlert: input.minStockAlert ?? 5,
        batchNo: input.batchNo ?? '',
        expiryDate: input.expiryDate ?? '',
        mfgDate: input.mfgDate ?? '',
        size: input.size ?? '',
        modelNo: input.modelNo ?? '',
        serialNo: input.serialNo ?? '',
        locationShelf: input.locationShelf ?? '',
        openingStockDate: input.openingStockDate ?? '',
        godownId: defaultGodownId,
        imageDataUrl: input.imageDataUrl ?? '',
        onlineStoreEnabled: input.onlineStoreEnabled ?? false,
        onlineStoreDescription: input.onlineStoreDescription ?? ''
      })
      .where(eq(items.id, input.id))
      .run();

    if (input.category) createCategory(input.companyId, input.category);
    logAudit(input.companyId, 'Admin', 'UPDATE', 'ITEM', input.name);
    return db.select().from(items).where(eq(items.id, input.id)).get() as Item;
  }

  const [created] = db
    .insert(items)
    .values({
      companyId: input.companyId,
      name: input.name,
      type: input.type ?? 'PRODUCT',
      sku: input.sku ?? '',
      barcode: input.barcode ?? '',
      hsnSac: input.hsnSac ?? '',
      category: input.category ?? 'General',
      baseUnit: input.baseUnit ?? 'PCS',
      secondaryUnit: input.secondaryUnit ?? '',
      conversionRate: input.conversionRate ?? 1,
      salePrice: input.salePrice ?? 0,
      wholesalePrice: input.wholesalePrice ?? 0,
      minWholesaleQty: input.minWholesaleQty ?? 1,
      purchasePrice: input.purchasePrice ?? 0,
      mrp: input.mrp ?? 0,
      mrpDiscountSalePct: input.mrpDiscountSalePct ?? 0,
      mrpDiscountWholesalePct: input.mrpDiscountWholesalePct ?? 0,
      saleDiscountValue: input.saleDiscountValue ?? 0,
      saleDiscountType: input.saleDiscountType ?? 'PERCENT',
      taxRate: input.taxRate ?? 18,
      cessRate: input.cessRate ?? 0,
      taxInclusive: input.taxInclusive ?? false,
      stockQty: input.stockQty ?? 0,
      minStockAlert: input.minStockAlert ?? 5,
      batchNo: input.batchNo ?? '',
      expiryDate: input.expiryDate ?? '',
      mfgDate: input.mfgDate ?? '',
      size: input.size ?? '',
      modelNo: input.modelNo ?? '',
      serialNo: input.serialNo ?? '',
      locationShelf: input.locationShelf ?? '',
      openingStockDate: input.openingStockDate ?? todayStr(),
      godownId: defaultGodownId,
      imageDataUrl: input.imageDataUrl ?? '',
      onlineStoreEnabled: input.onlineStoreEnabled ?? false,
      onlineStoreDescription: input.onlineStoreDescription ?? '',
      createdAt: nowIso()
    })
    .returning()
    .all();

  if (defaultGodownId) {
    db.insert(itemGodownStock)
      .values({
        companyId: input.companyId,
        itemId: created.id,
        godownId: defaultGodownId,
        qty: created.stockQty
      })
      .run();
  }
  if (input.category) createCategory(input.companyId, input.category);
  logAudit(input.companyId, 'Admin', 'CREATE', 'ITEM', created.name);
  return created as Item;
}

export function bulkUpdateItems(
  updates: Array<{
    id: number;
    salePrice?: number;
    purchasePrice?: number;
    mrp?: number;
    wholesalePrice?: number;
    minStockAlert?: number;
    taxRate?: number;
    category?: string;
    hsnSac?: string;
  }>
): number {
  const sqlite = getRawSqlite();
  const tx = sqlite.transaction(() => {
    const db = getDb();
    for (const u of updates) {
      const existing = db.select().from(items).where(eq(items.id, u.id)).get();
      if (!existing) continue;
      db.update(items)
        .set({
          salePrice: u.salePrice ?? existing.salePrice,
          purchasePrice: u.purchasePrice ?? existing.purchasePrice,
          mrp: u.mrp ?? existing.mrp,
          wholesalePrice: u.wholesalePrice ?? existing.wholesalePrice,
          minStockAlert: u.minStockAlert ?? existing.minStockAlert,
          taxRate: u.taxRate ?? existing.taxRate,
          category: u.category ?? existing.category,
          hsnSac: u.hsnSac ?? existing.hsnSac
        })
        .where(eq(items.id, u.id))
        .run();
    }
  });
  tx();
  return updates.length;
}

export function deleteItem(id: number, deletedBy = 'Owner'): void {
  const db = getDb();
  const linked = db.select({ id: voucherItems.id }).from(voucherItems).where(eq(voucherItems.itemId, id)).get();
  if (linked) {
    throw new Error('Cannot delete item with existing transactions. Delete those vouchers first.');
  }
  const row = db.select().from(items).where(eq(items.id, id)).get();
  if (row) {
    db.insert(recycleBin)
      .values({
        companyId: row.companyId,
        entityType: 'ITEM',
        entityId: row.id,
        displayName: row.name,
        payloadJson: JSON.stringify(row),
        deletedBy,
        deletedAt: nowIso()
      })
      .run();
    db.delete(items).where(eq(items.id, id)).run();
    logAudit(row.companyId, deletedBy, 'DELETE', 'ITEM', row.name);
  }
}

function updateGodownStockRow(companyId: number, itemId: number, godownId: number, delta: number) {
  const db = getDb();
  const row = db
    .select()
    .from(itemGodownStock)
    .where(and(eq(itemGodownStock.itemId, itemId), eq(itemGodownStock.godownId, godownId)))
    .get();
  if (row) {
    db.update(itemGodownStock)
      .set({ qty: sql`${itemGodownStock.qty} + ${delta}` })
      .where(eq(itemGodownStock.id, row.id))
      .run();
  } else {
    db.insert(itemGodownStock)
      .values({ companyId, itemId, godownId, qty: delta })
      .run();
  }
}

export function adjustItemStock(
  itemId: number,
  deltaQty: number,
  options?: {
    adjustmentType?: 'ADD' | 'REDUCE' | 'TRANSFER';
    godownId?: number | null;
    targetGodownId?: number | null;
    pricePerUnit?: number;
    date?: string;
    notes?: string;
  }
): Item {
  const db = getDb();
  const item = db.select().from(items).where(eq(items.id, itemId)).get();
  if (!item) throw new Error('Item not found');

  const godownList = listGodowns(item.companyId);
  const srcGodownId =
    options?.godownId ?? item.godownId ?? godownList.find((g) => g.isDefault)?.id ?? godownList[0]?.id ?? null;
  const srcGodownName = godownList.find((g) => g.id === srcGodownId)?.name ?? 'Main Godown';
  const adjType = options?.adjustmentType ?? (deltaQty >= 0 ? 'ADD' : 'REDUCE');

  if (adjType === 'TRANSFER' && options?.targetGodownId && srcGodownId) {
    const absQty = Math.abs(deltaQty);
    updateGodownStockRow(item.companyId, itemId, srcGodownId, -absQty);
    updateGodownStockRow(item.companyId, itemId, options.targetGodownId, absQty);
    const destName = godownList.find((g) => g.id === options.targetGodownId)?.name ?? 'Target';
    db.insert(stockAdjustments)
      .values({
        companyId: item.companyId,
        itemId,
        godownId: srcGodownId,
        godownName: `${srcGodownName} → ${destName}`,
        adjustmentType: 'TRANSFER',
        qty: absQty,
        pricePerUnit: options?.pricePerUnit ?? item.purchasePrice,
        date: options?.date ?? todayStr(),
        notes: options?.notes ?? 'Godown stock transfer',
        createdAt: nowIso()
      })
      .run();
  } else {
    const signedDelta = adjType === 'REDUCE' ? -Math.abs(deltaQty) : Math.abs(deltaQty);
    db.update(items)
      .set({ stockQty: sql`${items.stockQty} + ${signedDelta}` })
      .where(eq(items.id, itemId))
      .run();
    if (srcGodownId) {
      updateGodownStockRow(item.companyId, itemId, srcGodownId, signedDelta);
    }
    db.insert(stockAdjustments)
      .values({
        companyId: item.companyId,
        itemId,
        godownId: srcGodownId,
        godownName: srcGodownName,
        adjustmentType: adjType,
        qty: Math.abs(deltaQty),
        pricePerUnit: options?.pricePerUnit ?? item.purchasePrice,
        date: options?.date ?? todayStr(),
        notes: options?.notes ?? '',
        createdAt: nowIso()
      })
      .run();
  }

  return db.select().from(items).where(eq(items.id, itemId)).get() as Item;
}

export function getItemTransactions(companyId: number, itemId: number): ItemTransactionRow[] {
  const db = getDb();
  const rows: ItemTransactionRow[] = [];

  const vLines = db
    .select()
    .from(voucherItems)
    .where(eq(voucherItems.itemId, itemId))
    .all();
  for (const line of vLines) {
    const v = db.select().from(vouchers).where(eq(vouchers.id, line.voucherId)).get();
    if (!v || v.companyId !== companyId) continue;
    rows.push({
      id: `v-${v.id}-${line.id}`,
      type: `${v.voucherType.replace(/_/g, ' ')} (${v.godownName || 'Main Godown'})`,
      invoiceNo: v.voucherNo,
      name: v.partyName,
      date: v.voucherDate,
      qty: line.qty,
      pricePerUnit: line.rate,
      status: v.status,
      voucherId: v.id
    });
  }

  const adjs = db
    .select()
    .from(stockAdjustments)
    .where(and(eq(stockAdjustments.companyId, companyId), eq(stockAdjustments.itemId, itemId)))
    .all();
  for (const a of adjs) {
    rows.push({
      id: `adj-${a.id}`,
      type:
        a.adjustmentType === 'ADD'
          ? `Add Adjustment (${a.godownName})`
          : a.adjustmentType === 'REDUCE'
            ? `Reduce Adjustment (${a.godownName})`
            : `Transfer (${a.godownName})`,
      invoiceNo: `ADJ-${a.id}`,
      name: a.notes || 'Stock Adjustment',
      date: a.date,
      qty: a.adjustmentType === 'REDUCE' ? -a.qty : a.qty,
      pricePerUnit: a.pricePerUnit,
      status: 'COMPLETED'
    });
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export function getItemLastPrices(companyId: number, itemId: number, mode: 'SALE' | 'PURCHASE') {
  const db = getDb();
  const targetTypes =
    mode === 'PURCHASE' ? ['PURCHASE_BILL'] : ['SALE_INVOICE', 'POS_BILL', 'BILL_OF_SUPPLY'];
  const all = db
    .select()
    .from(voucherItems)
    .where(eq(voucherItems.itemId, itemId))
    .orderBy(desc(voucherItems.id))
    .all();
  const out: Array<{ date: string; voucherNo: string; partyName: string; rate: number; qty: number }> = [];
  for (const line of all) {
    const v = db.select().from(vouchers).where(eq(vouchers.id, line.voucherId)).get();
    if (!v || v.companyId !== companyId || !targetTypes.includes(v.voucherType)) continue;
    out.push({
      date: v.voucherDate,
      voucherNo: v.voucherNo,
      partyName: v.partyName,
      rate: line.rate,
      qty: line.qty
    });
    if (out.length >= 5) break;
  }
  return out;
}

// ---------------- VOUCHERS ----------------

function generateVoucherNo(
  companyId: number,
  prefix: string,
  settings: FirmSettings,
  voucherType: VoucherType
): string {
  const db = getDb();
  const typeTag: Record<VoucherType, string> = {
    SALE_INVOICE: settings.prefixes.sale || prefix,
    BILL_OF_SUPPLY: 'BOS-',
    POS_BILL: 'POS-',
    ESTIMATE: settings.prefixes.estimate || 'EST-',
    PROFORMA: 'PRO-',
    DELIVERY_CHALLAN: settings.prefixes.challan || 'DC-',
    SALE_ORDER: settings.prefixes.so || 'SO-',
    SALE_RETURN: settings.prefixes.creditNote || 'CN-',
    PAYMENT_IN: 'RCP-',
    PURCHASE_BILL: settings.prefixes.purchase || 'PUR-',
    PURCHASE_ORDER: settings.prefixes.po || 'PO-',
    PURCHASE_RETURN: 'DN-',
    PAYMENT_OUT: 'PAY-'
  };
  const existing = db
    .select({ id: vouchers.id })
    .from(vouchers)
    .where(and(eq(vouchers.companyId, companyId), eq(vouchers.voucherType, voucherType)))
    .all();
  const seq = String(existing.length + 1).padStart(4, '0');
  const tag = typeTag[voucherType];
  return tag.endsWith('-') || tag.endsWith('/') ? `${tag}${seq}` : `${tag}-${seq}`;
}

export function createVoucher(input: CreateVoucherInput, createdBy = 'Admin'): Voucher {
  const sqlite = getRawSqlite();
  let createdVoucherId = 0;

  const tx = sqlite.transaction(() => {
    const db = getDb();
    const rawComp = db.select().from(companies).where(eq(companies.id, input.companyId)).get();
    if (!rawComp) throw new Error('Company not found');
    const company = hydrateCompany(rawComp);
    const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;

    const deductTypes: VoucherType[] = [
      'SALE_INVOICE',
      'BILL_OF_SUPPLY',
      'POS_BILL',
      'DELIVERY_CHALLAN',
      'PURCHASE_RETURN'
    ];
    const addTypes: VoucherType[] = ['PURCHASE_BILL', 'SALE_RETURN'];

    // Check Stop Sale on Negative Stock if enabled
    if (settings.stopSaleOnNegativeStock && deductTypes.includes(input.voucherType)) {
      for (const line of input.items) {
        if (!line.itemId) continue;
        const dbItem = db.select().from(items).where(eq(items.id, line.itemId)).get();
        if (dbItem && dbItem.type === 'PRODUCT' && dbItem.stockQty - line.qty < 0) {
          throw new Error(
            `Insufficient stock for "${dbItem.name}" (Available: ${dbItem.stockQty} ${dbItem.baseUnit}, Requested: ${line.qty})`
          );
        }
      }
    }

    const isTaxExempt =
      input.voucherType === 'BILL_OF_SUPPLY' || !settings.enableGst || settings.compositeScheme;
    const isPaymentOnly =
      input.voucherType === 'PAYMENT_IN' || input.voucherType === 'PAYMENT_OUT';

    const autoRound =
      input.roundOffEnabled !== undefined
        ? input.roundOffEnabled
          ? settings.roundOffNearest || 1
          : 0
        : settings.roundOffEnabled
          ? settings.roundOffNearest || 1
          : 0;

    const totals = isPaymentOnly
      ? {
          items: [],
          subtotal: input.paidAmount,
          totalDiscount: 0,
          invoiceDiscountApplied: 0,
          totalCgst: 0,
          totalSgst: 0,
          totalIgst: 0,
          totalCess: 0,
          roundOff: 0,
          grandTotal: input.paidAmount,
          youSaved: 0
        }
      : calculateVoucherTotals(
          input.items,
          company.stateCode,
          input.placeOfSupplyCode || company.stateCode,
          isTaxExempt,
          input.roundOff ?? 0,
          input.invoiceDiscountPercent ?? 0,
          input.invoiceDiscountAmount ?? 0,
          input.roundOff !== undefined && input.roundOff !== 0 ? 0 : autoRound
        );

    const voucherNo =
      input.voucherNo?.trim() ||
      generateVoucherNo(input.companyId, company.invoicePrefix, settings, input.voucherType);

    const grandTotal = totals.grandTotal;
    const paidAmount = isPaymentOnly ? grandTotal : Math.min(input.paidAmount ?? 0, grandTotal);
    const balanceDue = round2(Math.max(0, grandTotal - paidAmount));

    const status =
      input.voucherType === 'ESTIMATE' ||
      input.voucherType === 'PROFORMA' ||
      input.voucherType === 'SALE_ORDER' ||
      input.voucherType === 'PURCHASE_ORDER'
        ? 'DRAFT'
        : balanceDue <= 0.01
          ? 'PAID'
          : paidAmount > 0
            ? 'PARTIAL'
            : 'UNPAID';

    const godownList = listGodowns(input.companyId);
    const activeGodownId =
      input.godownId ?? godownList.find((g) => g.isDefault)?.id ?? godownList[0]?.id ?? null;
    const activeGodownName =
      input.godownName || godownList.find((g) => g.id === activeGodownId)?.name || 'Main Godown';

    const [v] = db
      .insert(vouchers)
      .values({
        companyId: input.companyId,
        voucherType: input.voucherType,
        voucherNo,
        voucherDate: input.voucherDate || todayStr(),
        invoiceTime: input.invoiceTime || new Date().toTimeString().slice(0, 5),
        dueDate: input.dueDate ?? '',
        partyId: input.partyId ?? null,
        partyName: input.partyName || 'Cash Customer',
        partyPhone: input.partyPhone ?? '',
        partyGstin: (input.partyGstin ?? '').toUpperCase(),
        billingAddress: input.billingAddress ?? '',
        shippingAddress: input.shippingAddress ?? '',
        placeOfSupplyCode: input.placeOfSupplyCode || company.stateCode,
        godownId: activeGodownId,
        godownName: activeGodownName,
        salesmanId: input.salesmanId ?? null,
        salesmanName: input.salesmanName ?? '',
        paymentMode: input.paymentMode || 'CASH',
        subtotal: totals.subtotal,
        totalDiscount: totals.totalDiscount,
        invoiceDiscountPercent: input.invoiceDiscountPercent ?? 0,
        invoiceDiscountAmount: totals.invoiceDiscountApplied ?? input.invoiceDiscountAmount ?? 0,
        totalCgst: totals.totalCgst,
        totalSgst: totals.totalSgst,
        totalIgst: totals.totalIgst,
        totalCess: totals.totalCess,
        roundOff: totals.roundOff,
        grandTotal,
        paidAmount,
        cashAmount: input.paymentMode === 'CASH' ? paidAmount : (input.cashAmount ?? 0),
        upiAmount: input.paymentMode === 'UPI' ? paidAmount : (input.upiAmount ?? 0),
        cardAmount: input.paymentMode === 'CARD' ? paidAmount : (input.cardAmount ?? 0),
        bankAmount: input.paymentMode === 'BANK' ? paidAmount : (input.bankAmount ?? 0),
        balanceDue,
        status,
        notes: input.notes ?? '',
        termsAndConditions: input.termsAndConditions ?? settings.defaultTerms ?? '',
        referenceNo: input.referenceNo ?? '',
        convertedFromId: input.convertedFromId ?? null,
        customColumnsJson: JSON.stringify(input.customColumns ?? []),
        attachmentsJson: JSON.stringify(input.attachments ?? []),
        createdBy,
        createdAt: nowIso()
      })
      .returning()
      .all();

    createdVoucherId = v.id;

    for (const line of totals.items) {
      db.insert(voucherItems)
        .values({
          voucherId: v.id,
          itemId: line.itemId ?? null,
          itemName: line.itemName,
          hsnSac: line.hsnSac,
          unit: line.unit,
          qty: line.qty,
          freeQty: line.freeQty ?? 0,
          mrp: line.mrp ?? 0,
          rate: line.rate,
          discountPercent: line.discountPercent,
          discountAmount: line.discountAmount,
          taxRate: line.taxRate,
          cessRate: line.cessRate,
          taxInclusive: line.taxInclusive,
          taxableAmount: line.taxableAmount,
          cgstAmount: line.cgstAmount,
          sgstAmount: line.sgstAmount,
          igstAmount: line.igstAmount,
          cessAmount: line.cessAmount,
          lineTotal: line.lineTotal,
          batchNo: line.batchNo ?? '',
          expiryDate: line.expiryDate ?? '',
          mfgDate: line.mfgDate ?? '',
          size: line.size ?? '',
          modelNo: line.modelNo ?? '',
          serialNo: line.serialNo ?? '',
          description: line.description ?? '',
          customValuesJson: JSON.stringify(line.customValues ?? {})
        })
        .run();

      if (line.itemId) {
        const totalQtyMoved = (line.qty || 0) + (line.freeQty || 0);
        if (deductTypes.includes(input.voucherType)) {
          db.update(items)
            .set({ stockQty: sql`${items.stockQty} - ${totalQtyMoved}` })
            .where(eq(items.id, line.itemId))
            .run();
          if (activeGodownId) {
            updateGodownStockRow(input.companyId, line.itemId, activeGodownId, -totalQtyMoved);
          }
        } else if (addTypes.includes(input.voucherType)) {
          db.update(items)
            .set({ stockQty: sql`${items.stockQty} + ${totalQtyMoved}` })
            .where(eq(items.id, line.itemId))
            .run();
          if (activeGodownId) {
            updateGodownStockRow(input.companyId, line.itemId, activeGodownId, totalQtyMoved);
          }
        }
      }
    }

    const salePosting: VoucherType[] = ['SALE_INVOICE', 'BILL_OF_SUPPLY', 'POS_BILL'];
    const purchasePosting: VoucherType[] = ['PURCHASE_BILL'];

    if (input.partyId) {
      if (salePosting.includes(input.voucherType)) {
        db.update(parties)
          .set({ currentBalance: sql`${parties.currentBalance} + ${balanceDue}` })
          .where(eq(parties.id, input.partyId))
          .run();
        // Auto-award 1 loyalty point per ₹100 on paid sales
        const pts = Math.floor(grandTotal / 100);
        if (pts > 0) {
          db.update(parties)
            .set({ loyaltyPoints: sql`${parties.loyaltyPoints} + ${pts}` })
            .where(eq(parties.id, input.partyId))
            .run();
        }
      } else if (purchasePosting.includes(input.voucherType)) {
        db.update(parties)
          .set({ currentBalance: sql`${parties.currentBalance} - ${balanceDue}` })
          .where(eq(parties.id, input.partyId))
          .run();
      } else if (input.voucherType === 'PAYMENT_IN' || input.voucherType === 'SALE_RETURN') {
        db.update(parties)
          .set({ currentBalance: sql`${parties.currentBalance} - ${grandTotal}` })
          .where(eq(parties.id, input.partyId))
          .run();
      } else if (input.voucherType === 'PAYMENT_OUT' || input.voucherType === 'PURCHASE_RETURN') {
        db.update(parties)
          .set({ currentBalance: sql`${parties.currentBalance} + ${grandTotal}` })
          .where(eq(parties.id, input.partyId))
          .run();
      }
    }

    if (salePosting.includes(input.voucherType)) {
      db.insert(ledgerEntries)
        .values([
          {
            companyId: input.companyId,
            entryDate: v.voucherDate,
            accountName: input.partyName || 'Accounts Receivable',
            partyId: input.partyId ?? null,
            voucherId: v.id,
            debit: grandTotal,
            credit: 0,
            narration: `${v.voucherType} ${v.voucherNo}`,
            createdAt: nowIso()
          },
          {
            companyId: input.companyId,
            entryDate: v.voucherDate,
            accountName: 'Sales Account',
            partyId: null,
            voucherId: v.id,
            debit: 0,
            credit: totals.subtotal,
            narration: `${v.voucherType} ${v.voucherNo}`,
            createdAt: nowIso()
          }
        ])
        .run();
    } else if (purchasePosting.includes(input.voucherType)) {
      db.insert(ledgerEntries)
        .values([
          {
            companyId: input.companyId,
            entryDate: v.voucherDate,
            accountName: 'Purchase Account',
            partyId: null,
            voucherId: v.id,
            debit: totals.subtotal,
            credit: 0,
            narration: `${v.voucherType} ${v.voucherNo}`,
            createdAt: nowIso()
          },
          {
            companyId: input.companyId,
            entryDate: v.voucherDate,
            accountName: input.partyName || 'Accounts Payable',
            partyId: input.partyId ?? null,
            voucherId: v.id,
            debit: 0,
            credit: grandTotal,
            narration: `${v.voucherType} ${v.voucherNo}`,
            createdAt: nowIso()
          }
        ])
        .run();
    }

    const openDrawer = db
      .select()
      .from(cashDrawerSessions)
      .where(
        and(eq(cashDrawerSessions.companyId, input.companyId), eq(cashDrawerSessions.status, 'OPEN'))
      )
      .get();

    if (openDrawer && v.cashAmount > 0) {
      if (salePosting.includes(input.voucherType) || input.voucherType === 'PAYMENT_IN') {
        db.update(cashDrawerSessions)
          .set({
            cashSales: sql`${cashDrawerSessions.cashSales} + ${v.cashAmount}`,
            expectedCash: sql`${cashDrawerSessions.expectedCash} + ${v.cashAmount}`
          })
          .where(eq(cashDrawerSessions.id, openDrawer.id))
          .run();
      } else if (purchasePosting.includes(input.voucherType) || input.voucherType === 'PAYMENT_OUT') {
        db.update(cashDrawerSessions)
          .set({
            cashExpenses: sql`${cashDrawerSessions.cashExpenses} + ${v.cashAmount}`,
            expectedCash: sql`${cashDrawerSessions.expectedCash} - ${v.cashAmount}`
          })
          .where(eq(cashDrawerSessions.id, openDrawer.id))
          .run();
      }
    }

    if (input.convertedFromId) {
      db.update(vouchers)
        .set({ status: 'CONVERTED' })
        .where(eq(vouchers.id, input.convertedFromId))
        .run();
    }

    logAudit(input.companyId, createdBy, 'CREATE', 'VOUCHER', `${v.voucherType} ${v.voucherNo}`, `₹${grandTotal}`);
  });

  tx();
  return getVoucherById(createdVoucherId)!;
}

function mapVoucherRow(
  r: typeof vouchers.$inferSelect,
  lineRows: Array<typeof voucherItems.$inferSelect>
): Voucher {
  const today = todayStr();
  let effectiveStatus = r.status as Voucher['status'];
  if (
    (effectiveStatus === 'UNPAID' || effectiveStatus === 'PARTIAL') &&
    r.dueDate &&
    r.dueDate < today
  ) {
    effectiveStatus = 'OVERDUE';
  }
  return {
    ...(r as unknown as Voucher),
    status: effectiveStatus,
    customColumns: (() => {
      try {
        return JSON.parse(r.customColumnsJson || '[]');
      } catch {
        return [];
      }
    })(),
    attachments: (() => {
      try {
        return JSON.parse(r.attachmentsJson || '[]');
      } catch {
        return [];
      }
    })(),
    items: lineRows.map((l) => ({
      ...(l as unknown as Voucher['items'][number]),
      customValues: (() => {
        try {
          return JSON.parse(l.customValuesJson || '{}');
        } catch {
          return {};
        }
      })()
    }))
  };
}

export function getVoucherById(id: number): Voucher | null {
  const db = getDb();
  const v = db.select().from(vouchers).where(eq(vouchers.id, id)).get();
  if (!v) return null;
  const lineItems = db.select().from(voucherItems).where(eq(voucherItems.voucherId, id)).all();
  return mapVoucherRow(v, lineItems);
}

export function listVouchers(
  companyId: number,
  voucherType?: VoucherType,
  includeItems = true
): Voucher[] {
  const db = getDb();
  const rows = voucherType
    ? db
        .select()
        .from(vouchers)
        .where(and(eq(vouchers.companyId, companyId), eq(vouchers.voucherType, voucherType)))
        .orderBy(desc(vouchers.id))
        .all()
    : db
        .select()
        .from(vouchers)
        .where(eq(vouchers.companyId, companyId))
        .orderBy(desc(vouchers.id))
        .all();

  if (!includeItems || rows.length === 0) {
    return rows.map((r) => mapVoucherRow(r, []));
  }

  const linesByVoucher = new Map<number, Array<typeof voucherItems.$inferSelect>>();
  for (let i = 0; i < rows.length; i += 500) {
    const chunkIds = rows.slice(i, i + 500).map((r) => r.id);
    const chunkLines = db
      .select()
      .from(voucherItems)
      .where(inArray(voucherItems.voucherId, chunkIds))
      .all();
    for (const l of chunkLines) {
      const arr = linesByVoucher.get(l.voucherId);
      if (arr) arr.push(l);
      else linesByVoucher.set(l.voucherId, [l]);
    }
  }

  return rows.map((r) => mapVoucherRow(r, linesByVoucher.get(r.id) ?? []));
}

function reverseVoucherEffects(db: ReturnType<typeof getDb>, v: Voucher): void {
  const saleStockOut = ['SALE_INVOICE', 'POS_BILL', 'BILL_OF_SUPPLY', 'DELIVERY_CHALLAN', 'PURCHASE_RETURN'];
  const purchaseStockIn = ['PURCHASE_BILL', 'SALE_RETURN'];
  const stockDeltaSign = saleStockOut.includes(v.voucherType)
    ? 1
    : purchaseStockIn.includes(v.voucherType)
      ? -1
      : 0;

  if (stockDeltaSign !== 0) {
    for (const line of v.items) {
      if (!line.itemId) continue;
      const itemRow = db.select().from(items).where(eq(items.id, line.itemId)).get();
      if (!itemRow || itemRow.type !== 'PRODUCT') continue;
      const delta = round2(line.qty * stockDeltaSign);
      db.update(items)
        .set({ stockQty: sql`${items.stockQty} + ${delta}` })
        .where(eq(items.id, line.itemId))
        .run();
      if (v.godownId) {
        updateGodownStockRow(v.companyId, line.itemId, v.godownId, delta);
      }
    }
  }

  if (v.partyId) {
    const salePosting = ['SALE_INVOICE', 'POS_BILL', 'BILL_OF_SUPPLY'];
    const purchasePosting = ['PURCHASE_BILL'];
    if (salePosting.includes(v.voucherType)) {
      db.update(parties)
        .set({ currentBalance: sql`${parties.currentBalance} - ${v.balanceDue}` })
        .where(eq(parties.id, v.partyId))
        .run();
    } else if (purchasePosting.includes(v.voucherType)) {
      db.update(parties)
        .set({ currentBalance: sql`${parties.currentBalance} + ${v.balanceDue}` })
        .where(eq(parties.id, v.partyId))
        .run();
    } else if (v.voucherType === 'PAYMENT_IN' || v.voucherType === 'SALE_RETURN') {
      db.update(parties)
        .set({ currentBalance: sql`${parties.currentBalance} + ${v.grandTotal}` })
        .where(eq(parties.id, v.partyId))
        .run();
    } else if (v.voucherType === 'PAYMENT_OUT' || v.voucherType === 'PURCHASE_RETURN') {
      db.update(parties)
        .set({ currentBalance: sql`${parties.currentBalance} - ${v.grandTotal}` })
        .where(eq(parties.id, v.partyId))
        .run();
    }
  }
}

export function deleteVoucher(id: number, deletedBy = 'Owner'): void {
  const db = getDb();
  const v = getVoucherById(id);
  if (!v) return;
  const raw = getRawSqlite();
  raw.exec('BEGIN IMMEDIATE');
  try {
    reverseVoucherEffects(db, v);
    db.insert(recycleBin)
      .values({
        companyId: v.companyId,
        entityType: 'VOUCHER',
        entityId: v.id,
        displayName: `${v.voucherNo} (${v.partyName})`,
        payloadJson: JSON.stringify(v),
        deletedBy,
        deletedAt: nowIso()
      })
      .run();
    db.delete(ledgerEntries).where(eq(ledgerEntries.voucherId, id)).run();
    db.delete(vouchers).where(eq(vouchers.id, id)).run();
    raw.exec('COMMIT');
  } catch (err) {
    raw.exec('ROLLBACK');
    throw err;
  }
  logAudit(v.companyId, deletedBy, 'DELETE', 'VOUCHER', v.voucherNo);
}

export function markVoucherPaid(
  id: number,
  paidAmount?: number,
  paymentMode?: Voucher['paymentMode']
): Voucher {
  const db = getDb();
  const v = getVoucherById(id);
  if (!v) throw new Error('Voucher not found');
  const nextPaid = round2(paidAmount ?? v.grandTotal);
  const nextBalance = round2(Math.max(0, v.grandTotal - nextPaid));
  const deltaPaid = round2(nextPaid - v.paidAmount);
  const nextStatus =
    nextBalance <= 0.01 ? 'PAID' : nextPaid > 0 ? 'PARTIAL' : 'UNPAID';

  db.update(vouchers)
    .set({
      paidAmount: nextPaid,
      balanceDue: nextBalance,
      paymentMode: paymentMode ?? v.paymentMode,
      status: nextStatus
    })
    .where(eq(vouchers.id, id))
    .run();

  if (v.partyId && deltaPaid !== 0) {
    const salePosting = ['SALE_INVOICE', 'POS_BILL', 'BILL_OF_SUPPLY'];
    const purchasePosting = ['PURCHASE_BILL'];
    if (salePosting.includes(v.voucherType)) {
      db.update(parties)
        .set({ currentBalance: sql`${parties.currentBalance} - ${deltaPaid}` })
        .where(eq(parties.id, v.partyId))
        .run();
    } else if (purchasePosting.includes(v.voucherType)) {
      db.update(parties)
        .set({ currentBalance: sql`${parties.currentBalance} + ${deltaPaid}` })
        .where(eq(parties.id, v.partyId))
        .run();
    }
  }
  logAudit(v.companyId, 'Owner', 'UPDATE', 'VOUCHER', v.voucherNo, `Marked ${nextStatus}`);
  return getVoucherById(id)!;
}

export function updateVoucher(
  id: number,
  input: CreateVoucherInput,
  updatedBy = 'Owner'
): Voucher {
  const existing = getVoucherById(id);
  if (!existing) throw new Error('Voucher not found');
  deleteVoucher(id, updatedBy);
  return createVoucher(
    {
      ...input,
      voucherNo: input.voucherNo || existing.voucherNo
    },
    updatedBy
  );
}

// ---------------- EXPENSES & CASH DRAWER ----------------

export function listExpenses(companyId: number): Expense[] {
  const db = getDb();
  return db
    .select()
    .from(expenses)
    .where(eq(expenses.companyId, companyId))
    .orderBy(desc(expenses.id))
    .all() as Expense[];
}

export function createExpense(
  input: Omit<Expense, 'id' | 'expenseNo' | 'gstAmount' | 'totalAmount' | 'createdAt'>
): Expense {
  const db = getDb();
  const existing = db
    .select({ id: expenses.id })
    .from(expenses)
    .where(eq(expenses.companyId, input.companyId))
    .all();
  const expenseNo = `EXP-${String(existing.length + 1).padStart(4, '0')}`;
  const gstAmount = round2((input.amount * (input.gstRate || 0)) / 100);
  const totalAmount = round2(input.amount + gstAmount);

  const [created] = db
    .insert(expenses)
    .values({
      companyId: input.companyId,
      expenseNo,
      expenseDate: input.expenseDate || todayStr(),
      category: input.category,
      partyName: input.partyName || '',
      partyGstin: (input.partyGstin || '').toUpperCase(),
      paymentMode: input.paymentMode || 'CASH',
      amount: input.amount,
      gstRate: input.gstRate || 0,
      gstAmount,
      totalAmount,
      isItcEligible: input.isItcEligible,
      notes: input.notes || '',
      createdAt: nowIso()
    })
    .returning()
    .all();

  if (input.paymentMode === 'CASH') {
    const openDrawer = db
      .select()
      .from(cashDrawerSessions)
      .where(
        and(eq(cashDrawerSessions.companyId, input.companyId), eq(cashDrawerSessions.status, 'OPEN'))
      )
      .get();
    if (openDrawer) {
      db.update(cashDrawerSessions)
        .set({
          cashExpenses: sql`${cashDrawerSessions.cashExpenses} + ${totalAmount}`,
          expectedCash: sql`${cashDrawerSessions.expectedCash} - ${totalAmount}`
        })
        .where(eq(cashDrawerSessions.id, openDrawer.id))
        .run();
    }
  }
  return created as Expense;
}

export function updateExpense(
  id: number,
  input: Partial<Omit<Expense, 'id' | 'companyId' | 'expenseNo' | 'createdAt'>>
): Expense {
  const db = getDb();
  const existing = db.select().from(expenses).where(eq(expenses.id, id)).get();
  if (!existing) throw new Error('Expense not found');
  const amount = round2(input.amount ?? existing.amount);
  const gstRate = input.gstRate ?? existing.gstRate;
  const gstAmount = round2((amount * gstRate) / 100);
  const totalAmount = round2(amount + gstAmount);
  db.update(expenses)
    .set({
      expenseDate: input.expenseDate ?? existing.expenseDate,
      category: input.category ?? existing.category,
      partyName: input.partyName ?? existing.partyName,
      partyGstin: input.partyGstin ?? existing.partyGstin,
      paymentMode: input.paymentMode ?? existing.paymentMode,
      amount,
      gstRate,
      gstAmount,
      totalAmount,
      isItcEligible: input.isItcEligible ?? existing.isItcEligible,
      notes: input.notes ?? existing.notes
    })
    .where(eq(expenses.id, id))
    .run();
  return db.select().from(expenses).where(eq(expenses.id, id)).get() as Expense;
}

export function deleteExpense(id: number): void {
  const db = getDb();
  const row = db.select().from(expenses).where(eq(expenses.id, id)).get();
  if (row) {
    db.insert(recycleBin)
      .values({
        companyId: row.companyId,
        entityType: 'EXPENSE',
        entityId: row.id,
        displayName: `${row.expenseNo} - ${row.category}`,
        payloadJson: JSON.stringify(row),
        deletedBy: 'Owner',
        deletedAt: nowIso()
      })
      .run();
    db.delete(expenses).where(eq(expenses.id, id)).run();
  }
}

export function getDrawerSessions(companyId: number) {
  const db = getDb();
  return db
    .select()
    .from(cashDrawerSessions)
    .where(eq(cashDrawerSessions.companyId, companyId))
    .orderBy(desc(cashDrawerSessions.id))
    .all();
}

export function openDrawerSession(companyId: number, openedBy: string, openingCash: number) {
  const db = getDb();
  const existingOpen = db
    .select()
    .from(cashDrawerSessions)
    .where(and(eq(cashDrawerSessions.companyId, companyId), eq(cashDrawerSessions.status, 'OPEN')))
    .get();
  if (existingOpen) return existingOpen;

  const [created] = db
    .insert(cashDrawerSessions)
    .values({
      companyId,
      openedBy,
      openedAt: nowIso(),
      openingCash,
      cashSales: 0,
      cashExpenses: 0,
      expectedCash: openingCash,
      status: 'OPEN',
      notes: ''
    })
    .returning()
    .all();
  return created;
}

export function closeDrawerSession(sessionId: number, countedCash: number, notes = '') {
  const db = getDb();
  const session = db
    .select()
    .from(cashDrawerSessions)
    .where(eq(cashDrawerSessions.id, sessionId))
    .get();
  if (!session) throw new Error('Drawer session not found');
  const discrepancy = round2(countedCash - session.expectedCash);
  db.update(cashDrawerSessions)
    .set({
      countedCash,
      discrepancy,
      closedAt: nowIso(),
      status: 'CLOSED',
      notes
    })
    .where(eq(cashDrawerSessions.id, sessionId))
    .run();
  return db.select().from(cashDrawerSessions).where(eq(cashDrawerSessions.id, sessionId)).get();
}

// ---------------- CASH & BANK, CHEQUES, LOANS, SALESMEN ----------------

export function listBankAccounts(companyId: number): BankAccount[] {
  const db = getDb();
  return db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.companyId, companyId))
    .all() as BankAccount[];
}

export function upsertBankAccount(
  input: Partial<BankAccount> & { companyId: number; accountName: string }
): BankAccount {
  const db = getDb();
  if (input.id) {
    db.update(bankAccounts)
      .set({
        accountName: input.accountName,
        bankName: input.bankName ?? '',
        accountNumber: input.accountNumber ?? '',
        ifsc: input.ifsc ?? '',
        upiId: input.upiId ?? '',
        currentBalance: input.currentBalance ?? 0,
        isDefault: input.isDefault ?? false
      })
      .where(eq(bankAccounts.id, input.id))
      .run();
    return db.select().from(bankAccounts).where(eq(bankAccounts.id, input.id)).get() as BankAccount;
  }
  const [created] = db
    .insert(bankAccounts)
    .values({
      companyId: input.companyId,
      accountName: input.accountName,
      bankName: input.bankName ?? '',
      accountNumber: input.accountNumber ?? '',
      ifsc: input.ifsc ?? '',
      upiId: input.upiId ?? '',
      openingBalance: input.openingBalance ?? 0,
      currentBalance: input.currentBalance ?? input.openingBalance ?? 0,
      isDefault: input.isDefault ?? false,
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as BankAccount;
}

export function deleteBankAccount(id: number): void {
  const db = getDb();
  db.delete(bankAccounts).where(eq(bankAccounts.id, id)).run();
}

export function listCheques(companyId: number): ChequeRecord[] {
  const db = getDb();
  return db
    .select()
    .from(cheques)
    .where(eq(cheques.companyId, companyId))
    .orderBy(desc(cheques.id))
    .all() as ChequeRecord[];
}

export function upsertCheque(
  input: Partial<ChequeRecord> & { companyId: number; partyName: string; chequeNo: string }
): ChequeRecord {
  const db = getDb();
  if (input.id) {
    db.update(cheques)
      .set({
        direction: input.direction,
        partyName: input.partyName,
        chequeNo: input.chequeNo,
        bankName: input.bankName ?? '',
        chequeDate: input.chequeDate ?? todayStr(),
        amount: input.amount ?? 0,
        status: input.status ?? 'PENDING',
        notes: input.notes ?? ''
      })
      .where(eq(cheques.id, input.id))
      .run();
    return db.select().from(cheques).where(eq(cheques.id, input.id)).get() as ChequeRecord;
  }
  const [created] = db
    .insert(cheques)
    .values({
      companyId: input.companyId,
      direction: input.direction ?? 'RECEIVED',
      partyName: input.partyName,
      chequeNo: input.chequeNo,
      bankName: input.bankName ?? '',
      chequeDate: input.chequeDate ?? todayStr(),
      amount: input.amount ?? 0,
      status: input.status ?? 'PENDING',
      notes: input.notes ?? '',
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as ChequeRecord;
}

export function deleteCheque(id: number): void {
  const db = getDb();
  db.delete(cheques).where(eq(cheques.id, id)).run();
}

export function listLoans(companyId: number): LoanAccount[] {
  const db = getDb();
  return db
    .select()
    .from(loanAccounts)
    .where(eq(loanAccounts.companyId, companyId))
    .all() as LoanAccount[];
}

export function upsertLoan(
  input: Partial<LoanAccount> & { companyId: number; lenderName: string }
): LoanAccount {
  const db = getDb();
  if (input.id) {
    db.update(loanAccounts)
      .set({
        lenderName: input.lenderName,
        accountNumber: input.accountNumber ?? '',
        balanceRemaining: input.balanceRemaining ?? 0,
        emiAmount: input.emiAmount ?? 0,
        notes: input.notes ?? ''
      })
      .where(eq(loanAccounts.id, input.id))
      .run();
    return db.select().from(loanAccounts).where(eq(loanAccounts.id, input.id)).get() as LoanAccount;
  }
  const [created] = db
    .insert(loanAccounts)
    .values({
      companyId: input.companyId,
      lenderName: input.lenderName,
      accountNumber: input.accountNumber ?? '',
      principalAmount: input.principalAmount ?? 0,
      interestRate: input.interestRate ?? 0,
      emiAmount: input.emiAmount ?? 0,
      balanceRemaining: input.balanceRemaining ?? input.principalAmount ?? 0,
      startDate: input.startDate ?? todayStr(),
      notes: input.notes ?? '',
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as LoanAccount;
}

export function deleteLoan(id: number): void {
  const db = getDb();
  db.delete(loanAccounts).where(eq(loanAccounts.id, id)).run();
}

export function listSalesmen(companyId: number): Salesman[] {
  const db = getDb();
  const list = db
    .select()
    .from(salesmen)
    .where(eq(salesmen.companyId, companyId))
    .all() as Salesman[];
  const allV = db.select().from(vouchers).where(eq(vouchers.companyId, companyId)).all();
  return list.map((s) => ({
    ...s,
    totalSales: round2(
      allV
        .filter(
          (v) =>
            v.salesmanId === s.id &&
            ['SALE_INVOICE', 'POS_BILL', 'BILL_OF_SUPPLY'].includes(v.voucherType)
        )
        .reduce((acc, v) => acc + v.grandTotal, 0)
    )
  }));
}

export function upsertSalesman(input: Partial<Salesman> & { companyId: number; name: string }): Salesman {
  const db = getDb();
  if (input.id) {
    db.update(salesmen)
      .set({
        name: input.name,
        phone: input.phone ?? '',
        commissionPct: input.commissionPct ?? 0,
        isActive: input.isActive ?? true
      })
      .where(eq(salesmen.id, input.id))
      .run();
    return db.select().from(salesmen).where(eq(salesmen.id, input.id)).get() as Salesman;
  }
  const [created] = db
    .insert(salesmen)
    .values({
      companyId: input.companyId,
      name: input.name,
      phone: input.phone ?? '',
      commissionPct: input.commissionPct ?? 0,
      isActive: input.isActive ?? true,
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as Salesman;
}

export function deleteSalesman(id: number): void {
  const db = getDb();
  db.delete(salesmen).where(eq(salesmen.id, id)).run();
}

// ---------------- UTILITIES: AUDIT, RECYCLE BIN, VERIFY DATA, CLOSE FY ----------------

export function listAuditLogs(companyId: number): AuditLogEntry[] {
  const db = getDb();
  return db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.companyId, companyId))
    .orderBy(desc(auditLogs.id))
    .limit(200)
    .all() as AuditLogEntry[];
}

export function listRecycleBin(companyId: number): RecycleBinEntry[] {
  const db = getDb();
  return db
    .select()
    .from(recycleBin)
    .where(eq(recycleBin.companyId, companyId))
    .orderBy(desc(recycleBin.id))
    .all() as RecycleBinEntry[];
}

export function restoreFromRecycleBin(recycleId: number): void {
  const db = getDb();
  const entry = db.select().from(recycleBin).where(eq(recycleBin.id, recycleId)).get();
  if (!entry) return;
  const payload = JSON.parse(entry.payloadJson);
  if (entry.entityType === 'ITEM') {
    upsertItem({ ...payload, id: undefined });
  } else if (entry.entityType === 'PARTY') {
    upsertParty({ ...payload, id: undefined });
  } else if (entry.entityType === 'EXPENSE') {
    createExpense(payload);
  } else if (entry.entityType === 'VOUCHER') {
    createVoucher(payload, 'Restored');
  }
  db.delete(recycleBin).where(eq(recycleBin.id, recycleId)).run();
}

export function purgeRecycleBin(recycleId: number): void {
  const db = getDb();
  db.delete(recycleBin).where(eq(recycleBin.id, recycleId)).run();
}

export function verifyCompanyData(companyId: number): DataVerificationIssue[] {
  const db = getDb();
  const issues: DataVerificationIssue[] = [];
  const allItems = db.select().from(items).where(eq(items.companyId, companyId)).all();
  const allParties = db.select().from(parties).where(eq(parties.companyId, companyId)).all();
  const allVouchers = db.select().from(vouchers).where(eq(vouchers.companyId, companyId)).all();

  const negItems = allItems.filter((i) => i.type === 'PRODUCT' && i.stockQty < 0);
  if (negItems.length > 0) {
    issues.push({
      severity: 'WARN',
      category: 'Negative Stock',
      message: `${negItems.length} item(s) have negative stock quantity (e.g., ${negItems[0].name}: ${negItems[0].stockQty}).`
    });
  }

  const dupCodes = new Map<string, number>();
  for (const it of allItems) {
    const code = (it.barcode || it.sku).trim();
    if (!code) continue;
    dupCodes.set(code, (dupCodes.get(code) ?? 0) + 1);
  }
  const dupCount = Array.from(dupCodes.values()).filter((c) => c > 1).length;
  if (dupCount > 0) {
    issues.push({
      severity: 'WARN',
      category: 'Duplicate Barcodes',
      message: `${dupCount} duplicate barcode/SKU codes detected across items.`
    });
  }

  const missingHsn = allItems.filter((i) => !i.hsnSac.trim()).length;
  if (missingHsn > 0) {
    issues.push({
      severity: 'WARN',
      category: 'Missing HSN/SAC',
      message: `${missingHsn} item(s) have blank HSN/SAC codes (recommended for GSTR-1 HSN summary).`
    });
  }

  const voucherNums = new Set<string>();
  let dupVoucherNos = 0;
  for (const v of allVouchers) {
    const k = `${v.voucherType}:${v.voucherNo}`;
    if (voucherNums.has(k)) dupVoucherNos++;
    voucherNums.add(k);
  }
  if (dupVoucherNos > 0) {
    issues.push({
      severity: 'ERROR',
      category: 'Duplicate Invoice Numbers',
      message: `${dupVoucherNos} duplicate voucher number(s) found.`
    });
  }

  if (issues.length === 0) {
    issues.push({
      severity: 'OK',
      category: 'Data Integrity',
      message: `Verified ${allItems.length} items, ${allParties.length} parties, and ${allVouchers.length} vouchers. Zero discrepancies found.`
    });
  }
  return issues;
}

export function closeFinancialYear(companyId: number, nextFyStart: string, nextFyEnd: string): Company {
  const db = getDb();
  const comp = db.select().from(companies).where(eq(companies.id, companyId)).get();
  if (!comp) throw new Error('Company not found');
  // Update opening balances on parties to carry forward currentBalance
  const allParties = db.select().from(parties).where(eq(parties.companyId, companyId)).all();
  for (const p of allParties) {
    db.update(parties)
      .set({ openingBalance: p.currentBalance })
      .where(eq(parties.id, p.id))
      .run();
  }
  db.update(companies)
    .set({
      financialYearStart: nextFyStart,
      financialYearEnd: nextFyEnd
    })
    .where(eq(companies.id, companyId))
    .run();
  logAudit(companyId, 'Admin', 'CLOSE_FY', 'COMPANY', comp.name, `Rolled to ${nextFyStart}..${nextFyEnd}`);
  return hydrateCompany(db.select().from(companies).where(eq(companies.id, companyId)).get()!);
}

// ---------------- DASHBOARD & AGING ----------------

export function getDashboardSummary(
  companyId: number,
  period: DashboardPeriod = 'THIS_MONTH',
  customStart?: string,
  customEnd?: string
): DashboardSummary {
  const db = getDb();
  const allParties = db.select().from(parties).where(eq(parties.companyId, companyId)).all();
  const allItems = db.select().from(items).where(eq(items.companyId, companyId)).all();
  const allVouchers = listVouchers(companyId, undefined, false);
  const allExpenses = db.select().from(expenses).where(eq(expenses.companyId, companyId)).all();

  const now = new Date();
  const today = todayStr();
  const monthPrefix = today.slice(0, 7);
  const saleTypes = ['SALE_INVOICE', 'BILL_OF_SUPPLY', 'POS_BILL'];

  const totalReceivable = round2(
    allParties.reduce((s, p) => s + (p.currentBalance > 0 ? p.currentBalance : 0), 0)
  );
  const receivablePartyCount = allParties.filter((p) => p.currentBalance > 0.01).length;
  const totalPayable = round2(
    allParties.reduce((s, p) => s + (p.currentBalance < 0 ? Math.abs(p.currentBalance) : 0), 0)
  );
  const payablePartyCount = allParties.filter((p) => p.currentBalance < -0.01).length;

  const stockValue = round2(
    allItems.reduce(
      (s, i) => s + (i.type === 'PRODUCT' && i.stockQty > 0 ? i.stockQty * (i.purchasePrice || 0) : 0),
      0
    )
  );

  // Period bounds
  let startDate = `${monthPrefix}-01`;
  let endDate = today;
  let prevStartDate = '';
  let prevEndDate = '';

  if (period === 'TODAY') {
    startDate = today;
    endDate = today;
    const yest = new Date(now.getTime() - 86400_000).toISOString().slice(0, 10);
    prevStartDate = yest;
    prevEndDate = yest;
  } else if (period === 'THIS_WEEK') {
    const day = now.getDay();
    const diffToMon = (day === 0 ? 6 : day - 1);
    const mon = new Date(now.getTime() - diffToMon * 86400_000);
    startDate = mon.toISOString().slice(0, 10);
    endDate = today;
    const prevMon = new Date(mon.getTime() - 7 * 86400_000);
    const prevSun = new Date(mon.getTime() - 86400_000);
    prevStartDate = prevMon.toISOString().slice(0, 10);
    prevEndDate = prevSun.toISOString().slice(0, 10);
  } else if (period === 'THIS_YEAR') {
    startDate = `${today.slice(0, 4)}-01-01`;
    endDate = today;
    const prevY = Number(today.slice(0, 4)) - 1;
    prevStartDate = `${prevY}-01-01`;
    prevEndDate = `${prevY}-12-31`;
  } else if (period === 'CUSTOM' && customStart && customEnd) {
    startDate = customStart;
    endDate = customEnd;
    prevStartDate = '';
    prevEndDate = '';
  } else {
    // THIS_MONTH
    const yr = now.getFullYear();
    const mo = now.getMonth();
    const lastDay = new Date(yr, mo + 1, 0).getDate();
    startDate = `${monthPrefix}-01`;
    endDate = `${monthPrefix}-${String(lastDay).padStart(2, '0')}`;
    const prevDt = new Date(yr, mo - 1, 1);
    const prevLast = new Date(yr, mo, 0).getDate();
    const prevPrefix = `${prevDt.getFullYear()}-${String(prevDt.getMonth() + 1).padStart(2, '0')}`;
    prevStartDate = `${prevPrefix}-01`;
    prevEndDate = `${prevPrefix}-${String(prevLast).padStart(2, '0')}`;
  }

  const todaySales = round2(
    allVouchers
      .filter((v) => saleTypes.includes(v.voucherType) && v.voucherDate === today)
      .reduce((s, v) => s + v.grandTotal, 0)
  );
  const monthSales = round2(
    allVouchers
      .filter((v) => saleTypes.includes(v.voucherType) && v.voucherDate.startsWith(monthPrefix))
      .reduce((s, v) => s + v.grandTotal, 0)
  );
  const periodSales = round2(
    allVouchers
      .filter(
        (v) =>
          saleTypes.includes(v.voucherType) &&
          v.voucherDate >= startDate &&
          v.voucherDate <= endDate
      )
      .reduce((s, v) => s + v.grandTotal, 0)
  );
  const prevPeriodSales = prevStartDate
    ? round2(
        allVouchers
          .filter(
            (v) =>
              saleTypes.includes(v.voucherType) &&
              v.voucherDate >= prevStartDate &&
              v.voucherDate <= prevEndDate
          )
          .reduce((s, v) => s + v.grandTotal, 0)
      )
    : 0;

  const salesChangePct =
    prevPeriodSales > 0
      ? round2(((periodSales - prevPeriodSales) / prevPeriodSales) * 100)
      : periodSales > 0
        ? 100
        : 0;

  const monthPurchases = round2(
    allVouchers
      .filter((v) => v.voucherType === 'PURCHASE_BILL' && v.voucherDate.startsWith(monthPrefix))
      .reduce((s, v) => s + v.grandTotal, 0)
  );
  const monthExpenses = round2(
    allExpenses
      .filter((e) => e.expenseDate.startsWith(monthPrefix))
      .reduce((s, e) => s + e.totalAmount, 0)
  );

  // Build daily series across current window (up to 31 points)
  const dailySeries: Array<{ label: string; date: string; sales: number; purchases: number }> = [];
  const startDt = new Date(startDate);
  const endDt = new Date(endDate);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  if (period === 'THIS_YEAR') {
    const yr = today.slice(0, 4);
    for (let m = 0; m < 12; m++) {
      const ym = `${yr}-${String(m + 1).padStart(2, '0')}`;
      const sVal = allVouchers
        .filter((v) => saleTypes.includes(v.voucherType) && v.voucherDate.startsWith(ym))
        .reduce((acc, v) => acc + v.grandTotal, 0);
      const pVal = allVouchers
        .filter((v) => v.voucherType === 'PURCHASE_BILL' && v.voucherDate.startsWith(ym))
        .reduce((acc, v) => acc + v.grandTotal, 0);
      dailySeries.push({ label: monthNames[m], date: ym, sales: round2(sVal), purchases: round2(pVal) });
    }
  } else {
    const dayCount = Math.min(
      31,
      Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / 86400_000) + 1)
    );
    for (let i = 0; i < dayCount; i++) {
      const d = new Date(startDt.getTime() + i * 86400_000);
      const dStr = d.toISOString().slice(0, 10);
      const sVal = allVouchers
        .filter((v) => saleTypes.includes(v.voucherType) && v.voucherDate === dStr)
        .reduce((acc, v) => acc + v.grandTotal, 0);
      const pVal = allVouchers
        .filter((v) => v.voucherType === 'PURCHASE_BILL' && v.voucherDate === dStr)
        .reduce((acc, v) => acc + v.grandTotal, 0);
      dailySeries.push({
        label: `${d.getDate()} ${monthNames[d.getMonth()]}`,
        date: dStr,
        sales: round2(sVal),
        purchases: round2(pVal)
      });
    }
  }

  const openDrawer = db
    .select()
    .from(cashDrawerSessions)
    .where(and(eq(cashDrawerSessions.companyId, companyId), eq(cashDrawerSessions.status, 'OPEN')))
    .get();

  const lowStockCount = allItems.filter(
    (i) => i.type === 'PRODUCT' && i.stockQty <= i.minStockAlert
  ).length;

  const limitDate = new Date(Date.now() + 45 * 86400_000).toISOString().slice(0, 10);
  const expiringBatchCount = allItems.filter(
    (i) => i.expiryDate && i.expiryDate <= limitDate
  ).length;

  const monthlyMap = new Map<string, { sales: number; purchases: number }>();
  for (const v of allVouchers) {
    const ym = v.voucherDate.slice(0, 7);
    const cur = monthlyMap.get(ym) ?? { sales: 0, purchases: 0 };
    if (saleTypes.includes(v.voucherType)) cur.sales += v.grandTotal;
    if (v.voucherType === 'PURCHASE_BILL') cur.purchases += v.grandTotal;
    monthlyMap.set(ym, cur);
  }
  const monthlyTrend = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, vals]) => ({
      month,
      sales: round2(vals.sales),
      purchases: round2(vals.purchases)
    }));

  return {
    totalReceivable,
    receivablePartyCount,
    totalPayable,
    payablePartyCount,
    stockValue,
    todaySales,
    monthSales,
    periodSales,
    prevPeriodSales,
    salesChangePct,
    monthPurchases,
    monthExpenses,
    cashInHand: round2(openDrawer?.expectedCash ?? 0),
    lowStockCount,
    expiringBatchCount,
    recentVouchers: allVouchers
      .slice(0, 8)
      .map((v) => getVoucherById(v.id) ?? v),
    dailySeries,
    monthlyTrend
  };
}

export function getAgingReport(companyId: number): AgingRow[] {
  const db = getDb();
  const allParties = db.select().from(parties).where(eq(parties.companyId, companyId)).all();
  const allVouchers = db.select().from(vouchers).where(eq(vouchers.companyId, companyId)).all();

  const nowMs = Date.now();
  return allParties
    .filter((p) => Math.abs(p.currentBalance) > 0.01)
    .map((p) => {
      let b0 = 0;
      let b31 = 0;
      let b61 = 0;
      let b90 = 0;
      const partyVouchers = allVouchers.filter((v) => v.partyId === p.id && v.balanceDue > 0.01);
      if (partyVouchers.length === 0) {
        b0 = Math.abs(p.currentBalance);
      } else {
        for (const v of partyVouchers) {
          const days = Math.floor((nowMs - new Date(v.voucherDate).getTime()) / 86400_000);
          if (days <= 30) b0 += v.balanceDue;
          else if (days <= 60) b31 += v.balanceDue;
          else if (days <= 90) b61 += v.balanceDue;
          else b90 += v.balanceDue;
        }
      }
      return {
        partyId: p.id,
        partyName: p.name,
        partyType: p.type as Party['type'],
        phone: p.phone,
        gstin: p.gstin,
        bucket0to30: round2(b0),
        bucket31to60: round2(b31),
        bucket61to90: round2(b61),
        bucket90Plus: round2(b90),
        totalBalance: round2(p.currentBalance)
      };
    });
}
