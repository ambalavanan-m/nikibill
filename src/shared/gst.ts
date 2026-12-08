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
  isTaxExemptVoucher = false
): VoucherItemCalculated {
  const qty = new Decimal(item.qty || 0);
  const rate = new Decimal(item.rate || 0);
  const discPct = new Decimal(item.discountPercent || 0);
  const taxRate = isTaxExemptVoucher ? new Decimal(0) : new Decimal(item.taxRate || 0);
  const cessRate = isTaxExemptVoucher ? new Decimal(0) : new Decimal(item.cessRate || 0);

  const gross = qty.mul(rate);
  const discountAmount = gross.mul(discPct).div(100);
  const net = gross.sub(discountAmount);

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
    discountAmount: round2(discountAmount),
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
  roundOff = 0
) {
  const calculated = items.map((item) =>
    calculateLineItem(item, companyStateCode, placeOfSupplyCode, isTaxExemptVoucher)
  );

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
  const rawTotal = new Decimal(subtotal)
    .add(totalCgst)
    .add(totalSgst)
    .add(totalIgst)
    .add(totalCess)
    .add(roundOff);

  return {
    items: calculated,
    subtotal,
    totalDiscount,
    totalCgst,
    totalSgst,
    totalIgst,
    totalCess,
    grandTotal: round2(rawTotal)
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount || 0);
}
