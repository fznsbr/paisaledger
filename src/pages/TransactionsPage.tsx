import React, { useMemo, useState } from 'react';
import { Download, Mic, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Account, GoalFund, Transaction, TransactionType } from '../types';
import { formatINR, formatShortDate } from '../lib/format';
import { transactionsToCsv } from '../lib/portfolioCsv';

interface TransactionsPageProps {
  accounts: Account[];
  funds: GoalFund[];
  transactions: Transaction[];
  onAdd: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => void;
  onOpenVoice: () => void;
  onNotify: (msg: string) => void;
}

const TYPE_META: Record<TransactionType, { label: string; badge: string; positive: boolean }> = {
  income: { label: 'Income', badge: 'badge-success', positive: true },
  expense: { label: 'Expense', badge: 'badge-danger', positive: false },
  transfer: { label: 'Transfer', badge: 'badge-info', positive: false },
  loan_received: { label: 'Loan In', badge: 'badge-warning', positive: true },
  loan_repayment: { label: 'Repayment', badge: 'badge-warning', positive: false },
  org_inflow: { label: 'Org Pool +', badge: 'badge-pool', positive: true },
  org_outflow: { label: 'Org Pool −', badge: 'badge-pool', positive: false },
  fund_contribution: { label: 'Goal +', badge: 'badge-primary', positive: false },
  fund_withdrawal: { label: 'Goal −', badge: 'badge-primary', positive: true },
};

export const TransactionsPage: React.FC<TransactionsPageProps> = ({
  accounts,
  funds,
  transactions,
  onAdd,
  onEdit,
  onDelete,
  onOpenVoice,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');

  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const fundMap = useMemo(() => new Map(funds.map((f) => [f.id, f.name])), [funds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (accountFilter !== 'all' && t.accountId !== accountFilter && t.counterpartyAccountId !== accountFilter) return false;
      if (q) {
        const hay = `${t.description} ${t.category} ${accMap.get(t.accountId) || ''} ${t.voiceRaw || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, query, typeFilter, accountFilter, accMap]);

  const handleExport = async () => {
    const csv = transactionsToCsv(filtered, accMap, fundMap);
    const filename = `paisaledger-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    if (window.paisaDesktop?.isElectron) {
      const res = await window.paisaDesktop.exportText({ defaultName: filename, content: csv });
      if (!res.canceled) onNotify(`Exported ${filtered.length} transactions to CSV.`);
    } else {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      onNotify(`Downloaded ${filename}`);
    }
  };

  return (
    <div className="content-inner">
      <div className="card">
        <div className="filter-bar">
          <div className="search-wrap">
            <Search size={15} />
            <input
              className="input"
              placeholder="Search description, category, voice note..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All Types</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
            <option value="transfer">Transfers & Card Bills</option>
            <option value="loan_received">Loans Received (IOU)</option>
            <option value="loan_repayment">Loan Repayments</option>
            <option value="org_inflow">Org Pool Inflows</option>
            <option value="org_outflow">Org Pool Expenses</option>
            <option value="fund_contribution">Goal Fund Allocations</option>
            <option value="fund_withdrawal">Goal Fund Withdrawals</option>
          </select>
          <select className="select" value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)}>
            <option value="all">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <button className="btn" onClick={handleExport}>
            <Download size={14} /> CSV
          </button>
          <button className="btn btn-voice" onClick={onOpenVoice}>
            <Mic size={14} /> Voice
          </button>
          <button className="btn btn-primary" onClick={onAdd}>
            <Plus size={14} /> Add
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Description</th>
                <th>Account / Linked</th>
                <th>Category</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const meta = TYPE_META[t.type];
                const extra = t.counterpartyAccountId
                  ? `→ ${accMap.get(t.counterpartyAccountId) || ''}`
                  : t.fundId
                    ? `→ ${fundMap.get(t.fundId) || ''}`
                    : '';
                return (
                  <tr key={t.id}>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{formatShortDate(t.date)}</td>
                    <td><span className={`badge ${meta.badge}`}>{meta.label}</span></td>
                    <td>
                      <div style={{ fontWeight: 550 }}>{t.description}</div>
                      {t.voiceRaw && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>🎙 “{t.voiceRaw}”</div>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>
                      <div>{accMap.get(t.accountId) || '—'}</div>
                      {extra && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{extra}</div>}
                    </td>
                    <td><span className="badge">{t.category}</span></td>
                    <td className={`text-right num ${meta.positive ? 'text-success' : ''}`} style={{ fontWeight: 650, whiteSpace: 'nowrap' }}>
                      {meta.positive ? '+' : '−'}
                      {formatINR(t.amount)}
                    </td>
                    <td className="text-right" style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn btn-icon btn-sm" onClick={() => onEdit(t)} title="Edit" style={{ marginRight: 6 }}>
                        <Pencil size={13} />
                      </button>
                      <button className="btn btn-icon btn-sm btn-danger" onClick={() => onDelete(t.id)} title="Delete">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state">No transactions match these filters.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
