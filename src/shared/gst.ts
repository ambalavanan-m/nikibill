import Decimal from 'decimal.js';
import type { VoucherItemCalculated, VoucherItemInput } from './types';

Decimal.set({ rounding: Decimal.ROUND_HALF_EVEN });

export const INDIAN_STATES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory'
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function validateGstin(gstinRaw: string): {
  valid: boolean;
  stateCode?: string;
  stateName?: string;
  error?: string;
} {
  const gstin = gstinRaw.trim().toUpperCase();
  if (!gstin) return { valid: true };
  if (!GSTIN_REGEX.test(gstin)) {
    return { valid: false, error: 'Invalid GSTIN format (expected 15-character Indian GSTIN)' };
  }
  const stateCode = gstin.slice(0, 2);
  const stateName = INDIAN_STATES[stateCode];
  if (!stateName) {
    return { valid: false, error: `Unknown GST state code: ${stateCode}` };
  }

  let factor = 2;
  let sum = 0;
  for (let i = 13; i >= 0; i--) {
    const codePoint = CHARSET.indexOf(gstin[i]);
    if (codePoint < 0) return { valid: false, error: 'Invalid character in GSTIN' };
    let addend = factor * codePoint;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / 36) + (addend % 36);
    sum += addend;
  }
  const remainder = sum % 36;
  const checkCodePoint = (36 - remainder) % 36;
  const expectedChar = CHARSET[checkCodePoint];
  if (gstin[14] !== expectedChar) {
    return { valid: false, error: `GSTIN checksum mismatch (expected ${expectedChar})` };
  }
  return { valid: true, stateCode, stateName };
}

export function round2(val: Decimal | number): number {
  return new Decimal(val).toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN).toNumber();
}

export function calculateLineItem(
  item: VoucherItemInput,
  companyStateCode: string,
  placeOfSupplyCode: string,
  isTaxExemptVoucher = false,
  extraProRataDiscount = 0
): VoucherItemCalculated {
  const qty = new Decimal(item.qty || 0);
  const rate = new Decimal(item.rate || 0);
  const discPct = new Decimal(item.discountPercent || 0);
  const taxRate = isTaxExemptVoucher ? new Decimal(0) : new Decimal(item.taxRate || 0);
  const cessRate = isTaxExemptVoucher ? new Decimal(0) : new Decimal(item.cessRate || 0);

  const gross = qty.mul(rate);
  const explicitDiscAmt = item.discountAmount && item.discountAmount > 0 && discPct.eq(0)
    ? new Decimal(item.discountAmount)
    : gross.mul(discPct).div(100);
  const lineDiscount = Decimal.min(gross, explicitDiscAmt);
  const afterLineNet = gross.sub(lineDiscount);
  const extraDisc = Decimal.min(afterLineNet, new Decimal(extraProRataDiscount || 0));
  const net = afterLineNet.sub(extraDisc);

  const totalTaxPct = taxRate.add(cessRate);
  let taxableAmount: Decimal;
  if (item.taxInclusive && totalTaxPct.gt(0)) {
    taxableAmount = net.div(new Decimal(1).add(totalTaxPct.div(100)));
  } else {
    taxableAmount = net;
  }

  const gstTotal = taxableAmount.mul(taxRate).div(100);
  const cessAmount = taxableAmount.mul(cessRate).div(100);
  const isInterState = companyStateCode !== placeOfSupplyCode;

  let cgstAmount = new Decimal(0);
  let sgstAmount = new Decimal(0);
  let igstAmount = new Decimal(0);

  if (isInterState) {
    igstAmount = gstTotal;
  } else {
    cgstAmount = gstTotal.div(2);
    sgstAmount = gstTotal.div(2);
  }

  const lineTotal = taxableAmount.add(cgstAmount).add(sgstAmount).add(igstAmount).add(cessAmount);

  return {
    ...item,
    taxableAmount: round2(taxableAmount),
    discountAmount: round2(lineDiscount.add(extraDisc)),
    cgstAmount: round2(cgstAmount),
    sgstAmount: round2(sgstAmount),
    igstAmount: round2(igstAmount),
    cessAmount: round2(cessAmount),
    lineTotal: round2(lineTotal)
  };
}

