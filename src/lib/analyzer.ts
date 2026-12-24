import {
  Account,
  AccountSummary,
  AnalysisReport,
  DatabaseState,
  HealthCheck,
  Recommendation,
  Transaction,
} from '../types';
import { formatINR, formatPct, monthKey, monthLabel } from './format';

export function computeAccountSummaries(
  accounts: Account[],
  transactions: Transaction[]
): AccountSummary[] {
  return accounts.map((acc) => {
    let balance = acc.initialBalance;
    let totalInflow = 0;
    let totalOutflow = 0;
    let txCount = 0;

    for (const tx of transactions) {
      const touchesPrimary = tx.accountId === acc.id;
      const touchesCounter = tx.counterpartyAccountId === acc.id;
      if (!touchesPrimary && !touchesCounter) continue;
      txCount += 1;

      if (acc.type === 'bank' || acc.type === 'cash') {
        if (touchesPrimary) {
          if (tx.type === 'income' || tx.type === 'loan_received' || tx.type === 'fund_withdrawal') {
            balance += tx.amount;
            totalInflow += tx.amount;
          } else if (
            tx.type === 'expense' ||
            tx.type === 'transfer' ||
            tx.type === 'loan_repayment' ||
            tx.type === 'fund_contribution'
          ) {
            balance -= tx.amount;
            totalOutflow += tx.amount;
          }
        }
        if (touchesCounter && tx.type === 'transfer') {
          balance += tx.amount;
          totalInflow += tx.amount;
        }
      } else if (acc.type === 'credit_card') {
        // Positive balance = amount currently owed on the card
        if (touchesPrimary && tx.type === 'expense') {
          balance += tx.amount;
          totalInflow += tx.amount; // new spend added to liability
        } else if (touchesCounter && tx.type === 'transfer') {
          balance -= tx.amount;
          totalOutflow += tx.amount; // bill paid down
        } else if (touchesPrimary && tx.type === 'income') {
          balance -= tx.amount; // refund/cashback
          totalOutflow += tx.amount;
        }
      } else if (acc.type === 'person_iou') {
        // Positive balance = money you still owe this person
        if (touchesCounter && tx.type === 'loan_received') {
          balance += tx.amount;
          totalInflow += tx.amount;
        } else if (touchesPrimary && tx.type === 'loan_received') {
          balance += tx.amount;
          totalInflow += tx.amount;
        } else if (touchesCounter && tx.type === 'loan_repayment') {
          balance -= tx.amount;
          totalOutflow += tx.amount;
        } else if (touchesPrimary && tx.type === 'loan_repayment') {
          balance -= tx.amount;
          totalOutflow += tx.amount;
        }
      } else if (acc.type === 'org_pool') {
        // Segregated organization pool — positive balance = remaining funds available
        if (touchesPrimary && tx.type === 'org_inflow') {
          balance += tx.amount;
          totalInflow += tx.amount;
        } else if (touchesPrimary && tx.type === 'org_outflow') {
          balance -= tx.amount;
          totalOutflow += tx.amount;
        } else if (touchesCounter && tx.type === 'transfer') {
          balance += tx.amount;
          totalInflow += tx.amount;
        } else if (touchesPrimary && tx.type === 'transfer') {
          balance -= tx.amount;
          totalOutflow += tx.amount;
        }
      }
    }

    const utilizationPct =
      acc.type === 'credit_card' && acc.creditLimit && acc.creditLimit > 0
        ? Math.max(0, (Math.max(0, balance) / acc.creditLimit) * 100)
        : undefined;

    const payoffMonths =
      acc.type === 'person_iou' && balance > 0 && acc.monthlyCommitment && acc.monthlyCommitment > 0
        ? Math.ceil(balance / acc.monthlyCommitment)
        : acc.type === 'person_iou' && balance <= 0
          ? 0
          : null;

    return {
      ...acc,
      balance,
      totalInflow,
      totalOutflow,
      txCount,
      utilizationPct,
      payoffMonths,
    };
  });
}

function lastSixMonthKeys(): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    keys.push(`${y}-${m}`);
  }
  return keys;
}

