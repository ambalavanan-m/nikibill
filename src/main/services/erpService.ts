import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { getDb, getRawSqlite } from '../db';
import {
  cashDrawerSessions,
  companies,
  expenses,
  items,
  ledgerEntries,
  parties,
  staffUsers,
  voucherItems,
  vouchers
} from '../db/schema';
import { calculateVoucherTotals, round2 } from '../../shared/gst';
import type {
  AgingRow,
  Company,
  CreateVoucherInput,
  DashboardSummary,
  Expense,
  Item,
  Party,
  StaffUser,
  Voucher,
  VoucherType
} from '../../shared/types';

function nowIso(): string {
  return new Date().toISOString();
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function listCompanies(): Company[] {
  const db = getDb();
  return db.select().from(companies).all() as Company[];
}

export function getActiveCompany(): Company {
  const db = getDb();
  const active = db.select().from(companies).where(eq(companies.isActive, true)).get();
  if (active) return active as Company;
  const first = db.select().from(companies).get();
  if (!first) throw new Error('No company configured');
  return first as Company;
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
    db.update(companies)
      .set({
        name: input.name,
        legalName: input.legalName ?? '',
        gstin: input.gstin ?? '',
        pan: input.pan ?? '',
        stateCode: input.stateCode ?? '27',
        stateName: input.stateName ?? 'Maharashtra',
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
        defaultTemplate: input.defaultTemplate ?? 'MODERN_A4'
      })
      .where(eq(companies.id, input.id))
      .run();
    return db.select().from(companies).where(eq(companies.id, input.id)).get() as Company;
  }

  const [created] = db
    .insert(companies)
    .values({
      name: input.name,
      legalName: input.legalName ?? input.name,
      gstin: input.gstin ?? '',
      pan: input.pan ?? '',
      stateCode: input.stateCode ?? '27',
      stateName: input.stateName ?? 'Maharashtra',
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
      isActive: false,
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as Company;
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
        role: input.role ?? 'CASHIER',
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
      role: input.role ?? 'CASHIER',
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
        stateCode: input.stateCode ?? '27',
        billingAddress: input.billingAddress ?? '',
        shippingAddress: input.shippingAddress ?? '',
        creditLimit: input.creditLimit ?? 0
      })
      .where(eq(parties.id, input.id))
      .run();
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
      stateCode: input.stateCode ?? '27',
      billingAddress: input.billingAddress ?? '',
      shippingAddress: input.shippingAddress ?? '',
      openingBalance: opening,
      creditLimit: input.creditLimit ?? 0,
      currentBalance: opening,
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as Party;
}

export function deleteParty(id: number): void {
  const db = getDb();
  db.delete(parties).where(eq(parties.id, id)).run();
}

export function listItems(companyId: number): Item[] {
  const db = getDb();
  return db
    .select()
    .from(items)
    .where(eq(items.companyId, companyId))
    .orderBy(items.name)
    .all() as Item[];
}

export function upsertItem(input: Partial<Item> & { companyId: number; name: string }): Item {
  const db = getDb();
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
        purchasePrice: input.purchasePrice ?? 0,
        mrp: input.mrp ?? 0,
        taxRate: input.taxRate ?? 18,
        cessRate: input.cessRate ?? 0,
        taxInclusive: input.taxInclusive ?? false,
        stockQty: input.stockQty ?? 0,
        minStockAlert: input.minStockAlert ?? 5,
        batchNo: input.batchNo ?? '',
        expiryDate: input.expiryDate ?? ''
      })
      .where(eq(items.id, input.id))
      .run();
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
      purchasePrice: input.purchasePrice ?? 0,
      mrp: input.mrp ?? 0,
      taxRate: input.taxRate ?? 18,
      cessRate: input.cessRate ?? 0,
      taxInclusive: input.taxInclusive ?? false,
      stockQty: input.stockQty ?? 0,
      minStockAlert: input.minStockAlert ?? 5,
      batchNo: input.batchNo ?? '',
      expiryDate: input.expiryDate ?? '',
      createdAt: nowIso()
    })
    .returning()
    .all();
  return created as Item;
}

export function deleteItem(id: number): void {
  const db = getDb();
  db.delete(items).where(eq(items.id, id)).run();
}

export function adjustItemStock(itemId: number, deltaQty: number): Item {
  const db = getDb();
  db.update(items)
    .set({ stockQty: sql`${items.stockQty} + ${deltaQty}` })
    .where(eq(items.id, itemId))
    .run();
  return db.select().from(items).where(eq(items.id, itemId)).get() as Item;
}

