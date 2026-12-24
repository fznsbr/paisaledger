import React, { useMemo, useState } from 'react';
import { Building2, CreditCard, Download, Landmark, Plus, Users, Wallet, X } from 'lucide-react';
import { Account, AccountSummary, AccountType, Transaction } from '../types';
import { daysUntilDayOfMonth, formatINR, formatPct, formatShortDate, uid } from '../lib/format';
import { transactionsToCsv } from '../lib/portfolioCsv';

interface AccountsPageProps {
  accounts: AccountSummary[];
  transactions: Transaction[];
  onSaveAccount: (acc: Account) => void;
  onQuickTransaction: (initial: Partial<Transaction>) => void;
  onNotify: (msg: string) => void;
}

export const AccountsPage: React.FC<AccountsPageProps> = ({
  accounts,
  transactions,
  onSaveAccount,
  onQuickTransaction,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('person_iou');
  const [initialBalance, setInitialBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('100000');
  const [dueDay, setDueDay] = useState('5');
  const [monthlyCommitment, setMonthlyCommitment] = useState('10000');
  const [notes, setNotes] = useState('');

  const selected = accounts.find((a) => a.id === selectedId) || null;
  const banks = accounts.filter((a) => a.type === 'bank' || a.type === 'cash');
  const cards = accounts.filter((a) => a.type === 'credit_card');
  const ious = accounts.filter((a) => a.type === 'person_iou');
  const orgPools = accounts.filter((a) => a.type === 'org_pool');

  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const selectedTxs = useMemo(() => {
    if (!selected) return [];
    return transactions.filter((t) => t.accountId === selected.id || t.counterpartyAccountId === selected.id);
  }, [selected, transactions]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSaveAccount({
      id: uid('acc'),
      name: name.trim(),
      type,
      initialBalance: Number.parseFloat(initialBalance) || 0,
      creditLimit: type === 'credit_card' ? Number.parseFloat(creditLimit) || 0 : undefined,
      dueDay: type === 'credit_card' ? Math.max(1, Math.min(28, Number.parseInt(dueDay, 10) || 5)) : undefined,
      monthlyCommitment: type === 'person_iou' ? Number.parseFloat(monthlyCommitment) || 0 : undefined,
      personName: type === 'person_iou' ? name.trim() : undefined,
      orgName: type === 'org_pool' ? name.trim() : undefined,
      notes: notes.trim() || undefined,
      includeInNetWorth: type !== 'org_pool',
      createdAt: new Date().toISOString(),
    });
    setName('');
    setInitialBalance('0');
    setNotes('');
    setShowAdd(false);
    onNotify(`Created ${name.trim()}.`);
  };

  const handleExportLedger = (acc: AccountSummary) => {
    const txs = transactions.filter((t) => t.accountId === acc.id || t.counterpartyAccountId === acc.id);
    const csv = transactionsToCsv(txs, accMap, new Map());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${acc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-statement.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported statement for ${acc.name}.`);
  };

  const renderLedgerDetail = (acc: AccountSummary) => (
    <div className="card" style={{ borderColor: 'var(--primary)' }}>
      <div className="card-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h3 className="card-title" style={{ fontSize: 16 }}>{acc.name} — Dedicated Ledger</h3>
            {acc.type === 'org_pool' && <span className="badge badge-pool">Excluded from Net Worth</span>}
            {acc.type === 'person_iou' && <span className="badge badge-warning">Personal IOU</span>}
          </div>
          <p className="card-sub">{acc.notes || `${acc.txCount} recorded transaction(s)`}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={() => handleExportLedger(acc)}>
            <Download size={13} /> Export Statement
          </button>
          <button className="btn btn-icon btn-sm" onClick={() => setSelectedId(null)}>
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginBottom: 16 }}>
        <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-muted)' }}>
          <div className="field-hint">
            {acc.type === 'credit_card' ? 'Total Spent Added' : acc.type === 'person_iou' ? 'Total Borrowed' : 'Total Inflows'}
          </div>
          <strong className="num" style={{ fontSize: 18 }}>{formatINR(acc.totalInflow + (acc.type === 'bank' || acc.type === 'cash' ? acc.initialBalance : 0))}</strong>
        </div>
        <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-muted)' }}>
          <div className="field-hint">
            {acc.type === 'credit_card' ? 'Total Paid Back' : acc.type === 'person_iou' ? 'Total Repaid' : 'Total Outflows'}
          </div>
          <strong className="num" style={{ fontSize: 18 }}>{formatINR(acc.totalOutflow)}</strong>
        </div>
        <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-muted)' }}>
          <div className="field-hint">
            {acc.type === 'credit_card' ? 'Outstanding Balance' : acc.type === 'person_iou' ? 'Remaining Owed' : 'Available / Left'}
          </div>
          <strong className={`num ${acc.type === 'credit_card' || acc.type === 'person_iou' ? 'text-danger' : 'text-success'}`} style={{ fontSize: 18 }}>
            {formatINR(acc.balance)}
          </strong>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Description</th>
              <th className="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {selectedTxs.map((t) => (
              <tr key={t.id}>
                <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{formatShortDate(t.date)}</td>
                <td><span className="badge">{t.type.replace('_', ' ')}</span></td>
                <td>
                  <div style={{ fontWeight: 550 }}>{t.description}</div>
                  {t.voiceRaw && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>🎙 “{t.voiceRaw}”</div>}
                </td>
                <td className="text-right num" style={{ fontWeight: 650 }}>{formatINR(t.amount)}</td>
              </tr>
            ))}
            {selectedTxs.length === 0 && (
              <tr><td colSpan={4}><div className="empty-state">No transactions in this ledger yet.</div></td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="content-inner">
      <div className="section-heading">
        <h2>Accounts, People IOUs, Org Pools & Credit Cards</h2>
        <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={14} /> Add Account / Ledger
        </button>
      </div>

      {selected && renderLedgerDetail(selected)}

      {/* Bank & Cash */}
      <div>
        <div className="card-sub" style={{ fontWeight: 600, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Landmark size={14} /> Bank & Cash Accounts
        </div>
        <div className="grid-3">
          {banks.map((a) => (
            <div key={a.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 15 }}>{a.name}</strong>
                {a.type === 'bank' ? <Landmark size={16} color="var(--primary)" /> : <Wallet size={16} color="var(--primary)" />}
              </div>
              <div className="kpi-value num">{formatINR(a.balance)}</div>
              <div className="field-hint">{a.notes || `${a.txCount} transactions`}</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => setSelectedId(a.id)}>View Ledger</button>
                <button className="btn btn-sm" onClick={() => onQuickTransaction({ type: 'expense', accountId: a.id })}>+ Entry</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Person IOUs */}
      <div>
        <div className="card-sub" style={{ fontWeight: 600, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Users size={14} /> People / Personal IOUs (Money You Owe & Monthly Repayments)
        </div>
        <div className="grid-2">
          {ious.map((a) => (
            <div key={a.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span className="badge badge-warning">Separate IOU Account</span>
                  <h3 className="card-title" style={{ marginTop: 6, fontSize: 16 }}>{a.name}</h3>
                </div>
                <strong className="num text-danger" style={{ fontSize: 22 }}>{formatINR(Math.max(0, a.balance))}</strong>
              </div>
              <div className="field-hint" style={{ fontSize: 12.5 }}>
                Borrowed {formatINR(a.totalInflow)} · Repaid {formatINR(a.totalOutflow)}
                {a.monthlyCommitment ? ` · Paying ${formatINR(a.monthlyCommitment)}/mo` : ''}
                {a.payoffMonths ? ` (~${a.payoffMonths} mo left)` : ''}
              </div>
              {a.notes && <div className="field-hint">{a.notes}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                <button className="btn btn-primary btn-sm" onClick={() => onQuickTransaction({ type: 'loan_repayment', accountId: banks[0]?.id, counterpartyAccountId: a.id, amount: a.monthlyCommitment || 5000, category: 'Loan Repayment', description: `Repayment to ${a.personName || a.name}` })}>
                  Record Repayment
                </button>
                <button className="btn btn-sm" onClick={() => onQuickTransaction({ type: 'loan_received', accountId: banks[0]?.id, counterpartyAccountId: a.id, category: 'Loan Repayment', description: `Borrowed from ${a.personName || a.name}` })}>
                  Borrowed More
                </button>
                <button className="btn btn-sm" onClick={() => setSelectedId(a.id)}>Ledger</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Org Money Pools */}
      <div>
        <div className="card-sub" style={{ fontWeight: 600, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Building2 size={14} /> Organization Money Pools (Strictly Segregated from Personal Net Worth)
        </div>
        <div className="grid-2">
          {orgPools.map((a) => (
            <div key={a.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span className="badge badge-pool">Segregated Pool</span>
                  <h3 className="card-title" style={{ marginTop: 6, fontSize: 16 }}>{a.name}</h3>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong className="num text-pool" style={{ fontSize: 22 }}>{formatINR(a.balance)}</strong>
                  <div className="field-hint">remaining left</div>
                </div>
              </div>
              <div className="field-hint" style={{ fontSize: 12.5 }}>
                Total collected {formatINR(a.totalInflow + a.initialBalance)} · Total spent {formatINR(a.totalOutflow)} · {a.txCount} entries
              </div>
              {a.notes && <div className="field-hint">{a.notes}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                <button className="btn btn-sm" onClick={() => onQuickTransaction({ type: 'org_inflow', accountId: a.id, category: 'Organization Event', description: `Collection for ${a.name}` })}>
                  + Collection
                </button>
                <button className="btn btn-sm" onClick={() => onQuickTransaction({ type: 'org_outflow', accountId: a.id, category: 'Organization Event', description: `Pool expense from ${a.name}` })}>
                  − Expense
                </button>
                <button className="btn btn-sm" onClick={() => setSelectedId(a.id)}>Ledger</button>
                <button className="btn btn-sm" onClick={() => handleExportLedger(a)} title="Export shareable pool statement">
                  <Download size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Credit Cards */}
      <div>
        <div className="card-sub" style={{ fontWeight: 600, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <CreditCard size={14} /> Credit Cards & Liabilities
        </div>
        <div className="grid-2">
          {cards.map((cc) => {
            const util = cc.utilizationPct || 0;
            const dueIn = cc.dueDay ? daysUntilDayOfMonth(cc.dueDay) : null;
            return (
              <div key={cc.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span className={`badge ${util > 30 ? 'badge-warning' : 'badge-info'}`}>
                      {formatPct(util, 0)} utilized
                    </span>
                    <h3 className="card-title" style={{ marginTop: 6, fontSize: 16 }}>{cc.name}</h3>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong className="num text-danger" style={{ fontSize: 21 }}>{formatINR(Math.max(0, cc.balance))}</strong>
                    <div className="field-hint">of {formatINR(cc.creditLimit || 0)} limit</div>
                  </div>
                </div>
                <div className="progress-track">
                  <div className={`progress-fill ${util > 50 ? 'danger' : util > 30 ? 'warn' : 'info'}`} style={{ width: `${Math.min(100, util)}%` }} />
                </div>
                <div className="field-hint">
                  {dueIn !== null ? `Next due date: day ${cc.dueDay} (in ${dueIn} days)` : 'Set due day'} · {cc.txCount} transactions
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      onQuickTransaction({
                        type: 'transfer',
                        accountId: banks[0]?.id,
                        counterpartyAccountId: cc.id,
                        amount: Math.max(0, Math.round(cc.balance)),
                        category: 'Transfer',
                        description: `${cc.name} bill payment`,
                      })
                    }
                  >
                    Pay Bill
                  </button>
                  <button className="btn btn-sm" onClick={() => onQuickTransaction({ type: 'expense', accountId: cc.id })}>
                    + Card Spend
                  </button>
                  <button className="btn btn-sm" onClick={() => setSelectedId(cc.id)}>Ledger</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {showAdd && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowAdd(false)}>
          <form className="modal" onSubmit={handleCreate}>
            <div className="modal-header">
              <h2 className="modal-title">Add Account or Separate Ledger</h2>
              <button type="button" className="btn btn-icon" onClick={() => setShowAdd(false)}><X size={16} /></button>
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Account Type</label>
                <select className="select" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
                  <option value="person_iou">Person / IOU Ledger (e.g. Person A)</option>
                  <option value="org_pool">Organization Money Pool (Segregated)</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="bank">Bank Account</option>
                  <option value="cash">Cash Wallet</option>
                </select>
              </div>
              <div className="field">
                <label>Name</label>
                <input
                  className="input"
                  placeholder={type === 'person_iou' ? 'e.g. Amit (Person B)' : type === 'org_pool' ? 'e.g. Office Trip Pool' : 'Account name'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="field">
                <label>{type === 'credit_card' || type === 'person_iou' ? 'Opening Balance Owed (₹)' : 'Opening Balance (₹)'}</label>
                <input className="input num" type="number" value={initialBalance} onChange={(e) => setInitialBalance(e.target.value)} />
              </div>
              {type === 'credit_card' && (
                <>
                  <div className="field">
                    <label>Credit Limit (₹)</label>
                    <input className="input num" type="number" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Monthly Due Day (1–28)</label>
                    <input className="input num" type="number" min={1} max={28} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
                  </div>
                </>
              )}
              {type === 'person_iou' && (
                <div className="field">
                  <label>Planned Monthly Repayment (₹)</label>
                  <input className="input num" type="number" value={monthlyCommitment} onChange={(e) => setMonthlyCommitment(e.target.value)} />
                </div>
              )}
              <div className="field full">
                <label>Notes</label>
                <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional agreement details or reminder" />
              </div>
            </div>
            {type === 'org_pool' && (
              <div className="banner" style={{ padding: '10px 12px' }}>
                This pool is automatically excluded from your personal Net Worth and spending charts.
              </div>
            )}
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create Ledger</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
