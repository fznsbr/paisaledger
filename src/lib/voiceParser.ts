import { Account, GoalFund, ParsedVoiceTransaction, TransactionType } from '../types';
import { offsetDaysISO, todayISO } from './format';

const CATEGORY_KEYWORDS: Array<{ category: string; words: string[] }> = [
  { category: 'Groceries', words: ['grocery', 'groceries', 'vegetables', 'veggies', 'milk', 'fruits', 'kirana', 'bigbasket', 'blinkit', 'zepto', 'dmart', 'supermarket'] },
  { category: 'Dining & Coffee', words: ['dinner', 'lunch', 'breakfast', 'coffee', 'tea', 'restaurant', 'cafe', 'swiggy', 'zomato', 'snacks', 'food', 'pizza'] },
  { category: 'Fuel & Transport', words: ['petrol', 'diesel', 'fuel', 'gas', 'uber', 'ola', 'auto', 'cab', 'metro', 'bus', 'train', 'flight', 'toll', 'parking'] },
  { category: 'Utilities & Bills', words: ['electricity', 'power', 'water', 'broadband', 'wifi', 'internet', 'mobile', 'recharge', 'bill', 'cylinder', 'lpg'] },
  { category: 'Rent & Housing', words: ['rent', 'maintenance', 'society', 'repair', 'plumber', 'electrician', 'furniture'] },
  { category: 'Healthcare', words: ['medicine', 'pharmacy', 'doctor', 'hospital', 'clinic', 'checkup', 'test', 'medical', 'health'] },
  { category: 'Education', words: ['school', 'tuition', 'fees', 'college', 'course', 'books', 'stationery', 'education'] },
  { category: 'Shopping', words: ['amazon', 'flipkart', 'clothes', 'shoes', 'shopping', 'electronics', 'phone', 'laptop', 'gift'] },
  { category: 'Entertainment', words: ['movie', 'netflix', 'spotify', 'ott', 'subscription', 'concert', 'outing', 'trip', 'hotel', 'vacation'] },
  { category: 'Salary', words: ['salary', 'payroll', 'paycheck', 'stipend'] },
  { category: 'Freelance & Bonus', words: ['freelance', 'bonus', 'dividend', 'interest', 'refund', 'cashback', 'commission', 'consulting'] },
  { category: 'Insurance', words: ['insurance', 'premium', 'lic', 'term plan', 'policy'] },
  { category: 'Loan Repayment', words: ['repay', 'repayment', 'paid back', 'returned', 'emi', 'installment', 'owe'] },
  { category: 'Organization Event', words: ['event', 'meeting', 'donation', 'collection', 'dues', 'fundraiser', 'refreshments', 'printing', 'welfare'] },
  { category: 'Savings Goal', words: ['emergency', 'goal', 'education fund', 'saved', 'allocated', 'set aside'] },
];

function extractAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').toLowerCase();

  // Handle "1.5 lakh", "2 lac", "25k", "₹ 1,200", "rs 500", "500 rupees"
  const lakhMatch = cleaned.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)\b/);
  if (lakhMatch) {
    return Math.round(Number.parseFloat(lakhMatch[1]) * 100000);
  }

  const kMatch = cleaned.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) {
    return Math.round(Number.parseFloat(kMatch[1]) * 1000);
  }

  const currencyFirst = cleaned.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)/);
  if (currencyFirst) {
    return Math.round(Number.parseFloat(currencyFirst[1]));
  }

  const currencyAfter = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:rupees|rupee|rs\.?|inr|bucks)\b/);
  if (currencyAfter) {
    return Math.round(Number.parseFloat(currencyAfter[1]));
  }

  // Fallback: first standalone number that doesn't look like a year
  const nums = cleaned.match(/\b(\d+(?:\.\d+)?)\b/g);
  if (nums) {
    for (const token of nums) {
      const n = Number.parseFloat(token);
      if (n >= 1 && !(n >= 2020 && n <= 2035 && nums.length > 1)) {
        return Math.round(n);
      }
    }
  }
  return null;
}

function extractDate(raw: string, referenceDate?: Date): string {
  const lower = raw.toLowerCase();
  if (lower.includes('day before yesterday')) {
    return offsetDaysISO(-2, referenceDate);
  }
  if (lower.includes('yesterday')) {
    return offsetDaysISO(-1, referenceDate);
  }
  const isoMatch = lower.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];
  return referenceDate ? offsetDaysISO(0, referenceDate) : todayISO();
}

function scoreNameMatch(text: string, target: string): number {
  const normText = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const tokens = target
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !['bank', 'account', 'card', 'fund', 'pool', 'the', 'for', 'and', 'savings', 'person'].includes(t));

  if (normText.includes(target.toLowerCase())) return 100;
  let score = 0;
  for (const tok of tokens) {
    if (new RegExp(`\\b${tok}\\b`).test(normText)) {
      score += 35;
    } else if (normText.includes(tok) && tok.length >= 4) {
      score += 20;
    }
  }
  return score;
}

