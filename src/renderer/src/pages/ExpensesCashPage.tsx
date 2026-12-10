import React, { useEffect, useState } from 'react';
import {
  Building,
  Check,
  CreditCard,
  Landmark,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock
} from 'lucide-react';
import type {
  BankAccount,
  CashDrawerSession,
  ChequeRecord,
  Company,
  Expense,
  LoanAccount,
  PaymentMode,
  StaffUser
} from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';
import { appConfirm, appPrompt } from '../components/DialogProvider';
import { RowActionMenu } from '../components/RowActionMenu';

interface ExpensesCashPageProps {
  company: Company;
  staff: StaffUser;
  initialSubTab?: 'CASH' | 'EXPENSES' | 'BANK' | 'CHEQUES' | 'LOANS';
}

export const ExpensesCashPage: React.FC<ExpensesCashPageProps> = ({
  company,
  staff,
  initialSubTab = 'CASH'
}) => {
  const [tab, setTab] = useState<'CASH' | 'EXPENSES' | 'BANK' | 'CHEQUES' | 'LOANS'>(initialSubTab);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [drawers, setDrawers] = useState<CashDrawerSession[]>([]);
  const [banks, setBanks] = useState<BankAccount[]>([]);
  const [cheques, setCheques] = useState<ChequeRecord[]>([]);
  const [loans, setLoans] = useState<LoanAccount[]>([]);

  const [expModal, setExpModal] = useState(false);
  const [editExpenseId, setEditExpenseId] = useState<number | null>(null);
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

  // Bank / Cheque / Loan quick forms
  const [bankName, setBankName] = useState('');
  const [acctName, setAcctName] = useState('');
  const [acctNum, setAcctNum] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [bankBal, setBankBal] = useState(0);

  const [chequeParty, setChequeParty] = useState('');
  const [chequeNo, setChequeNo] = useState('');
  const [chequeAmt, setChequeAmt] = useState(0);
  const [chequeDir, setChequeDir] = useState<'RECEIVED' | 'ISSUED'>('RECEIVED');

  const [lenderName, setLenderName] = useState('');
  const [loanPrincipal, setLoanPrincipal] = useState(0);
  const [loanEmi, setLoanEmi] = useState(0);

  useEffect(() => {
    setTab(initialSubTab);
  }, [initialSubTab]);

  const load = async () => {
    const [e, d, b, ch, ln] = await Promise.all([
      window.nikibill.expense.list(company.id),
      window.nikibill.drawer.list(company.id),
      window.nikibill.bank.list(company.id),
      window.nikibill.cheque.list(company.id),
      window.nikibill.loan.list(company.id)
    ]);
    setExpenses(e);
    setDrawers(d);
    setBanks(b);
    setCheques(ch);
    setLoans(ln);
    const open = d.find((x: CashDrawerSession) => x.status === 'OPEN');
    if (open) setCountedCash(open.expectedCash);
  };

  useEffect(() => {
    load();
  }, [company.id]);

  const openSession = drawers.find((d) => d.status === 'OPEN');

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editExpenseId) {
      await window.nikibill.expense.update(editExpenseId, {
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
    } else {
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
    }
    setExpModal(false);
    setEditExpenseId(null);
    setAmount(0);
    setNotes('');
    await load();
  };

  return (
    <>
      <div className="card" style={{ padding: '10px 16px' }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {[
            { id: 'CASH', label: 'Cash-in-Hand' },
            { id: 'EXPENSES', label: `Expenses (${expenses.length})` },
            { id: 'BANK', label: `Bank Accounts (${banks.length})` },
            { id: 'CHEQUES', label: `Cheques (${cheques.length})` },
            { id: 'LOANS', label: `Loan Accounts (${loans.length})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id as typeof tab)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'CASH' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <h3 style={{ margin: 0 }}>Cash-in-Hand &amp; Shift Drawer</h3>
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
                  <Unlock size={15} /> Open Shift Drawer
                </button>
              </div>
            )}
          </div>

          <div className="table-wrapper" style={{ marginTop: 14 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Opened By</th>
                  <th>Opened At</th>
                  <th className="num">Opening</th>
                  <th className="num">Cash Sales</th>
                  <th className="num">Cash Out</th>
                  <th className="num">Expected</th>
                  <th className="num">Counted</th>
                  <th className="num">Diff</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {drawers.map((d) => (
                  <tr key={d.id}>
                    <td>{d.openedBy}</td>
                    <td>{d.openedAt.slice(0, 16).replace('T', ' ')}</td>
                    <td className="num">{formatINR(d.openingCash)}</td>
                    <td className="num">{formatINR(d.cashSales)}</td>
                    <td className="num">{formatINR(d.cashExpenses)}</td>
                    <td className="num">{formatINR(d.expectedCash)}</td>
                    <td className="num">{d.countedCash != null ? formatINR(d.countedCash) : '—'}</td>
                    <td className="num">{d.discrepancy != null ? formatINR(d.discrepancy) : '—'}</td>
                    <td>
                      <span className={`badge ${d.status === 'OPEN' ? 'badge-success' : 'badge-info'}`}>
                        {d.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'EXPENSES' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Business Expenses ({expenses.length})</h3>
            <button type="button" className="btn btn-primary" onClick={() => setExpModal(true)}>
              <Plus size={15} /> Record Expense
            </button>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Exp #</th>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Vendor</th>
                  <th>Mode</th>
                  <th className="num">Base</th>
                  <th className="num">GST</th>
                  <th className="num">Total</th>
                  <th>ITC</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td><strong>{ex.expenseNo}</strong></td>
                    <td>{ex.expenseDate}</td>
                    <td>{ex.category}</td>
                    <td>{ex.partyName || '—'}</td>
                    <td>{ex.paymentMode}</td>
                    <td className="num">{formatINR(ex.amount)}</td>
                    <td className="num">{formatINR(ex.gstAmount)}</td>
                    <td className="num"><strong>{formatINR(ex.totalAmount)}</strong></td>
                    <td>{ex.isItcEligible ? <span className="badge badge-success">ITC</span> : '—'}</td>
                    <td>
                      <RowActionMenu
                        ariaLabel={`Actions for ${ex.expenseNo}`}
                        actions={[
                          {
                            label: 'Edit',
                            icon: <Pencil size={14} />,
                            onClick: () => {
                              setEditExpenseId(ex.id);
                              setExpenseDate(ex.expenseDate);
                              setCategory(ex.category);
                              setPartyName(ex.partyName || '');
                              setPartyGstin(ex.partyGstin || '');
                              setPaymentMode(ex.paymentMode);
                              setAmount(ex.amount);
                              setGstRate(ex.gstRate);
                              setIsItcEligible(ex.isItcEligible);
                              setNotes(ex.notes || '');
                              setExpModal(true);
                            }
                          },
                          {
                            label: 'Delete',
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onClick: async () => {
                              const ok = await appConfirm(`Delete expense ${ex.expenseNo} (${ex.category})?`, {
                                title: 'Confirm Delete',
                                variant: 'danger',
                                confirmText: 'Delete'
                              });
                              if (!ok) return;
                              await window.nikibill.expense.delete(ex.id);
                              await load();
                            }
                          }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'BANK' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Landmark size={18} /> Bank Accounts
          </h3>
          <div className="form-grid">
            <input className="input" placeholder="Account Display Name" value={acctName} onChange={(e) => setAcctName(e.target.value)} />
            <input className="input" placeholder="Bank Name" value={bankName} onChange={(e) => setBankName(e.target.value)} />
            <input className="input" placeholder="Account Number" value={acctNum} onChange={(e) => setAcctNum(e.target.value)} />
            <input className="input" placeholder="IFSC Code" value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} />
            <input type="number" className="input" placeholder="Opening Balance ₹" value={bankBal} onChange={(e) => setBankBal(parseFloat(e.target.value) || 0)} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (!acctName.trim()) return;
                await window.nikibill.bank.upsert({
                  companyId: company.id,
                  accountName: acctName.trim(),
                  bankName,
                  accountNumber: acctNum,
                  ifsc,
                  openingBalance: bankBal,
                  currentBalance: bankBal
                });
                setAcctName('');
                setBankName('');
                setAcctNum('');
                setIfsc('');
                setBankBal(0);
                await load();
              }}
            >
              <Plus size={15} /> Add Bank Account
            </button>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Account Name</th>
                  <th>Bank</th>
                  <th>Account #</th>
                  <th>IFSC</th>
                  <th className="num">Balance</th>
                  <th style={{ width: 64 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {banks.map((b) => (
                  <tr key={b.id}>
                    <td><strong>{b.accountName}</strong></td>
                    <td>{b.bankName}</td>
                    <td>{b.accountNumber}</td>
                    <td>{b.ifsc}</td>
                    <td className="num"><strong>{formatINR(b.currentBalance)}</strong></td>
                    <td>
                      <RowActionMenu
                        ariaLabel={`Actions for ${b.accountName}`}
                        actions={[
                          {
                            label: 'Edit Balance',
                            icon: <Pencil size={14} />,
                            onClick: async () => {
                              const next = await appPrompt('Update current balance (₹):', {
                                title: `Edit ${b.accountName}`,
                                defaultValue: String(b.currentBalance)
                              });
                              if (next === null) return;
                              await window.nikibill.bank.upsert({
                                ...b,
                                currentBalance: parseFloat(next) || 0
                              });
                              await load();
                            }
                          },
                          {
                            label: 'Delete',
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onClick: async () => {
                              const ok = await appConfirm(`Delete bank account "${b.accountName}"?`, {
                                title: 'Confirm Delete',
                                variant: 'danger',
                                confirmText: 'Delete'
                              });
                              if (!ok) return;
                              await window.nikibill.bank.delete(b.id);
                              await load();
                            }
                          }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'CHEQUES' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CreditCard size={18} /> Cheques Register
          </h3>
          <div className="form-grid">
            <select className="select" value={chequeDir} onChange={(e) => setChequeDir(e.target.value as 'RECEIVED' | 'ISSUED')}>
              <option value="RECEIVED">Cheque Received</option>
              <option value="ISSUED">Cheque Issued</option>
            </select>
            <input className="input" placeholder="Party Name" value={chequeParty} onChange={(e) => setChequeParty(e.target.value)} />
            <input className="input" placeholder="Cheque No." value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} />
            <input type="number" className="input" placeholder="Amount ₹" value={chequeAmt} onChange={(e) => setChequeAmt(parseFloat(e.target.value) || 0)} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (!chequeParty.trim() || !chequeNo.trim()) return;
                await window.nikibill.cheque.upsert({
                  companyId: company.id,
                  direction: chequeDir,
                  partyName: chequeParty.trim(),
                  chequeNo: chequeNo.trim(),
                  amount: chequeAmt
                });
                setChequeParty('');
                setChequeNo('');
                setChequeAmt(0);
                await load();
              }}
            >
              <Plus size={15} /> Add Cheque
            </button>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Direction</th>
                  <th>Party</th>
                  <th>Cheque #</th>
                  <th>Date</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {cheques.map((c) => (
                  <tr key={c.id}>
                    <td>{c.direction}</td>
                    <td><strong>{c.partyName}</strong></td>
                    <td>{c.chequeNo}</td>
                    <td>{c.chequeDate}</td>
                    <td className="num">{formatINR(c.amount)}</td>
                    <td>
                      <span className={`badge ${c.status === 'CLEARED' ? 'badge-success' : c.status === 'BOUNCED' ? 'badge-danger' : 'badge-warn'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td>
                      <RowActionMenu
                        ariaLabel={`Actions for cheque ${c.chequeNo}`}
                        actions={[
                          ...(c.status === 'PENDING'
                            ? [
                                {
                                  label: 'Mark Cleared',
                                  icon: <Check size={14} />,
                                  onClick: async () => {
                                    await window.nikibill.cheque.upsert({ ...c, status: 'CLEARED' });
                                    await load();
                                  }
                                }
                              ]
                            : []),
                          {
                            label: 'Edit Amount',
                            icon: <Pencil size={14} />,
                            onClick: async () => {
                              const next = await appPrompt('Update cheque amount (₹):', {
                                title: `Edit Cheque #${c.chequeNo}`,
                                defaultValue: String(c.amount)
                              });
                              if (next === null) return;
                              await window.nikibill.cheque.upsert({
                                ...c,
                                amount: parseFloat(next) || 0
                              });
                              await load();
                            }
                          },
                          {
                            label: 'Delete',
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onClick: async () => {
                              const ok = await appConfirm(`Delete cheque #${c.chequeNo}?`, {
                                title: 'Confirm Delete',
                                variant: 'danger',
                                confirmText: 'Delete'
                              });
                              if (!ok) return;
                              await window.nikibill.cheque.delete(c.id);
                              await load();
                            }
                          }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Building size={18} /> Loan Accounts
          </h3>
          <div className="form-grid">
            <input className="input" placeholder="Lender / Bank Name" value={lenderName} onChange={(e) => setLenderName(e.target.value)} />
            <input type="number" className="input" placeholder="Principal Amount ₹" value={loanPrincipal} onChange={(e) => setLoanPrincipal(parseFloat(e.target.value) || 0)} />
            <input type="number" className="input" placeholder="Monthly EMI ₹" value={loanEmi} onChange={(e) => setLoanEmi(parseFloat(e.target.value) || 0)} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (!lenderName.trim()) return;
                await window.nikibill.loan.upsert({
                  companyId: company.id,
                  lenderName: lenderName.trim(),
                  principalAmount: loanPrincipal,
                  balanceRemaining: loanPrincipal,
                  emiAmount: loanEmi
                });
                setLenderName('');
                setLoanPrincipal(0);
                setLoanEmi(0);
                await load();
              }}
            >
              <Plus size={15} /> Add Loan Account
            </button>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lender</th>
                  <th className="num">Principal</th>
                  <th className="num">EMI</th>
                  <th className="num">Remaining</th>
                  <th style={{ width: 64 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loans.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{l.lenderName}</strong></td>
                    <td className="num">{formatINR(l.principalAmount)}</td>
                    <td className="num">{formatINR(l.emiAmount)}</td>
                    <td className="num"><strong>{formatINR(l.balanceRemaining)}</strong></td>
                    <td>
                      <RowActionMenu
                        ariaLabel={`Actions for ${l.lenderName}`}
                        actions={[
                          {
                            label: 'Update Remaining',
                            icon: <Pencil size={14} />,
                            onClick: async () => {
                              const next = await appPrompt('Update remaining loan balance (₹):', {
                                title: `Edit ${l.lenderName}`,
                                defaultValue: String(l.balanceRemaining)
                              });
                              if (next === null) return;
                              await window.nikibill.loan.upsert({
                                ...l,
                                balanceRemaining: parseFloat(next) || 0
                              });
                              await load();
                            }
                          },
                          {
                            label: 'Delete',
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onClick: async () => {
                              const ok = await appConfirm(`Delete loan account "${l.lenderName}"?`, {
                                title: 'Confirm Delete',
                                variant: 'danger',
                                confirmText: 'Delete'
                              });
                              if (!ok) return;
                              await window.nikibill.loan.delete(l.id);
                              await load();
                            }
                          }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalDialog
        open={expModal}
        onClose={() => {
          setExpModal(false);
          setEditExpenseId(null);
        }}
        title={editExpenseId ? 'Edit Business Expense' : 'Record Business Expense'}
      >
        <form onSubmit={handleSaveExpense} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div>
              <label className="field-label">Category</label>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option>Rent</option>
                <option>Electricity &amp; Utilities</option>
                <option>Salaries &amp; Wages</option>
                <option>Freight &amp; Logistics</option>
                <option>Packaging &amp; Supplies</option>
                <option>Marketing</option>
                <option>Other Expense</option>
              </select>
            </div>
            <div>
              <label className="field-label">Date</label>
              <input type="date" className="input" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Amount (₹)</label>
              <input type="number" step="0.01" className="input" required value={amount} onChange={(e) => setAmount(parseFloat(e.target.value) || 0)} />
            </div>
            <div>
              <label className="field-label">GST Rate (%)</label>
              <select className="select" value={gstRate} onChange={(e) => setGstRate(parseFloat(e.target.value))}>
                <option value={0}>0% (No GST)</option>
                <option value={5}>5%</option>
                <option value={12}>12%</option>
                <option value={18}>18%</option>
              </select>
            </div>
            <div>
              <label className="field-label">Payment Mode</label>
              <select className="select" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK">Bank</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <div>
              <label className="field-label">Vendor / Payee</label>
              <input className="input" value={partyName} onChange={(e) => setPartyName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Vendor GSTIN</label>
              <input className="input" value={partyGstin} onChange={(e) => setPartyGstin(e.target.value.toUpperCase())} />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={isItcEligible} onChange={(e) => setIsItcEligible(e.target.checked)} />
            Eligible for GSTR-3B Input Tax Credit (ITC)
          </label>
          <input className="input" placeholder="Notes..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setExpModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Expense</button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
};
