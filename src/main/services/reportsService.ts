import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import { expenses, items, ledgerEntries, parties, vouchers } from '../db/schema';
import { getActiveCompany, listVouchers } from './erpService';
import { round2 } from '../../shared/gst';

export function generateGstr1Json(companyId: number, year: number, month: number) {
  const company = getActiveCompany();
  const fp = `${String(month).padStart(2, '0')}${year}`;
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const allVouchers = listVouchers(companyId).filter((v) =>
    v.voucherDate.startsWith(ym)
  );

  const saleInvoices = allVouchers.filter((v) =>
    ['SALE_INVOICE', 'POS_BILL'].includes(v.voucherType)
  );
  const creditNotes = allVouchers.filter((v) => v.voucherType === 'SALE_RETURN');

  const b2bMap = new Map<string, any[]>();
  const b2cl: any[] = [];
  const b2csMap = new Map<string, any>();
  const hsnMap = new Map<string, any>();

  for (const inv of saleInvoices) {
    const pos = inv.placeOfSupplyCode || company.stateCode;
    if (inv.partyGstin && inv.partyGstin.length === 15) {
      const list = b2bMap.get(inv.partyGstin) ?? [];
      list.push({
        inum: inv.voucherNo,
        idt: inv.voucherDate.split('-').reverse().join('-'),
        val: inv.grandTotal,
        pos,
        rchrg: 'N',
        inv_typ: 'R',
        itms: inv.items.map((it, idx) => ({
          num: idx + 1,
          itm_det: {
            rt: it.taxRate,
            txval: it.taxableAmount,
            camt: it.cgstAmount,
            samt: it.sgstAmount,
            iamt: it.igstAmount,
            csamt: it.cessAmount
          }
        }))
      });
      b2bMap.set(inv.partyGstin, list);
    } else if (pos !== company.stateCode && inv.grandTotal > 250000) {
      b2cl.push({
        inum: inv.voucherNo,
        idt: inv.voucherDate.split('-').reverse().join('-'),
        val: inv.grandTotal,
        pos
      });
    } else {
      for (const it of inv.items) {
        const key = `${pos}-${it.taxRate}`;
        const cur = b2csMap.get(key) ?? {
          sply_ty: pos === company.stateCode ? 'INTRA' : 'INTER',
          pos,
          typ: 'OE',
          rt: it.taxRate,
          txval: 0,
          camt: 0,
          samt: 0,
          iamt: 0,
          csamt: 0
        };
        cur.txval = round2(cur.txval + it.taxableAmount);
        cur.camt = round2(cur.camt + it.cgstAmount);
        cur.samt = round2(cur.samt + it.sgstAmount);
        cur.iamt = round2(cur.iamt + it.igstAmount);
        cur.csamt = round2(cur.csamt + it.cessAmount);
        b2csMap.set(key, cur);
      }
    }

    for (const it of inv.items) {
      const hsn = it.hsnSac || '9999';
      const h = hsnMap.get(hsn) ?? {
        num: hsnMap.size + 1,
        hsn_sc: hsn,
        desc: it.itemName,
        uqc: it.unit || 'PCS',
        qty: 0,
        val: 0,
        txval: 0,
        iamt: 0,
        camt: 0,
        samt: 0,
        csamt: 0
      };
      h.qty = round2(h.qty + it.qty);
      h.val = round2(h.val + it.lineTotal);
      h.txval = round2(h.txval + it.taxableAmount);
      h.iamt = round2(h.iamt + it.igstAmount);
      h.camt = round2(h.camt + it.cgstAmount);
      h.samt = round2(h.samt + it.sgstAmount);
      h.csamt = round2(h.csamt + it.cessAmount);
      hsnMap.set(hsn, h);
    }
  }

  return {
    gstin: company.gstin,
    fp,
    version: 'GST3.1.2',
    hash: 'hash',
    b2b: Array.from(b2bMap.entries()).map(([ctin, inv]) => ({ ctin, inv })),
    b2cl,
    b2cs: Array.from(b2csMap.values()),
    cdnr: creditNotes.map((cn) => ({
      ctin: cn.partyGstin || 'URP',
      nt: [
        {
          ntty: 'C',
          nt_num: cn.voucherNo,
          nt_dt: cn.voucherDate.split('-').reverse().join('-'),
          val: cn.grandTotal
        }
      ]
    })),
    hsn: { data: Array.from(hsnMap.values()) }
  };
}