function findBestAccount(
  text: string,
  accounts: Account[],
  filter?: (a: Account) => boolean
): Account | undefined {
  const list = filter ? accounts.filter(filter) : accounts;
  let best: { acc: Account; score: number } | null = null;
  for (const acc of list) {
    let score = scoreNameMatch(text, acc.name);
    if (acc.personName) score = Math.max(score, scoreNameMatch(text, acc.personName));
    if (acc.orgName) score = Math.max(score, scoreNameMatch(text, acc.orgName));
    if (score >= 25 && (!best || score > best.score)) {
      best = { acc, score };
    }
  }
  return best?.acc;
}

function findBestFund(text: string, funds: GoalFund[]): GoalFund | undefined {
  let best: { fund: GoalFund; score: number } | null = null;
  for (const f of funds) {
    const score = scoreNameMatch(text, f.name);
    if (score >= 25 && (!best || score > best.score)) {
      best = { fund: f, score };
    }
  }
  return best?.fund;
}

function detectCategory(text: string, txType: TransactionType): string {
  const lower = text.toLowerCase();
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.words.some((w) => lower.includes(w))) {
      return entry.category;
    }
  }
  if (txType === 'income') return 'Income';
  if (txType === 'loan_repayment' || txType === 'loan_received') return 'Loan Repayment';
  if (txType === 'org_inflow' || txType === 'org_outflow') return 'Organization Event';
  if (txType === 'fund_contribution' || txType === 'fund_withdrawal') return 'Savings Goal';
  if (txType === 'transfer') return 'Transfer';
  return 'General';
}

