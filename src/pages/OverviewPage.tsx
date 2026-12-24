import React from 'react';
import { ArrowRight, Landmark, ShieldCheck, CreditCard, Users, Building2, TrendingUp, Mic } from 'lucide-react';
import { AccountSummary, AnalysisReport, GoalFund, Transaction } from '../types';
import { formatCompactINR, formatINR, formatPct, formatShortDate, daysUntilDayOfMonth } from '../lib/format';
import { CashflowBarChart, DonutChart } from '../components/Charts';

interface OverviewPageProps {
  report: AnalysisReport;
  accounts: AccountSummary[];
  funds: GoalFund[];
  transactions: Transaction[];
  onNavigate: (tab: string) => void;
  onOpenVoice: () => void;
  onQuickRepay: (tx: Partial<Transaction>) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  report,
  accounts,
  funds,
  transactions,
  onNavigate,
  onOpenVoice,
  onQuickRepay,
}) => {
  const mfVal = report.totalInvestments;
  const recentTx = transactions.slice(0, 6);
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const cards = accounts.filter((a) => a.type === 'credit_card');
  const ious = accounts.filter((a) => a.type === 'person_iou');
  const orgPools = accounts.filter((a) => a.type === 'org_pool');
  const topRec = report.recommendations[0];

  return (
    <div className="content-inner">
      {/* Top KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Personal Net Worth</span>
            <Landmark size={15} color="var(--primary)" />
          </div>
          <div className="kpi-value num">{formatINR(report.netWorth)}</div>
          <div className="kpi-foot">
            Assets {formatCompactINR(report.personalAssets)} − Debt {formatCompactINR(report.personalLiabilities)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>This Month Cashflow</span>
            <TrendingUp size={15} color="var(--success)" />
          </div>
          <div className={`kpi-value num ${report.monthlySavings >= 0 ? 'text-success' : 'text-danger'}`}>
            {formatINR(report.monthlySavings)}
          </div>
          <div className="kpi-foot num">
            In {formatCompactINR(report.monthlyIncome)} · Out {formatCompactINR(report.monthlyExpense)} ({formatPct(report.savingsRatePct, 0)} saved)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Portfolio Value</span>
            <TrendingUp size={15} color="var(--info)" />
          </div>
          <div className="kpi-value num">{formatINR(mfVal)}</div>
          <div className={`kpi-foot num ${report.portfolioGain >= 0 ? 'text-success' : 'text-danger'}`}>
            {report.portfolioGain >= 0 ? '+' : ''}
            {formatINR(report.portfolioGain)} ({formatPct(report.portfolioGainPct)}) overall
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Personal Liabilities</span>
            <CreditCard size={15} color="var(--danger)" />
          </div>
          <div className="kpi-value num text-danger">{formatINR(report.personalLiabilities)}</div>
          <div className="kpi-foot num">
            IOUs {formatCompactINR(report.totalIouOwed)} · Cards {formatCompactINR(report.totalCardDebt)}
          </div>
        </div>
      </div>

      {/* Segregation notice if org pools exist */}
      {report.totalOrgPoolBalance > 0 && (
        <div className="banner">
          <Building2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ flex: 1 }}>
            <strong>{formatINR(report.totalOrgPoolBalance)}</strong> held across {orgPools.length} organization money pool
            {orgPools.length === 1 ? '' : 's'} is <strong>strictly excluded</strong> from your personal Net Worth and cashflow charts.
          </div>
          <button className="btn btn-sm" onClick={() => onNavigate('accounts')}>
            View Pool Ledger <ArrowRight size={13} />
          </button>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid-main-side">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">6-Month Income vs Expenses</h3>
              <p className="card-sub">Personal accounts only (excludes transfers & org pools)</p>
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text-secondary)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: 'var(--primary)' }} /> Income
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: 'var(--danger)' }} /> Expense
              </span>
            </div>
          </div>
          <CashflowBarChart data={report.monthlySeries} />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Asset Mix</h3>
              <p className="card-sub">Liquid cash vs investments</p>
            </div>
            <span className="badge badge-primary">Health {report.overallScore}/100 ({report.grade})</span>
          </div>
          <DonutChart
            centerLabel="Gross Assets"
            centerValue={formatCompactINR(report.personalAssets)}
            segments={[
              { label: 'Liquid Cash & Bank', value: Math.max(0, report.liquidCash), color: 'var(--primary)' },
              { label: 'MF & Stocks', value: Math.max(0, report.totalInvestments), color: 'var(--info)' },
              { label: 'Goal Funds (earmarked)', value: funds.reduce((s, f) => s + f.allocatedAmount, 0), color: 'var(--warning)' },
            ]}
          />
        </div>
      </div>

      {/* Goals + Liabilities/IOU Row */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Goal Funds</h3>
              <p className="card-sub">Dedicated buckets like Emergency & Education</p>
            </div>
            <button className="btn btn-sm" onClick={() => onNavigate('funds')}>Manage</button>
          </div>
          <div className="list-stack">
            {funds.slice(0, 4).map((f) => {
              const pct = f.targetAmount > 0 ? Math.min(100, (f.allocatedAmount / f.targetAmount) * 100) : 0;
              return (
                <div key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ fontWeight: 600 }}>{f.name}</span>
                    <span className="num text-muted">
                      <strong style={{ color: 'var(--text)' }}>{formatINR(f.allocatedAmount)}</strong> / {formatINR(f.targetAmount)}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className={`progress-fill ${pct < 35 ? 'warn' : ''}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            {funds.length === 0 && <div className="empty-state">No funds created yet.</div>}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">IOUs & Credit Cards</h3>
              <p className="card-sub">Separate ledgers with upcoming repayments</p>
            </div>
            <button className="btn btn-sm" onClick={() => onNavigate('accounts')}>All Ledgers</button>
          </div>
          <div className="list-stack">
            {ious.map((iou) => (
              <div key={iou.id} className="list-row">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Users size={14} color="var(--warning)" /> {iou.name}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {iou.payoffMonths != null && iou.balance > 0
                      ? `~${iou.payoffMonths} months left at ${formatINR(iou.monthlyCommitment || 0)}/mo`
                      : 'Settled'}
                  </div>
                </div>
                <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong className="num text-danger">{formatINR(Math.max(0, iou.balance))}</strong>
                  <button
                    className="btn btn-sm"
                    onClick={() =>
                      onQuickRepay({
                        type: 'loan_repayment',
                        amount: iou.monthlyCommitment || 5000,
                        category: 'Loan Repayment',
                        counterpartyAccountId: iou.id,
                        accountId: accounts.find((a) => a.type === 'bank')?.id,
                        description: `Monthly repayment to ${iou.personName || iou.name}`,
                      })
                    }
                  >
                    Repay
                  </button>
                </div>
              </div>
            ))}

            {cards.map((cc) => {
              const dueIn = cc.dueDay ? daysUntilDayOfMonth(cc.dueDay) : null;
              return (
                <div key={cc.id} className="list-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CreditCard size={14} color="var(--info)" /> {cc.name}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {formatPct(cc.utilizationPct || 0, 0)} of {formatCompactINR(cc.creditLimit || 0)} limit
                      {dueIn !== null ? ` · Due in ${dueIn}d` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <strong className="num">{formatINR(Math.max(0, cc.balance))}</strong>
                    <button
                      className="btn btn-sm"
                      onClick={() =>
                        onQuickRepay({
                          type: 'transfer',
                          amount: Math.max(0, Math.round(cc.balance)),
                          category: 'Transfer',
                          counterpartyAccountId: cc.id,
                          accountId: accounts.find((a) => a.type === 'bank')?.id,
                          description: `${cc.name} bill payment`,
                        })
                      }
                    >
                      Pay Bill
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Activity + Top Recommendation */}
      <div className="grid-main-side">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Recent Transactions</h3>
              <p className="card-sub">Latest entries across personal, IOU & org ledgers</p>
            </div>
            <button className="btn btn-sm" onClick={() => onNavigate('transactions')}>View All</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Account</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {recentTx.map((t) => {
                  const isPos = t.type === 'income' || t.type === 'loan_received' || t.type === 'org_inflow' || t.type === 'fund_withdrawal';
                  return (
                    <tr key={t.id}>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{formatShortDate(t.date)}</td>
                      <td>
                        <div style={{ fontWeight: 550 }}>{t.description}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {t.category}
                          {t.voiceRaw ? ' · 🎙 Voice' : ''}
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{accMap.get(t.accountId) || '—'}</td>
                      <td className={`text-right num ${isPos ? 'text-success' : ''}`} style={{ fontWeight: 600 }}>
                        {isPos ? '+' : '−'}
                        {formatINR(t.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={16} color="var(--primary)" /> Top Financial Insight
              </h3>
              <p className="card-sub">Offline rule-based advisor</p>
            </div>
          </div>

          {topRec && (
            <div className="parsed-preview">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="badge badge-warning">{topRec.priority.toUpperCase()} PRIORITY</span>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{topRec.category}</span>
              </div>
              <div style={{ fontWeight: 650, fontSize: 14 }}>{topRec.title}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{topRec.impact}</div>
              <div style={{ fontSize: 12, color: 'var(--primary)', fontWeight: 550 }}>{topRec.action}</div>
            </div>
          )}

          <button className="btn btn-primary" onClick={() => onNavigate('insights')}>
            Open Full Financial Analysis <ArrowRight size={14} />
          </button>

          <button className="btn" onClick={onOpenVoice}>
            <Mic size={14} /> Log a Transaction by Voice
          </button>
        </div>
      </div>
    </div>
  );
};