export function generateGstr3bSummary(companyId: number, year: number, month: number) {
  const db = getDb();
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const allVouchers = listVouchers(companyId).filter((v) =>
    v.voucherDate.startsWith(ym)
  );
  const allExpenses = db
    .select()
    .from(expenses)
    .where(eq(expenses.companyId, companyId))
    .all()
    .filter((e) => e.expenseDate.startsWith(ym));

  const sales = allVouchers.filter((v) =>
    ['SALE_INVOICE', 'POS_BILL'].includes(v.voucherType)
  );
  const exemptSales = allVouchers.filter((v) => v.voucherType === 'BILL_OF_SUPPLY');
  const purchases = allVouchers.filter((v) => v.voucherType === 'PURCHASE_BILL');

  const outwardTaxable = round2(sales.reduce((s, v) => s + v.subtotal, 0));
  const outwardIgst = round2(sales.reduce((s, v) => s + v.totalIgst, 0));
  const outwardCgst = round2(sales.reduce((s, v) => s + v.totalCgst, 0));
  const outwardSgst = round2(sales.reduce((s, v) => s + v.totalSgst, 0));
  const outwardCess = round2(sales.reduce((s, v) => s + v.totalCess, 0));
  const outwardExempt = round2(exemptSales.reduce((s, v) => s + v.subtotal, 0));

  const itcIgst = round2(purchases.reduce((s, v) => s + v.totalIgst, 0));
  const itcCgst = round2(
    purchases.reduce((s, v) => s + v.totalCgst, 0) +
      allExpenses.filter((e) => e.isItcEligible).reduce((s, e) => s + e.gstAmount / 2, 0)
  );
  const itcSgst = round2(
    purchases.reduce((s, v) => s + v.totalSgst, 0) +
      allExpenses.filter((e) => e.isItcEligible).reduce((s, e) => s + e.gstAmount / 2, 0)
  );
  const itcCess = round2(purchases.reduce((s, v) => s + v.totalCess, 0));

  return {
    period: ym,
    outwardSupplies: {
      taxableValue: outwardTaxable,
      exemptValue: outwardExempt,
      igst: outwardIgst,
      cgst: outwardCgst,
      sgst: outwardSgst,
      cess: outwardCess
    },
    itcAvailable: {
      igst: itcIgst,
      cgst: itcCgst,
      sgst: itcSgst,
      cess: itcCess
    },
    netTaxPayable: {
      igst: round2(Math.max(0, outwardIgst - itcIgst)),
      cgst: round2(Math.max(0, outwardCgst - itcCgst)),
      sgst: round2(Math.max(0, outwardSgst - itcSgst)),
      cess: round2(Math.max(0, outwardCess - itcCess))
    }
  };
}

export function generateEInvoiceOrEWayJson(voucherId: number, mode: 'EINVOICE' | 'EWAY') {
  const company = getActiveCompany();
  const all = listVouchers(company.id);
  const v = all.find((x) => x.id === voucherId);
  if (!v) throw new Error('Voucher not found');

  if (mode === 'EWAY') {
    return {
      supplyType: 'O',
      subSupplyType: '1',
      docType: 'INV',
      docNo: v.voucherNo,
      docDate: v.voucherDate.split('-').reverse().join('/'),
      fromGstin: company.gstin,
      fromTrdName: company.name,
      fromStateCode: Number(company.stateCode),
      toGstin: v.partyGstin || 'URP',
      toTrdName: v.partyName,
      toStateCode: Number(v.placeOfSupplyCode || company.stateCode),
      totalValue: v.subtotal,
      cgstValue: v.totalCgst,
      sgstValue: v.totalSgst,
      igstValue: v.totalIgst,
      cessValue: v.totalCess,
      totInvValue: v.grandTotal,
      itemList: v.items.map((it) => ({
        productName: it.itemName,
        hsnCode: Number(it.hsnSac || 9999),
        quantity: it.qty,
        qtyUnit: it.unit,
        taxableAmount: it.taxableAmount,
        cgstRate: it.cgstAmount > 0 ? it.taxRate / 2 : 0,
        sgstRate: it.sgstAmount > 0 ? it.taxRate / 2 : 0,
        igstRate: it.igstAmount > 0 ? it.taxRate : 0
      }))
    };
  }

  return {
    Version: '1.1',
    TranDtls: { TaxSch: 'GST', SupTyp: 'B2B', RegRev: 'N' },
    DocDtls: {
      Typ: 'INV',
      No: v.voucherNo,
      Dt: v.voucherDate.split('-').reverse().join('/')
    },
    SellerDtls: {
      Gstin: company.gstin,
      LglNm: company.legalName || company.name,
      Addr1: company.address,
      Stcd: company.stateCode
    },
    BuyerDtls: {
      Gstin: v.partyGstin || 'URP',
      LglNm: v.partyName,
      Pos: v.placeOfSupplyCode || company.stateCode
    },
    ItemList: v.items.map((it, idx) => ({
      SlNo: String(idx + 1),
      PrdDesc: it.itemName,
      HsnCd: it.hsnSac || '9999',
      Qty: it.qty,
      Unit: it.unit,
      UnitPrice: it.rate,
      TotAmt: round2(it.qty * it.rate),
      Discount: it.discountAmount,
      AssAmt: it.taxableAmount,
      GstRt: it.taxRate,
      CgstAmt: it.cgstAmount,
      SgstAmt: it.sgstAmount,
      IgstAmt: it.igstAmount,
      TotItemVal: it.lineTotal
    })),
    ValDtls: {
      AssVal: v.subtotal,
      CgstVal: v.totalCgst,
      SgstVal: v.totalSgst,
      IgstVal: v.totalIgst,
      CesVal: v.totalCess,
      TotInvVal: v.grandTotal
    }
  };
}

