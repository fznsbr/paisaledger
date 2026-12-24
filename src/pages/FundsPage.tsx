import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2, X } from 'lucide-react';
import { GoalFund } from '../types';
import { formatINR, formatShortDate, offsetDaysISO, uid } from '../lib/format';

interface FundsPageProps {
  funds: GoalFund[];
  onSaveFund: (fund: GoalFund) => void;
  onDeleteFund: (id: string) => void;
  onAdjustFund: (fundId: string, delta: number, label: string) => void;
}

export const FundsPage: React.FC<FundsPageProps> = ({ funds, onSaveFund, onDeleteFund, onAdjustFund }) => {
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Safety Net');
  const [target, setTarget] = useState('');
  const [allocated, setAllocated] = useState('0');
  const [monthly, setMonthly] = useState('5000');
  const [targetDate, setTargetDate] = useState(offsetDaysISO(365));
  const [priority, setPriority] = useState<GoalFund['priority']>('high');
  const [notes, setNotes] = useState('');

  const [adjusting, setAdjusting] = useState<{ fund: GoalFund; sign: 1 | -1 } | null>(null);
  const [adjustAmt, setAdjustAmt] = useState('5000');

  const totalTarget = funds.reduce((s, f) => s + f.targetAmount, 0);
  const totalSaved = funds.reduce((s, f) => s + f.allocatedAmount, 0);
  const totalMonthly = funds.reduce((s, f) => s + f.monthlyContribution, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmount = Number.parseFloat(target);
    if (!name.trim() || !Number.isFinite(targetAmount) || targetAmount <= 0) return;
    onSaveFund({
      id: uid('fund'),
      name: name.trim(),
      category,
      targetAmount: Math.round(targetAmount),
      allocatedAmount: Math.max(0, Math.round(Number.parseFloat(allocated) || 0)),
      monthlyContribution: Math.max(0, Math.round(Number.parseFloat(monthly) || 0)),
      targetDate,
      priority,
      notes: notes.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setName('');
    setTarget('');
    setAllocated('0');
    setNotes('');
    setShowModal(false);
  };

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    const amt = Math.round(Number.parseFloat(adjustAmt) || 0);
    if (amt <= 0) return;
    onAdjustFund(
      adjusting.fund.id,
      adjusting.sign * amt,
      adjusting.sign > 0 ? `Allocated to ${adjusting.fund.name}` : `Withdrawn from ${adjusting.fund.name}`
    );
    setAdjusting(null);
  };

  return (
    <div className="content-inner">
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="kpi-card">
          <div className="kpi-label">Total Allocated Across Funds</div>
          <div className="kpi-value num text-success">{formatINR(totalSaved)}</div>
          <div className="kpi-foot">{funds.length} active goal buckets</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Combined Target</div>
          <div className="kpi-value num">{formatINR(totalTarget)}</div>
          <div className="kpi-foot">
            {totalTarget > 0 ? `${((totalSaved / totalTarget) * 100).toFixed(1)}% funded overall` : '—'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Monthly Planned Contribution</div>
          <div className="kpi-value num">{formatINR(totalMonthly)}</div>
          <div className="kpi-foot">Across emergency, education & life goals</div>
        </div>
      </div>

      <div className="section-heading">
        <h2>Dedicated Funds & Goal Buckets</h2>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={14} /> Create New Fund
        </button>
      </div>

      <div className="grid-3">
        {funds.map((f) => {
          const remaining = Math.max(0, f.targetAmount - f.allocatedAmount);
          const pct = f.targetAmount > 0 ? Math.min(100, (f.allocatedAmount / f.targetAmount) * 100) : 0;
          const monthsLeft =
            remaining === 0 ? 0 : f.monthlyContribution > 0 ? Math.ceil(remaining / f.monthlyContribution) : null;

          return (
            <div key={f.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <span className={`badge ${f.priority === 'high' ? 'badge-primary' : f.priority === 'medium' ? 'badge-info' : ''}`}>
                    {f.category}
                  </span>
                  <h3 className="card-title" style={{ marginTop: 8, fontSize: 16 }}>{f.name}</h3>
                </div>
                <button className="btn btn-icon btn-sm btn-danger" onClick={() => onDeleteFund(f.id)} title="Delete fund">
                  <Trash2 size={13} />
                </button>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <strong className="num" style={{ fontSize: 20 }}>{formatINR(f.allocatedAmount)}</strong>
                  <span className="num text-muted" style={{ fontSize: 13 }}>{pct.toFixed(0)}%</span>
                </div>
                <div className="progress-track">
                  <div className={`progress-fill ${pct < 30 ? 'warn' : ''}`} style={{ width: `${pct}%` }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                  <span>Target {formatINR(f.targetAmount)}</span>
                  <span>{remaining === 0 ? 'Goal reached!' : `${formatINR(remaining)} to go`}</span>
                </div>
              </div>

              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div>Monthly pace: <strong className="num">{formatINR(f.monthlyContribution)}/mo</strong></div>
                <div>
                  Projected:{' '}
                  <strong>
                    {monthsLeft === 0
                      ? 'Funded'
                      : monthsLeft != null
                        ? `~${monthsLeft} months`
                        : 'Set monthly pace'}
                  </strong>{' '}
                  · Target date {formatShortDate(f.targetDate)}
                </div>
                {f.notes && <div style={{ color: 'var(--text-muted)', marginTop: 3 }}>{f.notes}</div>}
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => { setAdjusting({ fund: f, sign: 1 }); setAdjustAmt(String(f.monthlyContribution || 5000)); }}>
                  <ArrowDownLeft size={13} /> Allocate
                </button>
                <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => { setAdjusting({ fund: f, sign: -1 }); setAdjustAmt('5000'); }}>
                  <ArrowUpRight size={13} /> Withdraw
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowModal(false)}>
          <form className="modal" onSubmit={handleCreate}>
            <div className="modal-header">
              <h2 className="modal-title">Create Goal Fund</h2>
              <button type="button" className="btn btn-icon" onClick={() => setShowModal(false)}><X size={16} /></button>
            </div>
            <div className="form-grid">
              <div className="field full">
                <label>Fund Name</label>
                <input className="input" placeholder="e.g. Children's Education Fund" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
              </div>
              <div className="field">
                <label>Category</label>
                <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="Safety Net">Safety Net</option>
                  <option value="Education">Education</option>
                  <option value="Housing">Housing</option>
                  <option value="Retirement">Retirement</option>
                  <option value="Healthcare">Healthcare</option>
                  <option value="Lifestyle">Lifestyle</option>
                </select>
              </div>
              <div className="field">
                <label>Priority</label>
                <select className="select" value={priority} onChange={(e) => setPriority(e.target.value as GoalFund['priority'])}>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div className="field">
                <label>Target Amount (₹)</label>
                <input className="input num" type="number" min={100} value={target} onChange={(e) => setTarget(e.target.value)} required />
              </div>
              <div className="field">
                <label>Already Saved (₹)</label>
                <input className="input num" type="number" min={0} value={allocated} onChange={(e) => setAllocated(e.target.value)} />
              </div>
              <div className="field">
                <label>Monthly Contribution (₹)</label>
                <input className="input num" type="number" min={0} value={monthly} onChange={(e) => setMonthly(e.target.value)} />
              </div>
              <div className="field">
                <label>Target Date</label>
                <input className="input" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
              </div>
              <div className="field full">
                <label>Notes (optional)</label>
                <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Where this corpus is parked (FD, Liquid Fund, etc.)" />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create Fund</button>
            </div>
          </form>
        </div>
      )}

      {adjusting && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setAdjusting(null)}>
          <form className="modal" style={{ maxWidth: 420 }} onSubmit={handleAdjustSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">
                {adjusting.sign > 0 ? 'Allocate to' : 'Withdraw from'} {adjusting.fund.name}
              </h2>
              <button type="button" className="btn btn-icon" onClick={() => setAdjusting(null)}><X size={16} /></button>
            </div>
            <div className="field">
              <label>Amount (₹)</label>
              <input className="input num" type="number" min={1} value={adjustAmt} onChange={(e) => setAdjustAmt(e.target.value)} autoFocus />
              <span className="field-hint">
                Also logs a matching fund transaction against your primary bank account.
              </span>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setAdjusting(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">
                {adjusting.sign > 0 ? 'Confirm Allocation' : 'Confirm Withdrawal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
