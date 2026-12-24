import React from 'react';
import { formatCompactINR, formatINR } from '../lib/format';

interface CashflowBarProps {
  data: Array<{ month: string; label: string; income: number; expense: number; savings: number }>;
}

export const CashflowBarChart: React.FC<CashflowBarProps> = ({ data }) => {
  const maxVal = Math.max(1000, ...data.flatMap((d) => [d.income, d.expense]));
  const height = 195;
  const chartBottom = 160;
  const chartTop = 18;
  const usable = chartBottom - chartTop;
  const groupW = 92;
  const width = data.length * groupW + 40;

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: 360, height: 'auto', display: 'block' }}>
        {[0, 0.5, 1].map((tick) => {
          const y = chartBottom - tick * usable;
          return (
            <g key={tick}>
              <line x1={28} x2={width - 8} y1={y} y2={y} stroke="var(--border)" strokeDasharray={tick === 0 ? undefined : '3 4'} />
              <text x={24} y={y + 4} textAnchor="end" fontSize={10.5} fill="var(--text-muted)">
                {formatCompactINR(maxVal * tick)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const cx = 36 + i * groupW + groupW / 2;
          const incH = Math.max(2, (d.income / maxVal) * usable);
          const expH = Math.max(2, (d.expense / maxVal) * usable);
          return (
            <g key={d.month}>
              <rect
                x={cx - 21}
                y={chartBottom - incH}
                width={18}
                height={incH}
                rx={4}
                fill="var(--primary)"
              >
                <title>{`${d.label} Income: ${formatINR(d.income)}`}</title>
              </rect>
              <rect
                x={cx + 3}
                y={chartBottom - expH}
                width={18}
                height={expH}
                rx={4}
                fill="var(--danger)"
                opacity={0.82}
              >
                <title>{`${d.label} Expense: ${formatINR(d.expense)}`}</title>
              </rect>
              <text x={cx} y={chartBottom + 20} textAnchor="middle" fontSize={12} fill="var(--text-secondary)" fontWeight={500}>
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export const DonutChart: React.FC<{ segments: DonutSegment[]; centerLabel: string; centerValue: string }> = ({
  segments,
  centerLabel,
  centerValue,
}) => {
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.value), 0);
  const r = 64;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
      <svg width={164} height={164} viewBox="0 0 164 164" style={{ flexShrink: 0 }}>
        <circle cx={82} cy={82} r={r} fill="none" stroke="var(--bg-muted)" strokeWidth={18} />
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((seg) => {
              const frac = seg.value / total;
              const dash = frac * c;
              const el = (
                <circle
                  key={seg.label}
                  cx={82}
                  cy={82}
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={18}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 82 82)"
                >
                  <title>{`${seg.label}: ${formatINR(seg.value)}`}</title>
                </circle>
              );
              offset += dash;
              return el;
            })}
        <text x={82} y={76} textAnchor="middle" fontSize={11} fill="var(--text-muted)">
          {centerLabel}
        </text>
        <text x={82} y={96} textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--text)" className="num">
          {centerValue}
        </text>
      </svg>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minWidth: 160 }}>
        {segments.map((seg) => (
          <div key={seg.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: seg.color, display: 'inline-block' }} />
              <span>{seg.label}</span>
            </div>
            <div className="num" style={{ fontWeight: 600 }}>
              {formatINR(seg.value)}
              <span style={{ color: 'var(--text-muted)', fontWeight: 400, marginLeft: 6, fontSize: 11.5 }}>
                {total > 0 ? `${((seg.value / total) * 100).toFixed(0)}%` : '0%'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const ScoreRing: React.FC<{ score: number; grade: string }> = ({ score, grade }) => {
  const r = 54;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const stroke = score >= 72 ? 'var(--primary)' : score >= 50 ? 'var(--warning)' : 'var(--danger)';

  return (
    <svg width={136} height={136} viewBox="0 0 136 136" style={{ flexShrink: 0 }}>
      <circle cx={68} cy={68} r={r} fill="none" stroke="var(--bg-muted)" strokeWidth={12} />
      <circle
        cx={68}
        cy={68}
        r={r}
        fill="none"
        stroke={stroke}
        strokeWidth={12}
        strokeLinecap="round"
        strokeDasharray={`${pct * c} ${c}`}
        transform="rotate(-90 68 68)"
      />
      <text x={68} y={64} textAnchor="middle" fontSize={28} fontWeight={700} fill="var(--text)" className="num">
        {score}
      </text>
      <text x={68} y={84} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={stroke}>
        Grade {grade}
      </text>
    </svg>
  );
};
