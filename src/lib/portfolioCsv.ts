import { Holding, InvestmentKind, Transaction } from '../types';
import { todayISO, uid } from './format';

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseNumber(val: string | undefined): number {
  if (!val) return 0;
  const cleaned = val.replace(/[₹$,\s]/g, '');
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function findHeaderIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
  for (const cand of candidates) {
    const idx = normalized.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Parses holdings CSV files from generic templates, Zerodha Kite, Groww, or CAMS-style exports.
 */
export function parseHoldingsCsv(csvText: string, defaultKind: InvestmentKind = 'stock'): Holding[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]);
  const iKind = findHeaderIndex(headers, ['kind', 'type', 'asset type']);
  const iSymbol = findHeaderIndex(headers, ['symbol', 'instrument', 'ticker', 'scheme code', 'amfi code', 'code']);
  const iName = findHeaderIndex(headers, ['name', 'scheme name', 'fund name', 'stock name', 'instrument', 'company']);
  const iCategory = findHeaderIndex(headers, ['category', 'sector', 'asset class']);
  const iBroker = findHeaderIndex(headers, ['broker', 'folio', 'broker or folio', 'platform', 'amc']);
  const iUnits = findHeaderIndex(headers, ['units', 'qty', 'quantity', 'balance units']);
  const iAvg = findHeaderIndex(headers, ['avg cost', 'avg price', 'average price', 'buy price', 'avg']);
  const iCurr = findHeaderIndex(headers, ['current price', 'ltp', 'nav', 'last price', 'market price', 'close']);
  const iSip = findHeaderIndex(headers, ['sip', 'sip amount', 'monthly sip']);

  const parsed: Holding[] = [];
  for (let r = 1; r < lines.length; r += 1) {
    const cols = splitCsvLine(lines[r]);
    if (cols.length < 2) continue;
    const rawName = (iName !== -1 ? cols[iName] : cols[0]) || '';
    const rawSymbol = (iSymbol !== -1 ? cols[iSymbol] : rawName.slice(0, 10)) || '';
    const units = iUnits !== -1 ? parseNumber(cols[iUnits]) : 0;
    const avgCost = iAvg !== -1 ? parseNumber(cols[iAvg]) : 0;
    const currentPrice = iCurr !== -1 ? parseNumber(cols[iCurr]) : avgCost;

    if (!rawName && !rawSymbol) continue;
    if (units <= 0) continue;

    let kind: InvestmentKind = defaultKind;
    if (iKind !== -1 && cols[iKind]) {
      kind = /mutual|mf|fund/i.test(cols[iKind]) ? 'mutual_fund' : 'stock';
    } else if (/fund|nifty|flexi|cap|elss|direct|growth|index/i.test(rawName)) {
      kind = 'mutual_fund';
    }

    parsed.push({
      id: uid('hold'),
      kind,
      symbol: rawSymbol.trim(),
      name: (rawName || rawSymbol).trim(),
      category: (iCategory !== -1 && cols[iCategory] ? cols[iCategory] : kind === 'mutual_fund' ? 'Equity MF' : 'Equity Stock').trim(),
      brokerOrFolio: (iBroker !== -1 && cols[iBroker] ? cols[iBroker] : 'Imported CSV').trim(),
      units,
      avgCost: avgCost > 0 ? avgCost : currentPrice,
      currentPrice: currentPrice > 0 ? currentPrice : avgCost,
      sipAmount: iSip !== -1 ? parseNumber(cols[iSip]) : 0,
      lastUpdated: todayISO(),
    });
  }

  return parsed;
}

export function sampleHoldingsCsvTemplate(): string {
  return [
    'kind,symbol,name,category,broker,units,avg_cost,current_price,sip_amount',
    'mutual_fund,122639,Parag Parikh Flexi Cap Direct Growth,Flexi Cap MF,Coin / CAMS,210.5,64.20,86.45,10000',
    'mutual_fund,120716,UTI Nifty 50 Index Direct Growth,Index MF,Kuvera,180.0,132.00,164.30,5000',
    'stock,TCS,Tata Consultancy Services,IT Services,Zerodha,12,3580.00,4190.00,0',
    'stock,HDFCBANK,HDFC Bank Ltd,Banking,Zerodha,25,1520.00,1745.00,0',
  ].join('\n');
}

function escapeCsvCell(value: string | number | undefined): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function transactionsToCsv(
  transactions: Transaction[],
  accountNames: Map<string, string>,
  fundNames: Map<string, string>
): string {
  const header = ['date', 'type', 'amount', 'category', 'account', 'counterparty', 'goal_fund', 'description', 'voice_raw'];
  const lines = [header.join(',')];
  for (const t of transactions) {
    lines.push(
      [
        t.date,
        t.type,
        t.amount,
        escapeCsvCell(t.category),
        escapeCsvCell(accountNames.get(t.accountId) || t.accountId),
        escapeCsvCell(t.counterpartyAccountId ? accountNames.get(t.counterpartyAccountId) || '' : ''),
        escapeCsvCell(t.fundId ? fundNames.get(t.fundId) || '' : ''),
        escapeCsvCell(t.description),
        escapeCsvCell(t.voiceRaw || ''),
      ].join(',')
    );
  }
  return lines.join('\n');
}
