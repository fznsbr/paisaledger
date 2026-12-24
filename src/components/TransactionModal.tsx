import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Account, GoalFund, Transaction, TransactionType } from '../types';
import { todayISO, uid } from '../lib/format';

interface TransactionModalProps {
  accounts: Account[];
  funds: GoalFund[];
  initial?: Partial<Transaction>;
  onClose: () => void;
  onSave: (tx: Transaction) => void;
}

const CATEGORIES = [
  'Groceries',
  'Dining & Coffee',
  'Rent & Housing',
  'Utilities & Bills',
  'Fuel & Transport',
  'Healthcare',
  'Education',
  'Shopping',
  'Entertainment',
  'Insurance',
  'Salary',
  'Freelance & Bonus',
  'Loan Repayment',
  'Organization Event',
  'Savings Goal',
  'Transfer',
  'General',
];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  accounts,
  funds,
  initial,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<TransactionType>(initial?.type || 'expense');
  const [amount, setAmount] = useState(initial?.amount ? String(initial.amount) : '');
  const [date, setDate] = useState(initial?.date || todayISO());
  const [category, setCategory] = useState(initial?.category || 'Groceries');
  const [accountId, setAccountId] = useState(initial?.accountId || accounts[0]?.id || '');
  const [counterpartyAccountId, setCounterpartyAccountId] = useState(initial?.counterpartyAccountId || '');
  const [fundId, setFundId] = useState(initial?.fundId || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [error, setError] = useState('');

  const needsCounterparty = type === 'transfer' || type === 'loan_received' || type === 'loan_repayment';
  const needsFund = type === 'fund_contribution' || type === 'fund_withdrawal';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid amount greater than 0.');
      return;
    }
    if (!accountId) {
      setError('Select an account.');
      return;
    }
    onSave({
      id: initial?.id || uid('tx'),
      date,
      type,
      amount: Math.round(num),
      category,
      description: description.trim() || `${category} entry`,
      accountId,
      counterpartyAccountId: needsCounterparty && counterpartyAccountId ? counterpartyAccountId : undefined,
      fundId: needsFund && fundId ? fundId : undefined,
      voiceRaw: initial?.voiceRaw,
      createdAt: initial?.createdAt || new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{initial?.id ? 'Edit Transaction' : 'Add Transaction'}</h2>
            <p className="card-sub">Log personal, IOU, credit card, goal fund, or org-pool activity.</p>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {error && <div className="banner warn" style={{ padding: '9px 12px' }}>{error}</div>}

        <div className="form-grid">
          <div className="field">
            <label>Type</label>
            <select className="select" value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="transfer">Transfer / Credit Card Bill</option>
              <option value="loan_received">Borrowed Money (IOU +)</option>
              <option value="loan_repayment">Repaid Loan (IOU -)</option>
              <option value="org_inflow">Org Pool Collection (+)</option>
              <option value="org_outflow">Org Pool Expense (-)</option>
              <option value="fund_contribution">Allocate to Goal Fund</option>
              <option value="fund_withdrawal">Withdraw from Goal Fund</option>
            </select>
          </div>
          <div className="field">
            <label>Amount (₹)</label>
            <input
              className="input num"
              type="number"
              min={1}
              step="1"
              placeholder="e.g. 2500"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </div>
          <div className="field">
            <label>Date</label>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="field">
            <label>Category</label>
            <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>{type === 'org_inflow' || type === 'org_outflow' ? 'Organization Pool' : 'Account'}</label>
            <select className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          {needsCounterparty && (
            <div className="field">
              <label>{type === 'transfer' ? 'To Account / Card' : 'Person A / IOU Account'}</label>
              <select
                className="select"
                value={counterpartyAccountId}
                onChange={(e) => setCounterpartyAccountId(e.target.value)}
              >
                <option value="">— Select —</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          )}
          {needsFund && (
            <div className="field">
              <label>Goal Fund</label>
              <select className="select" value={fundId} onChange={(e) => setFundId(e.target.value)}>
                <option value="">— Select Fund —</option>
                {funds.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="field full">
            <label>Description</label>
            <input
              className="input"
              placeholder="Short memo or details"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">
            {initial?.id ? 'Save Changes' : 'Add Transaction'}
          </button>
        </div>
      </form>
    </div>
  );
};