export function calculateVoucherTotals(
  items: VoucherItemInput[],
  companyStateCode: string,
  placeOfSupplyCode: string,
  isTaxExemptVoucher = false,
  roundOff = 0,
  invoiceDiscountPercent = 0,
  invoiceDiscountAmount = 0,
  autoRoundOffNearest = 0
) {
  // First pass without invoice-level discount to determine pro-rata weights
  const preLines = items.map((item) =>
    calculateLineItem(item, companyStateCode, placeOfSupplyCode, isTaxExemptVoucher, 0)
  );
  const preNetSum = preLines.reduce((acc, it) => {
    const gross = new Decimal(it.qty || 0).mul(it.rate || 0);
    return acc.add(gross.sub(it.discountAmount));
  }, new Decimal(0));

  let totalInvoiceDiscount = new Decimal(invoiceDiscountAmount || 0);
  if (invoiceDiscountPercent > 0 && preNetSum.gt(0)) {
    totalInvoiceDiscount = preNetSum.mul(invoiceDiscountPercent).div(100);
  }
  totalInvoiceDiscount = Decimal.min(preNetSum, totalInvoiceDiscount);

  const calculated = items.map((item, idx) => {
    let proRata = 0;
    if (totalInvoiceDiscount.gt(0) && preNetSum.gt(0)) {
      const lineNet = new Decimal(item.qty || 0)
        .mul(item.rate || 0)
        .sub(preLines[idx].discountAmount);
      proRata = totalInvoiceDiscount.mul(lineNet).div(preNetSum).toNumber();
    }
    return calculateLineItem(item, companyStateCode, placeOfSupplyCode, isTaxExemptVoucher, proRata);
  });

  const subtotal = round2(
    calculated.reduce((acc, i) => acc.add(i.taxableAmount), new Decimal(0))
  );
  const totalDiscount = round2(
    calculated.reduce((acc, i) => acc.add(i.discountAmount), new Decimal(0))
  );
  const totalCgst = round2(
    calculated.reduce((acc, i) => acc.add(i.cgstAmount), new Decimal(0))
  );
  const totalSgst = round2(
    calculated.reduce((acc, i) => acc.add(i.sgstAmount), new Decimal(0))
  );
  const totalIgst = round2(
    calculated.reduce((acc, i) => acc.add(i.igstAmount), new Decimal(0))
  );
  const totalCess = round2(
    calculated.reduce((acc, i) => acc.add(i.cessAmount), new Decimal(0))
  );

  const beforeRound = new Decimal(subtotal)
    .add(totalCgst)
    .add(totalSgst)
    .add(totalIgst)
    .add(totalCess);

  let appliedRoundOff = new Decimal(roundOff || 0);
  if (autoRoundOffNearest > 0) {
    const rounded = beforeRound
      .div(autoRoundOffNearest)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .mul(autoRoundOffNearest);
    appliedRoundOff = rounded.sub(beforeRound);
  }

  const rawTotal = beforeRound.add(appliedRoundOff);

  const mrpSavings = round2(
    calculated.reduce((acc, i) => {
      const mrpVal = new Decimal(i.mrp || 0);
      const rateVal = new Decimal(i.rate || 0);
      const qtyVal = new Decimal(i.qty || 0);
      const diff = mrpVal.gt(rateVal) ? mrpVal.sub(rateVal).mul(qtyVal) : new Decimal(0);
      return acc.add(diff);
    }, new Decimal(0))
  );

  return {
    items: calculated,
    subtotal,
    totalDiscount,
    invoiceDiscountApplied: round2(totalInvoiceDiscount),
    totalCgst,
    totalSgst,
    totalIgst,
    totalCess,
    roundOff: round2(appliedRoundOff),
    grandTotal: round2(rawTotal),
    youSaved: round2(new Decimal(mrpSavings).add(totalDiscount))
  };
}

export function formatINR(amount: number, decimals = 2): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(amount || 0);
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen'
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
}

function intToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  if (crore > 0) parts.push(`${intToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ').trim();
}

export function amountInWordsINR(amount: number): string {
  const abs = Math.abs(amount || 0);
  const rupees = Math.floor(abs);
  const paise = Math.round((abs - rupees) * 100);
  const rupeeWords = `${intToIndianWords(rupees)} Rupees`;
  if (paise > 0) {
    return `${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeeWords} Only`;
}