export function analyzeFinances(state: DatabaseState): AnalysisReport {
  const summaries = computeAccountSummaries(state.accounts, state.transactions);

  const liquidCash = summaries
    .filter((a) => (a.type === 'bank' || a.type === 'cash') && a.includeInNetWorth)
    .reduce((sum, a) => sum + a.balance, 0);

  const totalCardDebt = summaries
    .filter((a) => a.type === 'credit_card')
    .reduce((sum, a) => sum + Math.max(0, a.balance), 0);

  const totalCardLimit = summaries
    .filter((a) => a.type === 'credit_card')
    .reduce((sum, a) => sum + (a.creditLimit || 0), 0);

  const cardUtilizationPct = totalCardLimit > 0 ? (totalCardDebt / totalCardLimit) * 100 : 0;

  const totalIouOwed = summaries
    .filter((a) => a.type === 'person_iou')
    .reduce((sum, a) => sum + Math.max(0, a.balance), 0);

  // Strictly segregated: org pools NEVER inflate personal net worth
  const totalOrgPoolBalance = summaries
    .filter((a) => a.type === 'org_pool')
    .reduce((sum, a) => sum + a.balance, 0);

  const totalInvestedCost = state.holdings.reduce((sum, h) => sum + h.units * h.avgCost, 0);
  const totalInvestments = state.holdings.reduce((sum, h) => sum + h.units * h.currentPrice, 0);
  const portfolioGain = totalInvestments - totalInvestedCost;
  const portfolioGainPct = totalInvestedCost > 0 ? (portfolioGain / totalInvestedCost) * 100 : 0;

  const personalAssets = liquidCash + totalInvestments;
  const personalLiabilities = totalCardDebt + totalIouOwed;
  const netWorth = personalAssets - personalLiabilities;

  // Build 6-month series (personal cashflow only — exclude org pools!)
  const months = lastSixMonthKeys();
  const monthlySeries = months.map((ym) => {
    let income = 0;
    let expense = 0;
    for (const tx of state.transactions) {
      if (monthKey(tx.date) !== ym) continue;
      if (tx.type === 'income') income += tx.amount;
      if (tx.type === 'expense') expense += tx.amount;
    }
    return {
      month: ym,
      label: monthLabel(ym),
      income,
      expense,
      savings: income - expense,
    };
  });

  const currentMonthKey = months[months.length - 1];
  const currentBucket = monthlySeries[monthlySeries.length - 1];
  const monthlyIncome = currentBucket.income;
  const monthlyExpense = currentBucket.expense;
  const monthlySavings = monthlyIncome - monthlyExpense;
  const savingsRatePct = monthlyIncome > 0 ? (monthlySavings / monthlyIncome) * 100 : 0;

  // Average monthly personal expense across active months (for emergency runway)
  const activeExpenseMonths = monthlySeries.filter((m) => m.expense > 0);
  const avgMonthlyExpense =
    activeExpenseMonths.length > 0
      ? activeExpenseMonths.reduce((s, m) => s + m.expense, 0) / activeExpenseMonths.length
      : monthlyExpense || 1;

  const emergencyFund = state.funds.find((f) => /emergency/i.test(f.name));
  const emergencyPool = emergencyFund ? emergencyFund.allocatedAmount : Math.max(0, liquidCash);
  const emergencyFundMonths = avgMonthlyExpense > 0 ? emergencyPool / avgMonthlyExpense : 0;

  // Expense categories in current month (fallback to all if current month empty)
  const catMap = new Map<string, number>();
  const relevantExpenses = state.transactions.filter(
    (t) => t.type === 'expense' && monthKey(t.date) === currentMonthKey
  );
  const expenseSource = relevantExpenses.length > 0
    ? relevantExpenses
    : state.transactions.filter((t) => t.type === 'expense');

  const totalCatExpense = expenseSource.reduce((s, t) => s + t.amount, 0);
  for (const tx of expenseSource) {
    catMap.set(tx.category, (catMap.get(tx.category) || 0) + tx.amount);
  }
  const topExpenseCategories = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([category, amount]) => ({
      category,
      amount,
      sharePct: totalCatExpense > 0 ? (amount / totalCatExpense) * 100 : 0,
    }));

  // --- Deterministic Health Checks (total = 100 pts) ---
  const checks: HealthCheck[] = [];
  const recommendations: Recommendation[] = [];

  // 1. Savings Rate (25 pts)
  const savingsScore =
    savingsRatePct >= 30 ? 25 : savingsRatePct >= 20 ? 21 : savingsRatePct >= 10 ? 14 : savingsRatePct > 0 ? 8 : 2;
  checks.push({
    id: 'savings_rate',
    title: 'Monthly Savings Rate',
    status: savingsRatePct >= 20 ? 'good' : savingsRatePct >= 10 ? 'warn' : 'critical',
    metric: formatPct(savingsRatePct),
    target: '≥ 20%',
    detail:
      monthlyIncome > 0
        ? `Saved ${formatINR(monthlySavings)} out of ${formatINR(monthlyIncome)} income this month.`
        : 'Log this month’s income to calculate an accurate savings rate.',
    score: savingsScore,
    maxScore: 25,
  });

  if (monthlyIncome > 0 && savingsRatePct < 20) {
    const gap = Math.round(monthlyIncome * 0.2 - monthlySavings);
    recommendations.push({
      id: 'rec_savings',
      priority: savingsRatePct < 10 ? 'high' : 'medium',
      category: 'Cashflow',
      title: `Boost monthly savings by ${formatINR(gap)}`,
      impact: `Moves your savings rate from ${formatPct(savingsRatePct)} to the 20% benchmark.`,
      action: topExpenseCategories[0]
        ? `Review ${topExpenseCategories[0].category} (${formatINR(topExpenseCategories[0].amount)}) for easy discretionary trims.`
        : 'Set an automatic transfer to a Goal Fund on salary day.',
    });
  }

  // 2. Emergency Fund Runway (25 pts)
  const efScore =
    emergencyFundMonths >= 6 ? 25 : emergencyFundMonths >= 3 ? 18 : emergencyFundMonths >= 1.5 ? 11 : 4;
  checks.push({
    id: 'emergency_runway',
    title: 'Emergency Fund Runway',
    status: emergencyFundMonths >= 6 ? 'good' : emergencyFundMonths >= 3 ? 'warn' : 'critical',
    metric: `${emergencyFundMonths.toFixed(1)} months`,
    target: '≥ 6 months',
    detail: `${formatINR(emergencyPool)} set aside vs ~${formatINR(avgMonthlyExpense)}/mo average expenses.`,
    score: efScore,
    maxScore: 25,
  });

  if (emergencyFundMonths < 6) {
    const targetAmt = Math.round(avgMonthlyExpense * 6);
    const shortfall = Math.max(0, targetAmt - emergencyPool);
    recommendations.push({
      id: 'rec_ef',
      priority: emergencyFundMonths < 3 ? 'high' : 'medium',
      category: 'Goal Funds',
      title: `Top up Emergency Fund by ${formatINR(shortfall)}`,
      impact: `Reaches a full 6-month buffer (${formatINR(targetAmt)}) against income shocks.`,
      action: `Add ${formatINR(Math.ceil(shortfall / 12))}/month to reach target within 12 months.`,
    });
  }

  // 3. Credit Card Utilization (20 pts)
  const ccScore =
    totalCardLimit === 0
      ? 18
      : cardUtilizationPct <= 20
        ? 20
        : cardUtilizationPct <= 30
          ? 16
          : cardUtilizationPct <= 50
            ? 10
            : 4;
  checks.push({
    id: 'cc_utilization',
    title: 'Credit Card Utilization',
    status: totalCardLimit === 0 || cardUtilizationPct <= 30 ? 'good' : cardUtilizationPct <= 50 ? 'warn' : 'critical',
    metric: totalCardLimit > 0 ? formatPct(cardUtilizationPct) : 'No cards',
    target: '≤ 30%',
    detail:
      totalCardLimit > 0
        ? `${formatINR(totalCardDebt)} outstanding across ${formatINR(totalCardLimit)} total credit limit.`
        : 'Add your credit cards under Accounts to track limits and due dates.',
    score: ccScore,
    maxScore: 20,
  });

  if (cardUtilizationPct > 30 && totalCardLimit > 0) {
    const paydown = Math.round(totalCardDebt - totalCardLimit * 0.25);
    recommendations.push({
      id: 'rec_cc',
      priority: cardUtilizationPct > 50 ? 'high' : 'medium',
      category: 'Credit Cards',
      title: `Pay down ${formatINR(paydown)} on credit cards`,
      impact: `Brings utilization below 25%, helping credit score and avoiding 36%+ APR interest.`,
      action: 'Clear highest-utilization card balance before statement generation day.',
    });
  }

  // 4. Debt-to-Asset / IOU Load (15 pts)
  const debtRatio = personalAssets > 0 ? (personalLiabilities / personalAssets) * 100 : personalLiabilities > 0 ? 100 : 0;
  const debtScore = debtRatio <= 15 ? 15 : debtRatio <= 35 ? 11 : debtRatio <= 60 ? 7 : 3;
  checks.push({
    id: 'debt_ratio',
    title: 'Debt-to-Assets Ratio',
    status: debtRatio <= 20 ? 'good' : debtRatio <= 45 ? 'warn' : 'critical',
    metric: formatPct(debtRatio),
    target: '≤ 20%',
    detail: `Total liabilities ${formatINR(personalLiabilities)} (IOUs ${formatINR(totalIouOwed)} + Cards ${formatINR(totalCardDebt)}).`,
    score: debtScore,
    maxScore: 15,
  });

  const activeIous = summaries.filter((a) => a.type === 'person_iou' && a.balance > 0);
  for (const iou of activeIous) {
    if (!iou.monthlyCommitment || iou.monthlyCommitment <= 0) {
      recommendations.push({
        id: `rec_iou_${iou.id}`,
        priority: 'medium',
        category: 'Personal IOUs',
        title: `Set a monthly repayment plan for ${iou.name}`,
        impact: `Tracks exact payoff timeline for the ${formatINR(iou.balance)} balance owed.`,
        action: 'Edit the account to add a monthly repayment commitment.',
      });
    } else if (iou.balance > 0) {
      recommendations.push({
        id: `rec_iou_pace_${iou.id}`,
        priority: 'low',
        category: 'Personal IOUs',
        title: `${iou.name}: ~${iou.payoffMonths} months left at ${formatINR(iou.monthlyCommitment)}/mo`,
        impact: `Adding ₹2,000/mo extra cuts payoff to ${Math.ceil(iou.balance / (iou.monthlyCommitment + 2000))} months.`,
        action: 'Record each repayment via Voice Command: "Paid 10000 back to ' + (iou.personName || iou.name) + '".',
      });
    }
  }

  // 5. Investment Diversification & Allocation (15 pts)
  const mfValue = state.holdings.filter((h) => h.kind === 'mutual_fund').reduce((s, h) => s + h.units * h.currentPrice, 0);
  const stockValue = state.holdings.filter((h) => h.kind === 'stock').reduce((s, h) => s + h.units * h.currentPrice, 0);
  const invTotal = mfValue + stockValue;
  const maxSingleHolding = state.holdings.reduce((max, h) => Math.max(max, h.units * h.currentPrice), 0);
  const maxConcentration = invTotal > 0 ? (maxSingleHolding / invTotal) * 100 : 0;
  const monthlySipTotal = state.holdings.reduce((s, h) => s + (h.sipAmount || 0), 0);
  const invScore =
    state.holdings.length === 0
      ? 3
      : state.holdings.length >= 4 && maxConcentration <= 35
        ? 15
        : state.holdings.length >= 2 && maxConcentration <= 50
          ? 11
          : 7;

  checks.push({
    id: 'diversification',
    title: 'Portfolio Diversification',
    status: state.holdings.length >= 4 && maxConcentration <= 35 ? 'good' : state.holdings.length >= 2 ? 'warn' : 'critical',
    metric: `${state.holdings.length} holdings`,
    target: '≥ 4, max ≤ 35%',
    detail:
      invTotal > 0
        ? `Largest position is ${formatPct(maxConcentration)} of portfolio. Active SIPs: ${formatINR(monthlySipTotal)}/mo.`
        : 'Add your mutual funds and stocks (or import CSV) to evaluate diversification.',
    score: invScore,
    maxScore: 15,
  });

  if (invTotal > 0 && maxConcentration > 35) {
    const topHolding = state.holdings.reduce((a, b) => (a.units * a.currentPrice > b.units * b.currentPrice ? a : b));
    recommendations.push({
      id: 'rec_concentration',
      priority: 'medium',
      category: 'Portfolio',
      title: `High concentration in ${topHolding.name} (${formatPct(maxConcentration)})`,
      impact: 'Reduces single-scheme/stock drawdown risk across market cycles.',
      action: 'Direct fresh SIP contributions toward diversified index or debt funds.',
    });
  }

  // Org Pool segregation callout
  if (totalOrgPoolBalance > 0) {
    recommendations.push({
      id: 'rec_org_seg',
      priority: 'low',
      category: 'Org Pools',
      title: `${formatINR(totalOrgPoolBalance)} in organization pools kept separate`,
      impact: 'Your personal Net Worth excludes pooled funds so you always know what is truly yours.',
      action: 'Export the pool ledger CSV periodically to share transparent statements with members.',
    });
  }

  const overallScore = checks.reduce((s, c) => s + c.score, 0);
  const grade =
    overallScore >= 85
      ? 'A'
      : overallScore >= 72
        ? 'B+'
        : overallScore >= 60
          ? 'B'
          : overallScore >= 45
            ? 'C'
            : 'D';

  const priorityRank = { high: 0, medium: 1, low: 2 };
  recommendations.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  return {
    overallScore,
    grade,
    netWorth,
    personalAssets,
    personalLiabilities,
    liquidCash,
    totalInvestments,
    totalInvestedCost,
    portfolioGain,
    portfolioGainPct,
    totalOrgPoolBalance,
    totalIouOwed,
    totalCardDebt,
    totalCardLimit,
    cardUtilizationPct,
    monthlyIncome,
    monthlyExpense,
    monthlySavings,
    savingsRatePct,
    emergencyFundMonths,
    checks,
    recommendations,
    topExpenseCategories,
    monthlySeries,
  };
}