function generateVoucherNo(companyId: number, prefix: string, voucherType: VoucherType): string {
  const db = getDb();
  const typeTag: Record<VoucherType, string> = {
    SALE_INVOICE: prefix,
    BILL_OF_SUPPLY: 'BOS',
    POS_BILL: 'POS',
    ESTIMATE: 'EST',
    PROFORMA: 'PRO',
    DELIVERY_CHALLAN: 'DC',
    SALE_ORDER: 'SO',
    SALE_RETURN: 'CN',
    PAYMENT_IN: 'RCP',
    PURCHASE_BILL: 'PUR',
    PURCHASE_ORDER: 'PO',
    PURCHASE_RETURN: 'DN',
    PAYMENT_OUT: 'PAY'
  };
  const existing = db
    .select({ id: vouchers.id })
    .from(vouchers)
    .where(and(eq(vouchers.companyId, companyId), eq(vouchers.voucherType, voucherType)))
    .all();
  const seq = String(existing.length + 1).padStart(4, '0');
  return `${typeTag[voucherType]}-${seq}`;
}

export function createVoucher(input: CreateVoucherInput, createdBy = 'Admin'): Voucher {
  const sqlite = getRawSqlite();
  let createdVoucherId = 0;

  const tx = sqlite.transaction(() => {
    const db = getDb();
    const company = db.select().from(companies).where(eq(companies.id, input.companyId)).get();
    if (!company) throw new Error('Company not found');

    const isTaxExempt = input.voucherType === 'BILL_OF_SUPPLY';
    const isPaymentOnly =
      input.voucherType === 'PAYMENT_IN' || input.voucherType === 'PAYMENT_OUT';

    const totals = isPaymentOnly
      ? {
          items: [],
          subtotal: input.paidAmount,
          totalDiscount: 0,
          totalCgst: 0,
          totalSgst: 0,
          totalIgst: 0,
          totalCess: 0,
          grandTotal: input.paidAmount
        }
      : calculateVoucherTotals(
          input.items,
          company.stateCode,
          input.placeOfSupplyCode || company.stateCode,
          isTaxExempt,
          input.roundOff ?? 0
        );

    const voucherNo =
      input.voucherNo?.trim() ||
      generateVoucherNo(input.companyId, company.invoicePrefix, input.voucherType);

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

    const [v] = db
      .insert(vouchers)
      .values({
        companyId: input.companyId,
        voucherType: input.voucherType,
        voucherNo,
        voucherDate: input.voucherDate || todayStr(),
        dueDate: input.dueDate ?? '',
        partyId: input.partyId ?? null,
        partyName: input.partyName || 'Cash Customer',
        partyGstin: (input.partyGstin ?? '').toUpperCase(),
        placeOfSupplyCode: input.placeOfSupplyCode || company.stateCode,
        paymentMode: input.paymentMode || 'CASH',
        subtotal: totals.subtotal,
        totalDiscount: totals.totalDiscount,
        totalCgst: totals.totalCgst,
        totalSgst: totals.totalSgst,
        totalIgst: totals.totalIgst,
        totalCess: totals.totalCess,
        roundOff: input.roundOff ?? 0,
        grandTotal,
        paidAmount,
        cashAmount:
          input.paymentMode === 'CASH' ? paidAmount : (input.cashAmount ?? 0),
        upiAmount:
          input.paymentMode === 'UPI' ? paidAmount : (input.upiAmount ?? 0),
        cardAmount:
          input.paymentMode === 'CARD' ? paidAmount : (input.cardAmount ?? 0),
        bankAmount:
          input.paymentMode === 'BANK' ? paidAmount : (input.bankAmount ?? 0),
        balanceDue,
        status,
        notes: input.notes ?? '',
        referenceNo: input.referenceNo ?? '',
        convertedFromId: input.convertedFromId ?? null,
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
          lineTotal: line.lineTotal
        })
        .run();

      // Stock impact
      if (line.itemId) {
        const deductTypes: VoucherType[] = [
          'SALE_INVOICE',
          'BILL_OF_SUPPLY',
          'POS_BILL',
          'DELIVERY_CHALLAN',
          'PURCHASE_RETURN'
        ];
        const addTypes: VoucherType[] = ['PURCHASE_BILL', 'SALE_RETURN'];
        if (deductTypes.includes(input.voucherType)) {
          db.update(items)
            .set({ stockQty: sql`${items.stockQty} - ${line.qty}` })
            .where(eq(items.id, line.itemId))
            .run();
        } else if (addTypes.includes(input.voucherType)) {
          db.update(items)
            .set({ stockQty: sql`${items.stockQty} + ${line.qty}` })
            .where(eq(items.id, line.itemId))
            .run();
        }
      }
    }

    // Party balance & Ledger impact
    const salePosting: VoucherType[] = ['SALE_INVOICE', 'BILL_OF_SUPPLY', 'POS_BILL'];
    const purchasePosting: VoucherType[] = ['PURCHASE_BILL'];

    if (input.partyId) {
      if (salePosting.includes(input.voucherType)) {
        db.update(parties)
          .set({ currentBalance: sql`${parties.currentBalance} + ${balanceDue}` })
          .where(eq(parties.id, input.partyId))
          .run();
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

    // Double-entry ledger posting for accounting reports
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

    // Update open cash drawer session if cash received/paid
    const openDrawer = db
      .select()
      .from(cashDrawerSessions)
      .where(
        and(
          eq(cashDrawerSessions.companyId, input.companyId),
          eq(cashDrawerSessions.status, 'OPEN')
        )
      )
      .get();

    if (openDrawer && v.cashAmount > 0) {
      if (
        salePosting.includes(input.voucherType) ||
        input.voucherType === 'PAYMENT_IN'
      ) {
        db.update(cashDrawerSessions)
          .set({
            cashSales: sql`${cashDrawerSessions.cashSales} + ${v.cashAmount}`,
            expectedCash: sql`${cashDrawerSessions.expectedCash} + ${v.cashAmount}`
          })
          .where(eq(cashDrawerSessions.id, openDrawer.id))
          .run();
      } else if (
        purchasePosting.includes(input.voucherType) ||
        input.voucherType === 'PAYMENT_OUT'
      ) {
        db.update(cashDrawerSessions)
          .set({
            cashExpenses: sql`${cashDrawerSessions.cashExpenses} + ${v.cashAmount}`,
            expectedCash: sql`${cashDrawerSessions.expectedCash} - ${v.cashAmount}`
          })
          .where(eq(cashDrawerSessions.id, openDrawer.id))
          .run();
      }
    }

    // Mark source quote/order as CONVERTED if applicable
    if (input.convertedFromId) {
      db.update(vouchers)
        .set({ status: 'CONVERTED' })
        .where(eq(vouchers.id, input.convertedFromId))
        .run();
    }
  });

  tx();
  return getVoucherById(createdVoucherId)!;
}

export function getVoucherById(id: number): Voucher | null {
  const db = getDb();
  const v = db.select().from(vouchers).where(eq(vouchers.id, id)).get();
  if (!v) return null;
  const lineItems = db
    .select()
    .from(voucherItems)
    .where(eq(voucherItems.voucherId, id))
    .all();
  return {
    ...(v as unknown as Voucher),
    items: lineItems as unknown as Voucher['items']
  };
}

export function listVouchers(companyId: number, voucherType?: VoucherType): Voucher[] {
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

  return rows.map((r) => ({
    ...(r as unknown as Voucher),
    items: db
      .select()
      .from(voucherItems)
      .where(eq(voucherItems.voucherId, r.id))
      .all() as unknown as Voucher['items']
  }));
}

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
        and(
          eq(cashDrawerSessions.companyId, input.companyId),
          eq(cashDrawerSessions.status, 'OPEN')
        )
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

export function deleteExpense(id: number): void {
  const db = getDb();
  db.delete(expenses).where(eq(expenses.id, id)).run();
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
    .where(
      and(
        eq(cashDrawerSessions.companyId, companyId),
        eq(cashDrawerSessions.status, 'OPEN')
      )
    )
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
  return db
    .select()
    .from(cashDrawerSessions)
    .where(eq(cashDrawerSessions.id, sessionId))
    .get();
}

export function getDashboardSummary(companyId: number): DashboardSummary {
  const db = getDb();
  const allParties = db.select().from(parties).where(eq(parties.companyId, companyId)).all();
  const allItems = db.select().from(items).where(eq(items.companyId, companyId)).all();
  const allVouchers = listVouchers(companyId);
  const allExpenses = db.select().from(expenses).where(eq(expenses.companyId, companyId)).all();

  const today = todayStr();
  const monthPrefix = today.slice(0, 7);

  const saleTypes = ['SALE_INVOICE', 'BILL_OF_SUPPLY', 'POS_BILL'];

  const totalReceivable = round2(
    allParties.reduce((s, p) => s + (p.currentBalance > 0 ? p.currentBalance : 0), 0)
  );
  const totalPayable = round2(
    allParties.reduce((s, p) => s + (p.currentBalance < 0 ? Math.abs(p.currentBalance) : 0), 0)
  );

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

  const openDrawer = db
    .select()
    .from(cashDrawerSessions)
    .where(
      and(eq(cashDrawerSessions.companyId, companyId), eq(cashDrawerSessions.status, 'OPEN'))
    )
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
    totalPayable,
    todaySales,
    monthSales,
    monthPurchases,
    monthExpenses,
    cashInHand: round2(openDrawer?.expectedCash ?? 0),
    lowStockCount,
    expiringBatchCount,
    recentVouchers: allVouchers.slice(0, 8),
    monthlyTrend
  };
}

export function getAgingReport(companyId: number): AgingRow[] {
  const db = getDb();
  const allParties = db.select().from(parties).where(eq(parties.companyId, companyId)).all();
  const allVouchers = db
    .select()
    .from(vouchers)
    .where(and(eq(vouchers.companyId, companyId)))
    .all();

  const nowMs = Date.now();
  return allParties
    .filter((p) => Math.abs(p.currentBalance) > 0.01)
    .map((p) => {
      let b0 = 0;
      let b31 = 0;
      let b61 = 0;
      let b90 = 0;
      const partyVouchers = allVouchers.filter(
        (v) => v.partyId === p.id && v.balanceDue > 0.01
      );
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
