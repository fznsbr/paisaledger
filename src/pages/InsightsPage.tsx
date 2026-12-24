import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Lightbulb } from 'lucide-react';
import { AnalysisReport } from '../types';
import { formatINR, formatPct } from '../lib/format';
import { ScoreRing } from '../components/Charts';

interface InsightsPageProps {
  report: AnalysisReport;
}

export const InsightsPage: React.FC<InsightsPageProps> = ({ report }) => {
  const [extraMonthlyRepay, setExtraMonthlyRepay] = useState(3000);
  const [extraMonthlySip, setExtraMonthlySip] = useState(5000);
  const [sipYears, setSipYears] = useState(10);
  const [expectedReturn, setExpectedReturn] = useState(11);

  // Loan payoff simulator (interest-free personal IOU + card debt)
  const basePayoffPace = 10000;
  const totalDebt = report.personalLiabilities;
  const baseMonths = totalDebt > 0 ? Math.ceil(totalDebt / basePayoffPace) : 0;
  const fasterMonths = totalDebt > 0 ? Math.ceil(totalDebt / (basePayoffPace + extraMonthlyRepay)) : 0;

  // SIP future value calculator: FV = P * [((1 + r)^n - 1) / r] * (1 + r)
  const r = expectedReturn / 100 / 12;
  const n = sipYears * 12;
  const sipFutureValue = r > 0 ? extraMonthlySip * (((Math.pow(1 + r, n) - 1) / r) * (1 + r)) : extraMonthlySip * n;
  const sipInvested = extraMonthlySip * n;

  return (
    <div className="content-inner">
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 26, flexWrap: 'wrap' }}>
        <ScoreRing score={report.overallScore} grade={report.grade} />
        <div style={{ flex: 1, minWidth: 240 }}>
          <span className="badge badge-primary">100% Offline Rule-Based Financial Advisor</span>
          <h2 style={{ margin: '8px 0 4px', fontSize: 21, letterSpacing: '-0.02em' }}>
            Your Financial Health Score is {report.overallScore}/100
          </h2>
          <p className="card-sub" style={{ fontSize: 13.5 }}>
            Evaluated locally across savings rate ({formatPct(report.savingsRatePct)}), emergency runway (
            {report.emergencyFundMonths.toFixed(1)} mo), credit utilization ({formatPct(report.cardUtilizationPct)}),
            debt load, and portfolio diversification. Zero data leaves your machine.
          </p>
        </div>
      </div>

      {/* Health Checks */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Score Breakdown</h3>
            <p className="card-sub">Transparent checks with exact benchmarks</p>
          </div>
        </div>
        <div className="list-stack">
          {report.checks.map((chk) => (
            <div key={chk.id} className="list-row" style={{ alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flex: 1 }}>
                {chk.status === 'good' ? (
                  <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0, marginTop: 2 }} />
                ) : chk.status === 'warn' ? (
                  <AlertTriangle size={18} color="var(--warning)" style={{ flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <Info size={18} color="var(--danger)" style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <div>
                  <div style={{ fontWeight: 650 }}>
                    {chk.title}{' '}
                    <span className={`badge ${chk.status === 'good' ? 'badge-success' : chk.status === 'warn' ? 'badge-warning' : 'badge-danger'}`} style={{ marginLeft: 6 }}>
                      {chk.metric} (target {chk.target})
                    </span>
                  </div>
                  <div className="card-sub">{chk.detail}</div>
                </div>
              </div>
              <strong className="num" style={{ whiteSpace: 'nowrap' }}>
                {chk.score} / {chk.maxScore}
              </strong>
            </div>
          ))}
        </div>
      </div>

      {/* Recommendations + Top Spending Categories */}
      <div className="grid-main-side">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Lightbulb size={16} color="var(--primary)" /> Actionable Suggestions
              </h3>
              <p className="card-sub">Ordered by financial impact</p>
            </div>
          </div>
          <div className="list-stack">
            {report.recommendations.map((rec) => (
              <div key={rec.id} className="parsed-preview" style={{ gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className={`badge ${rec.priority === 'high' ? 'badge-danger' : rec.priority === 'medium' ? 'badge-warning' : 'badge-info'}`}>
                    {rec.priority.toUpperCase()}
                  </span>
                  <span className="field-hint">{rec.category}</span>
                </div>
                <div style={{ fontWeight: 650, fontSize: 14 }}>{rec.title}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{rec.impact}</div>
                <div style={{ fontSize: 12.5, color: 'var(--primary)', fontWeight: 550 }}>Next step: {rec.action}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Top Spending Categories</h3>
              <p className="card-sub">Where your money is going most</p>
            </div>
          </div>
          <div className="list-stack">
            {report.topExpenseCategories.map((c) => (
              <div key={c.category} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ fontWeight: 550 }}>{c.category}</span>
                  <span className="num">
                    <strong>{formatINR(c.amount)}</strong>{' '}
                    <span className="text-muted">({formatPct(c.sharePct, 0)})</span>
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill info" style={{ width: `${Math.min(100, c.sharePct)}%` }} />
                </div>
              </div>
            ))}
            {report.topExpenseCategories.length === 0 && (
              <div className="empty-state">Log expenses to see category breakdowns.</div>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Simulators */}
      <div className="grid-2">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h3 className="card-title">Debt-Free Payoff Simulator</h3>
            <p className="card-sub">See how extra monthly payments clear your {formatINR(totalDebt)} total liabilities</p>
          </div>
          <div className="field">
            <label>Extra monthly repayment: <strong className="num">{formatINR(extraMonthlyRepay)}/mo</strong></label>
            <input
              type="range"
              min={0}
              max={25000}
              step={1000}
              value={extraMonthlyRepay}
              onChange={(e) => setExtraMonthlyRepay(Number(e.target.value))}
              style={{ accentColor: 'var(--primary)' }}
            />
          </div>
          <div className="grid-2">
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-muted)' }}>
              <div className="field-hint">At ₹10,000/mo baseline</div>
              <strong className="num" style={{ fontSize: 20 }}>{baseMonths} months</strong>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--primary-soft)' }}>
              <div className="field-hint" style={{ color: 'var(--primary)' }}>With +{formatINR(extraMonthlyRepay)}/mo</div>
              <strong className="num text-primary" style={{ fontSize: 20 }}>
                {fasterMonths} months {baseMonths > fasterMonths ? `(${baseMonths - fasterMonths} sooner)` : ''}
              </strong>
            </div>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h3 className="card-title">Extra SIP Wealth Projector</h3>
            <p className="card-sub">Estimate future value of channeling monthly savings into Mutual Funds</p>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Monthly SIP: <strong className="num">{formatINR(extraMonthlySip)}</strong></label>
              <input type="range" min={1000} max={50000} step={1000} value={extraMonthlySip} onChange={(e) => setExtraMonthlySip(Number(e.target.value))} style={{ accentColor: 'var(--primary)' }} />
            </div>
            <div className="field">
              <label>Horizon: <strong className="num">{sipYears} yrs</strong></label>
              <input type="range" min={3} max={25} step={1} value={sipYears} onChange={(e) => setSipYears(Number(e.target.value))} style={{ accentColor: 'var(--primary)' }} />
            </div>
            <div className="field full">
              <label>Expected annual return: <strong className="num">{expectedReturn}% p.a.</strong></label>
              <input type="range" min={6} max={16} step={0.5} value={expectedReturn} onChange={(e) => setExpectedReturn(Number(e.target.value))} style={{ accentColor: 'var(--primary)' }} />
            </div>
          </div>
          <div className="grid-2">
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-muted)' }}>
              <div className="field-hint">Total Invested</div>
              <strong className="num" style={{ fontSize: 18 }}>{formatINR(sipInvested)}</strong>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--success-soft)' }}>
              <div className="field-hint text-success">Estimated Corpus ({expectedReturn}% p.a.)</div>
              <strong className="num text-success" style={{ fontSize: 18 }}>{formatINR(sipFutureValue)}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
