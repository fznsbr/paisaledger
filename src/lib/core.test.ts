import { describe, expect, it } from 'vitest';
import { createSampleState } from './db';
import { parseVoiceCommand } from './voiceParser';
import { analyzeFinances, computeAccountSummaries } from './analyzer';
import { parseHoldingsCsv, sampleHoldingsCsvTemplate } from './portfolioCsv';

describe('Offline Voice Parser', () => {
  const sample = createSampleState();
  const refDate = new Date('2026-12-24T10:00:00');

  it('parses simple expense with bank match', () => {
    const res = parseVoiceCommand('Paid 650 for groceries from HDFC Bank', sample.accounts, sample.funds, refDate);
    expect(res.type).toBe('expense');
    expect(res.amount).toBe(650);
    expect(res.category).toBe('Groceries');
    expect(res.accountId).toBe('acc_hdfc');
    expect(res.confidence).toBeGreaterThanOrEqual(80);
  });

  it('parses Indian shorthand "k" and "lakh"', () => {
    const salary = parseVoiceCommand('Received 85k salary into HDFC Bank', sample.accounts, sample.funds, refDate);
    expect(salary.type).toBe('income');
    expect(salary.amount).toBe(85000);
    expect(salary.category).toBe('Salary');

    const bonus = parseVoiceCommand('Got 1.5 lakh bonus yesterday', sample.accounts, sample.funds, refDate);
    expect(bonus.type).toBe('income');
    expect(bonus.amount).toBe(150000);
    expect(bonus.date).toBe('2026-12-23');
  });

  it('parses Person A repayment and borrowing into IOU ledger', () => {
    const repay = parseVoiceCommand('Paid 10000 back to Rajesh', sample.accounts, sample.funds, refDate);
    expect(repay.type).toBe('loan_repayment');
    expect(repay.amount).toBe(10000);
    expect(repay.counterpartyAccountId).toBe('acc_person_a');

    const borrow = parseVoiceCommand('Borrowed 25k from Rajesh', sample.accounts, sample.funds, refDate);
    expect(borrow.type).toBe('loan_received');
    expect(borrow.amount).toBe(25000);
    expect(borrow.counterpartyAccountId).toBe('acc_person_a');
  });

  it('parses organization pool inflows and expenses as segregated entries', () => {
    const spent = parseVoiceCommand('Spent 1200 from welfare pool for snacks', sample.accounts, sample.funds, refDate);
    expect(spent.type).toBe('org_outflow');
    expect(spent.amount).toBe(1200);
    expect(spent.accountId).toBe('acc_org_pool');

    const collected = parseVoiceCommand('Collected 3000 for welfare pool dues', sample.accounts, sample.funds, refDate);
    expect(collected.type).toBe('org_inflow');
    expect(collected.amount).toBe(3000);
    expect(collected.accountId).toBe('acc_org_pool');
  });

  it('parses credit card spend, bill payment, and goal fund allocation', () => {
    const swipe = parseVoiceCommand('Swiped 4200 on ICICI card for fuel', sample.accounts, sample.funds, refDate);
    expect(swipe.type).toBe('expense');
    expect(swipe.accountId).toBe('acc_cc_icici');
    expect(swipe.amount).toBe(4200);

    const bill = parseVoiceCommand('Paid 12000 towards ICICI credit card bill from HDFC Bank', sample.accounts, sample.funds, refDate);
    expect(bill.type).toBe('transfer');
    expect(bill.accountId).toBe('acc_hdfc');
    expect(bill.counterpartyAccountId).toBe('acc_cc_icici');

    const fund = parseVoiceCommand('Added 5000 to emergency fund from HDFC Bank', sample.accounts, sample.funds, refDate);
    expect(fund.type).toBe('fund_contribution');
    expect(fund.fundId).toBe('fund_emergency');
    expect(fund.amount).toBe(5000);
  });
});

describe('Financial Analyzer & Ledger Segregation', () => {
  it('excludes organization money pools from personal Net Worth', () => {
    const state = createSampleState();
    const baseReport = analyzeFinances(state);
    expect(baseReport.totalOrgPoolBalance).toBe(29300);

    // Add ₹1,00,000 inflow to org pool — personal Net Worth MUST NOT change
    state.transactions.push({
      id: 'tx_org_extra',
      date: '2026-12-20',
      type: 'org_inflow',
      amount: 100000,
      category: 'Organization Event',
      description: 'Grant',
      accountId: 'acc_org_pool',
      createdAt: new Date().toISOString(),
    });
    const nextReport = analyzeFinances(state);
    expect(nextReport.totalOrgPoolBalance).toBe(129300);
    expect(nextReport.netWorth).toBe(baseReport.netWorth);
  });

  it('tracks Person A loan balance and monthly payoff months accurately', () => {
    const state = createSampleState();
    const summaries = computeAccountSummaries(state.accounts, state.transactions);
    const personA = summaries.find((a) => a.id === 'acc_person_a')!;
    // Borrowed 1,00,000 and repaid 3 × 10,000 = 70,000 remaining
    expect(personA.balance).toBe(70000);
    expect(personA.payoffMonths).toBe(7);
  });

  it('computes score between 0 and 100 with checks and recommendations', () => {
    const report = analyzeFinances(createSampleState());
    expect(report.overallScore).toBeGreaterThan(0);
    expect(report.overallScore).toBeLessThanOrEqual(100);
    expect(report.checks.length).toBe(5);
    expect(report.recommendations.length).toBeGreaterThan(0);
  });
});

describe('Portfolio CSV Importer', () => {
  it('parses mutual funds and stocks from template CSV', () => {
    const rows = parseHoldingsCsv(sampleHoldingsCsvTemplate());
    expect(rows.length).toBe(4);
    expect(rows.filter((r) => r.kind === 'mutual_fund').length).toBe(2);
    expect(rows.filter((r) => r.kind === 'stock').length).toBe(2);
    expect(rows[0].symbol).toBe('122639');
    expect(rows[0].sipAmount).toBe(10000);
  });
});