function cleanDescription(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Voice entry';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * 100% offline deterministic NLP parser that converts spoken or typed natural
 * finance commands (including Indian English shorthand like "k", "lakh", "rs")
 * into a structured transaction ready for one-click review & save.
 */
export function parseVoiceCommand(
  rawInput: string,
  accounts: Account[],
  funds: GoalFund[],
  referenceDate?: Date
): ParsedVoiceTransaction {
  const raw = rawInput.trim();
  const lower = raw.toLowerCase();
  const notes: string[] = [];

  const amount = extractAmount(raw);
  const date = extractDate(raw, referenceDate);

  const matchedBank = findBestAccount(raw, accounts, (a) => a.type === 'bank' || a.type === 'cash');
  const matchedCard = findBestAccount(raw, accounts, (a) => a.type === 'credit_card');
  const matchedPerson = findBestAccount(raw, accounts, (a) => a.type === 'person_iou');
  const matchedOrg = findBestAccount(raw, accounts, (a) => a.type === 'org_pool');
  const matchedFund = findBestFund(raw, funds);

  const defaultBank = accounts.find((a) => a.type === 'bank') || accounts.find((a) => a.type === 'cash');
  const defaultCard = accounts.find((a) => a.type === 'credit_card');
  const defaultOrg = accounts.find((a) => a.type === 'org_pool');

  const hasIncomeCue = /\b(received|got|earned|credited|salary|income|dividend|bonus|refund|cashback)\b/.test(lower);
  const hasBorrowCue = /\b(borrowed|loan from|took from|lent me)\b/.test(lower);
  const hasRepayCue = /\b(repaid|repayment|paid back|returned|gave .* back|toward[s]? .* loan)\b/.test(lower);
  const hasCardBillCue = /\b(credit card bill|card bill|paid .* card|clear(?:ed)? .* card)\b/.test(lower);
  const hasCardSpendCue = /\b(swiped|credit card|on card|using card|via card)\b/.test(lower);
  const hasOrgInCue = /\b(collected|contribution for|contributed to pool|received for|donated to)\b/.test(lower);
  const hasOrgOutCue = /\b(from .* pool|pool expense|club expense|for pool|spent from .* pool|disbursed)\b/.test(lower);
  const hasFundAddCue = /\b(added to|allocated|moved to|put .* into|saved .* for|transferred to .* fund|contributed to)\b/.test(lower);
  const hasFundWithdrawCue = /\b(withdrew from|withdrawn from|took from .* fund)\b/.test(lower);
  const hasTransferCue = /\b(transferred|moved|sent to)\b/.test(lower);

  let type: TransactionType = 'expense';
  let accountId: string | undefined = matchedBank?.id || defaultBank?.id;
  let counterpartyAccountId: string | undefined;
  let fundId: string | undefined;
  let confidence = 35;

  const hasBankWord = /\b(bank|savings|account|upi|gpay|phonepe|paytm|neft|imps|debit)\b/.test(lower);
  const bankMatchScore = matchedBank ? scoreNameMatch(raw, matchedBank.name) : 0;
  const cardMatchScore = matchedCard ? scoreNameMatch(raw, matchedCard.name) : 0;
  const prefersCard =
    hasCardSpendCue ||
    (matchedCard && !hasIncomeCue && !hasBankWord && cardMatchScore >= bankMatchScore) ||
    (matchedCard && !hasIncomeCue && cardMatchScore > bankMatchScore + 10);

  if (matchedOrg && (hasOrgInCue || /\b(pool|welfare|club|committee|organization|org)\b/.test(lower))) {
    if (hasOrgInCue) {
      type = 'org_inflow';
      accountId = matchedOrg.id;
      notes.push(`Recorded as segregated inflow into ${matchedOrg.name}`);
      confidence = 82;
    } else if (hasOrgOutCue || /\b(spent|paid|bought|expense|disbursed)\b/.test(lower)) {
      type = 'org_outflow';
      accountId = matchedOrg.id;
      notes.push(`Deducted from segregated org pool: ${matchedOrg.name}`);
      confidence = 84;
    } else {
      type = 'org_outflow';
      accountId = matchedOrg.id;
      confidence = 65;
    }
  } else if (hasOrgInCue && defaultOrg) {
    type = 'org_inflow';
    accountId = defaultOrg.id;
    notes.push(`Matched default org pool (${defaultOrg.name})`);
    confidence = 65;
  } else if (hasOrgOutCue && defaultOrg) {
    type = 'org_outflow';
    accountId = defaultOrg.id;
    notes.push(`Matched default org pool (${defaultOrg.name})`);
    confidence = 65;
  } else if (matchedFund && hasFundWithdrawCue) {
    type = 'fund_withdrawal';
    accountId = matchedBank?.id || defaultBank?.id;
    fundId = matchedFund.id;
    notes.push(`Withdrawn from goal fund: ${matchedFund.name}`);
    confidence = 84;
  } else if (matchedFund && (hasFundAddCue || /\bfund\b/.test(lower))) {
    type = 'fund_contribution';
    accountId = matchedBank?.id || defaultBank?.id;
    fundId = matchedFund.id;
    notes.push(`Allocated to goal fund: ${matchedFund.name}`);
    confidence = 86;
  } else if (hasBorrowCue && (matchedPerson || accounts.some((a) => a.type === 'person_iou'))) {
    const person = matchedPerson || accounts.find((a) => a.type === 'person_iou');
    type = 'loan_received';
    accountId = matchedBank?.id || defaultBank?.id;
    counterpartyAccountId = person?.id;
    notes.push(`Tracked as money borrowed from ${person?.name || 'Person A'}`);
    confidence = matchedPerson ? 88 : 68;
  } else if ((hasRepayCue && (matchedPerson || accounts.some((a) => a.type === 'person_iou'))) || (matchedPerson && /\b(gave|paid|sent|repaid|returned)\b/.test(lower))) {
    const person = matchedPerson || accounts.find((a) => a.type === 'person_iou');
    type = 'loan_repayment';
    accountId = matchedBank?.id || defaultBank?.id;
    counterpartyAccountId = person?.id;
    notes.push(`Tracked as loan repayment to ${person?.name || 'Person A'}`);
    confidence = matchedPerson ? 88 : 68;
  } else if (hasCardBillCue && (matchedCard || defaultCard)) {
    const card = matchedCard || defaultCard!;
    type = 'transfer';
    accountId = matchedBank?.id || defaultBank?.id;
    counterpartyAccountId = card.id;
    notes.push(`Credit card bill payment towards ${card.name}`);
    confidence = 88;
  } else if (prefersCard) {
    const card = matchedCard || defaultCard;
    type = 'expense';
    accountId = card?.id || matchedBank?.id || defaultBank?.id;
    if (card) notes.push(`Charged to credit card: ${card.name}`);
    confidence = matchedCard ? 86 : 72;
  } else if (hasIncomeCue) {
    type = 'income';
    accountId = matchedBank?.id || defaultBank?.id;
    confidence = 82;
  } else if (hasTransferCue && matchedBank && matchedCard) {
    type = 'transfer';
    accountId = matchedBank.id;
    counterpartyAccountId = matchedCard.id;
    confidence = 78;
  } else {
    type = 'expense';
    if (/\bcash\b/.test(lower)) {
      const cashAcc = accounts.find((a) => a.type === 'cash');
      if (cashAcc) {
        accountId = cashAcc.id;
        notes.push(`Matched cash wallet: ${cashAcc.name}`);
      }
    }
    confidence = matchedBank ? 76 : 62;
  }

  if (amount !== null && amount > 0) {
    confidence = Math.min(98, confidence + 10);
  } else {
    confidence = Math.max(15, confidence - 30);
    notes.push('Could not detect an amount — please fill it in before saving.');
  }

  if (date !== (referenceDate ? offsetDaysISO(0, referenceDate) : todayISO())) {
    notes.push(`Detected date: ${date}`);
  }

  const category = detectCategory(raw, type);
  const description = cleanDescription(raw);

  return {
    raw,
    confidence,
    type,
    amount,
    date,
    category,
    description,
    accountId,
    counterpartyAccountId,
    fundId,
    notes,
  };
}
