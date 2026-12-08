import React, { useEffect, useState } from 'react';
import { Lock, Plus, Trash2, Unlock } from 'lucide-react';
import type { CashDrawerSession, Company, Expense, PaymentMode, StaffUser } from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';

interface ExpensesCashPageProps {
  company: Company;
  staff: StaffUser;
}

export const ExpensesCashPage: React.FC<ExpensesCashPageProps> = ({ company, staff }) => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [drawers, setDrawers] = useState<CashDrawerSession[]>([]);
  const [expModal, setExpModal] = useState(false);

  const [category, setCategory] = useState('Rent');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [partyName, setPartyName] = useState('');
  const [partyGstin, setPartyGstin] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [amount, setAmount] = useState(0);
  const [gstRate, setGstRate] = useState(0);
  const [isItcEligible, setIsItcEligible] = useState(false);
  const [notes, setNotes] = useState('');

  const [openingCash, setOpeningCash] = useState(2000);
  const [countedCash, setCountedCash] = useState(0);

  const load = async () => {
    const [e, d] = await Promise.all([
      window.nikibill.expense.list(company.id),
      window.nikibill.drawer.list(company.id)
    ]);
    setExpenses(e);
    setDrawers(d);
    const open = d.find((x: CashDrawerSession) => x.status === 'OPEN');
    if (open) setCountedCash(open.expectedCash);
  };

  useEffect(() => {
    load();
  }, [company.id]);

  const openSession = drawers.find((d) => d.status === 'OPEN');

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await window.nikibill.expense.create({
      companyId: company.id,
      expenseDate,
      category,
      partyName,
      partyGstin,
      paymentMode,
      amount,
      gstRate,
      isItcEligible,
      notes
    });
    setExpModal(false);
    setAmount(0);
    setNotes('');
    await load();
  };

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <h3 style={{ margin: 0 }}>Cash Drawer Shift Management</h3>
          {openSession ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="badge badge-success">
                OPEN — Expected Cash: {formatINR(openSession.expectedCash)}
              </span>
              <input
                type="number"
                className="input"
                style={{ width: 140 }}
                value={countedCash}
                onChange={(e) => setCountedCash(parseFloat(e.target.value) || 0)}
                placeholder="Counted ₹"
              />
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  await window.nikibill.drawer.close(openSession.id, countedCash, 'Shift Closed');
                  await load();
                }}
              >
                <Lock size={15} /> Close Shift
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="number"
                className="input"
                style={{ width: 140 }}
                value={openingCash}
                onChange={(e) => setOpeningCash(parseFloat(e.target.value) || 0)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  await window.nikibill.drawer.open(company.id, staff.name, openingCash);
                  await load();
                }}
              >
                <Unlock size={15} /> Open Counter Shift
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Operational Expenses ({expenses.length})</h3>
          <button type="button" className="btn btn-primary" onClick={() => setExpModal(true)}>
            <Plus size={16} /> Record Expense
          </button>
        </div>

        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Expenses list">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>No</th>
                <th>Category</th>
                <th>Vendor</th>
                <th>Mode</th>
                <th className="num">Base</th>
                <th className="num">GST (ITC)</th>
                <th className="num">Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((ex) => (
                <tr key={ex.id}>
                  <td>{ex.expenseDate}</td>
                  <td>{ex.expenseNo}</td>
                  <td>
                    <strong>{ex.category}</strong>
                  </td>
                  <td>{ex.partyName || '-'}</td>
                  <td>{ex.paymentMode}</td>
                  <td className="num">{formatINR(ex.amount)}</td>
                  <td className="num">
                    {formatINR(ex.gstAmount)} {ex.isItcEligible ? '(ITC)' : ''}
                  </td>
                  <td className="num">
                    <strong>{formatINR(ex.totalAmount)}</strong>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={async () => {
                        await window.nikibill.expense.delete(ex.id);
                        await load();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ModalDialog open={expModal} onClose={() => setExpModal(false)} title="Record Expense">
        <form onSubmit={handleSaveExpense} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div>
              <label className="field-label">Category</label>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Rent">Rent</option>
                <option value="Electricity">Electricity</option>
                <option value="Logistics & Freight">Logistics &amp; Freight</option>
                <option value="Packaging">Packaging</option>
                <option value="Salaries">Salaries</option>
                <option value="Office Supplies">Office Supplies</option>
              </select>
            </div>
            <div>
              <label className="field-label">Date</label>
              <input
                type="date"
                className="input"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                required
                className="input"
                value={amount}
                onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="field-label">GST %</label>
              <select
                className="select"
                value={gstRate}
                onChange={(e) => setGstRate(parseFloat(e.target.value))}
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Payment Mode</label>
              <select
                className="select"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK">Bank</option>
              </select>
            </div>
            <div>
              <label className="field-label">Vendor / Payee</label>
              <input className="input" value={partyName} onChange={(e) => setPartyName(e.target.value)} />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={isItcEligible}
              onChange={(e) => setIsItcEligible(e.target.checked)}
            />
            Eligible for GST Input Tax Credit (ITC)
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setExpModal(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Expense
            </button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
};