export function generateFinancialReports(companyId: number) {
  const db = getDb();
  const allVouchers = listVouchers(companyId);
  const allExpenses = db.select().from(expenses).where(eq(expenses.companyId, companyId)).all();
  const allItems = db.select().from(items).where(eq(items.companyId, companyId)).all();
  const allParties = db.select().from(parties).where(eq(parties.companyId, companyId)).all();
  const allLedger = db
    .select()
    .from(ledgerEntries)
    .where(eq(ledgerEntries.companyId, companyId))
    .all();

  const salesTotal = round2(
    allVouchers
      .filter((v) => ['SALE_INVOICE', 'BILL_OF_SUPPLY', 'POS_BILL'].includes(v.voucherType))
      .reduce((s, v) => s + v.subtotal, 0)
  );
  const saleReturnsTotal = round2(
    allVouchers
      .filter((v) => v.voucherType === 'SALE_RETURN')
      .reduce((s, v) => s + v.subtotal, 0)
  );
  const purchaseTotal = round2(
    allVouchers
      .filter((v) => v.voucherType === 'PURCHASE_BILL')
      .reduce((s, v) => s + v.subtotal, 0)
  );
  const purchaseReturnsTotal = round2(
    allVouchers
      .filter((v) => v.voucherType === 'PURCHASE_RETURN')
      .reduce((s, v) => s + v.subtotal, 0)
  );
  const expenseTotal = round2(allExpenses.reduce((s, e) => s + e.amount, 0));
  const closingStockValue = round2(
    allItems
      .filter((i) => i.type === 'PRODUCT')
      .reduce((s, i) => s + Math.max(0, i.stockQty) * i.purchasePrice, 0)
  );

  const netSales = round2(salesTotal - saleReturnsTotal);
  const netPurchases = round2(purchaseTotal - purchaseReturnsTotal);
  const grossProfit = round2(netSales + closingStockValue - netPurchases);
  const netProfit = round2(grossProfit - expenseTotal);

  const receivables = round2(
    allParties.reduce((s, p) => s + (p.currentBalance > 0 ? p.currentBalance : 0), 0)
  );
  const payables = round2(
    allParties.reduce((s, p) => s + (p.currentBalance < 0 ? Math.abs(p.currentBalance) : 0), 0)
  );

  const trialMap = new Map<string, { debit: number; credit: number }>();
  for (const row of allLedger) {
    const cur = trialMap.get(row.accountName) ?? { debit: 0, credit: 0 };
    cur.debit = round2(cur.debit + row.debit);
    cur.credit = round2(cur.credit + row.credit);
    trialMap.set(row.accountName, cur);
  }

  return {
    profitAndLoss: {
      salesTotal,
      saleReturnsTotal,
      netSales,
      purchaseTotal,
      purchaseReturnsTotal,
      netPurchases,
      closingStockValue,
      grossProfit,
      expenseTotal,
      netProfit
    },
    balanceSheet: {
      assets: {
        closingStock: closingStockValue,
        sundryDebtors: receivables,
        totalAssets: round2(closingStockValue + receivables)
      },
      liabilities: {
        sundryCreditors: payables,
        retainedEarnings: netProfit,
        totalLiabilities: round2(payables + netProfit)
      }
    },
    trialBalance: Array.from(trialMap.entries()).map(([account, vals]) => ({
      account,
      debit: vals.debit,
      credit: vals.credit
    })),
    dayBook: allVouchers.slice(0, 100)
  };
}

export function generateTallyXml(companyId: number): string {
  const company = getActiveCompany();
  const allVouchers = listVouchers(companyId);

  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const messages = allVouchers
    .map((v) => {
      const tallyType =
        v.voucherType === 'PURCHASE_BILL'
          ? 'Purchase'
          : v.voucherType === 'PAYMENT_IN'
            ? 'Receipt'
            : v.voucherType === 'PAYMENT_OUT'
              ? 'Payment'
              : 'Sales';
      return `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${tallyType}" ACTION="Create">
            <DATE>${v.voucherDate.replace(/-/g, '')}</DATE>
            <VOUCHERTYPENAME>${tallyType}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${esc(v.voucherNo)}</VOUCHERNUMBER>
            <PARTYLEDGERNAME>${esc(v.partyName)}</PARTYLEDGERNAME>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${esc(v.partyName)}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${tallyType === 'Sales' ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
              <AMOUNT>${tallyType === 'Sales' ? -v.grandTotal : v.grandTotal}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
          </VOUCHER>
        </TALLYMESSAGE>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES><SVCURRENTCOMPANY>${esc(company.name)}</SVCURRENTCOMPANY></STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>${messages}</REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}
