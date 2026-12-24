import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import { Account, AppSettings, DatabaseState, GoalFund, Holding, Transaction } from '../types';
import { offsetDaysISO, todayISO } from './format';

const LOCAL_STORAGE_KEY = 'paisaledger_sqlite_b64_v1';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  initial_balance REAL NOT NULL DEFAULT 0,
  credit_limit REAL,
  due_day INTEGER,
  statement_day INTEGER,
  monthly_commitment REAL,
  org_name TEXT,
  person_name TEXT,
  notes TEXT,
  include_in_net_worth INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  account_id TEXT NOT NULL,
  counterparty_account_id TEXT,
  fund_id TEXT,
  voice_raw TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date DESC);
CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id);

CREATE TABLE IF NOT EXISTS funds (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  target_amount REAL NOT NULL,
  allocated_amount REAL NOT NULL DEFAULT 0,
  monthly_contribution REAL NOT NULL DEFAULT 0,
  target_date TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS holdings (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  broker_or_folio TEXT NOT NULL,
  units REAL NOT NULL,
  avg_cost REAL NOT NULL,
  current_price REAL NOT NULL,
  sip_amount REAL NOT NULL DEFAULT 0,
  last_updated TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export function defaultSettings(): AppSettings {
  return {
    ownerName: 'You',
    currency: 'INR',
    monthlyIncomeTarget: 125000,
    offlineOnlyMode: true,
    theme: 'light',
    whisperBinaryPath: '',
    whisperModelPath: '',
    pythonWhisperModel: 'base',
    voiceLanguage: 'en',
    hasSampleData: true,
  };
}

export function createSampleState(): DatabaseState {
  const now = new Date().toISOString();
  const ym = (monthsAgo: number, day: number) => {
    const dt = new Date();
    dt.setDate(1);
    dt.setMonth(dt.getMonth() - monthsAgo);
    const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
    dt.setDate(Math.min(day, maxDay));
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };

  const accounts: Account[] = [
    {
      id: 'acc_hdfc',
      name: 'HDFC Savings',
      type: 'bank',
      initialBalance: 142000,
      notes: 'Primary salary & bills account',
      includeInNetWorth: true,
      createdAt: now,
    },
    {
      id: 'acc_cash',
      name: 'Cash Wallet',
      type: 'cash',
      initialBalance: 6500,
      notes: 'Daily petty cash',
      includeInNetWorth: true,
      createdAt: now,
    },
    {
      id: 'acc_cc_icici',
      name: 'ICICI Amazon Pay Card',
      type: 'credit_card',
      initialBalance: 11200,
      creditLimit: 120000,
      statementDay: 18,
      dueDay: 5,
      notes: 'Online shopping & fuel',
      includeInNetWorth: true,
      createdAt: now,
    },
    {
      id: 'acc_cc_hdfc',
      name: 'HDFC Millennia Card',
      type: 'credit_card',
      initialBalance: 16400,
      creditLimit: 80000,
      statementDay: 12,
      dueDay: 2,
      notes: 'Bills & dining',
      includeInNetWorth: true,
      createdAt: now,
    },
    {
      id: 'acc_person_a',
      name: 'Rajesh Sharma (Person A)',
      type: 'person_iou',
      initialBalance: 0,
      personName: 'Rajesh Sharma',
      monthlyCommitment: 10000,
      notes: 'Interest-free personal loan; paying ₹10,000 every month on the 5th.',
      includeInNetWorth: true,
      createdAt: now,
    },
    {
      id: 'acc_org_pool',
      name: 'Neighborhood Welfare Pool',
      type: 'org_pool',
      initialBalance: 0,
      orgName: 'Neighborhood Welfare Association',
      notes: 'Segregated shared treasury — excluded from personal Net Worth.',
      includeInNetWorth: false,
      createdAt: now,
    },
  ];

  const funds: GoalFund[] = [
    {
      id: 'fund_emergency',
      name: 'Emergency Fund',
      category: 'Safety Net',
      targetAmount: 360000,
      allocatedAmount: 195000,
      monthlyContribution: 15000,
      targetDate: offsetDaysISO(330),
      priority: 'high',
      notes: '6 months of household expenses kept in liquid FD/savings.',
      createdAt: now,
    },
    {
      id: 'fund_education',
      name: "Children's Education Fund",
      category: 'Education',
      targetAmount: 1500000,
      allocatedAmount: 420000,
      monthlyContribution: 18000,
      targetDate: offsetDaysISO(1800),
      priority: 'high',
      notes: 'Long-term school & college corpus.',
      createdAt: now,
    },
    {
      id: 'fund_travel',
      name: 'Family Holiday Fund',
      category: 'Lifestyle',
      targetAmount: 120000,
      allocatedAmount: 54000,
      monthlyContribution: 6000,
      targetDate: offsetDaysISO(270),
      priority: 'medium',
      notes: 'Annual vacation budget.',
      createdAt: now,
    },
  ];

  const holdings: Holding[] = [
    {
      id: 'hold_mf1',
      kind: 'mutual_fund',
      symbol: '122639',
      name: 'Parag Parikh Flexi Cap Direct Growth',
      category: 'Flexi Cap MF',
      brokerOrFolio: 'Folio ••4912',
      units: 2450.5,
      avgCost: 62.4,
      currentPrice: 86.75,
      sipAmount: 10000,
      lastUpdated: todayISO(),
    },
    {
      id: 'hold_mf2',
      kind: 'mutual_fund',
      symbol: '120716',
      name: 'UTI Nifty 50 Index Direct Growth',
      category: 'Index MF',
      brokerOrFolio: 'Folio ••8821',
      units: 1120.0,
      avgCost: 134.5,
      currentPrice: 165.8,
      sipAmount: 8000,
      lastUpdated: todayISO(),
    },
    {
      id: 'hold_mf3',
      kind: 'mutual_fund',
      symbol: '118989',
      name: 'HDFC Mid-Cap Opportunities Direct',
      category: 'Mid Cap MF',
      brokerOrFolio: 'Folio ••3054',
      units: 780.25,
      avgCost: 148.0,
      currentPrice: 184.4,
      sipAmount: 5000,
      lastUpdated: todayISO(),
    },
    {
      id: 'hold_st1',
      kind: 'stock',
      symbol: 'TCS',
      name: 'Tata Consultancy Services',
      category: 'IT Services',
      brokerOrFolio: 'Zerodha',
      units: 22,
      avgCost: 3560,
      currentPrice: 4215,
      sipAmount: 0,
      lastUpdated: todayISO(),
    },
    {
      id: 'hold_st2',
      kind: 'stock',
      symbol: 'HDFCBANK',
      name: 'HDFC Bank Ltd',
      category: 'Banking',
      brokerOrFolio: 'Zerodha',
      units: 45,
      avgCost: 1510,
      currentPrice: 1742,
      sipAmount: 0,
      lastUpdated: todayISO(),
    },
    {
      id: 'hold_st3',
      kind: 'stock',
      symbol: 'RELIANCE',
      name: 'Reliance Industries',
      category: 'Energy & Telecom',
      brokerOrFolio: 'Zerodha',
      units: 30,
      avgCost: 1290,
      currentPrice: 1418,
      sipAmount: 0,
      lastUpdated: todayISO(),
    },
  ];

  const transactions: Transaction[] = [
    // Historical monthly cashflows (3-5 months ago)
    { id: 'tx_h1', date: ym(4, 1), type: 'income', amount: 118000, category: 'Salary', description: 'Monthly Salary', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h2', date: ym(4, 6), type: 'expense', amount: 26000, category: 'Rent & Housing', description: 'House rent', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h3', date: ym(4, 11), type: 'expense', amount: 16200, category: 'Groceries', description: 'Monthly groceries & essentials', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h4', date: ym(4, 18), type: 'expense', amount: 14800, category: 'Utilities & Bills', description: 'Bills, broadband & fuel', accountId: 'acc_cc_hdfc', createdAt: now },
    { id: 'tx_h5', date: ym(3, 1), type: 'income', amount: 122000, category: 'Salary', description: 'Monthly Salary', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h6', date: ym(3, 5), type: 'expense', amount: 26000, category: 'Rent & Housing', description: 'House rent', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h7', date: ym(3, 14), type: 'expense', amount: 19400, category: 'Groceries', description: 'Groceries & dining', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h8', date: ym(3, 21), type: 'expense', amount: 12500, category: 'Fuel & Transport', description: 'Fuel & cab rides', accountId: 'acc_cc_icici', createdAt: now },
    { id: 'tx_h9', date: ym(2, 1), type: 'income', amount: 122000, category: 'Salary', description: 'Monthly Salary', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h10', date: ym(2, 4), type: 'expense', amount: 26000, category: 'Rent & Housing', description: 'House rent', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h11', date: ym(2, 12), type: 'expense', amount: 18600, category: 'Groceries', description: 'Household provisions', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h12', date: ym(2, 19), type: 'expense', amount: 15200, category: 'Education', description: 'School term fees', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h13', date: ym(1, 1), type: 'income', amount: 125000, category: 'Salary', description: 'Monthly Salary', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h14', date: ym(1, 3), type: 'expense', amount: 26000, category: 'Rent & Housing', description: 'House rent', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h15', date: ym(1, 9), type: 'expense', amount: 14900, category: 'Groceries', description: 'Supermarket & dairy', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_h16', date: ym(1, 16), type: 'expense', amount: 11200, category: 'Shopping', description: 'Household appliances', accountId: 'acc_cc_icici', createdAt: now },
    { id: 'tx_h17', date: ym(1, 22), type: 'expense', amount: 6400, category: 'Utilities & Bills', description: 'Electricity & broadband', accountId: 'acc_hdfc', createdAt: now },

    // Person A IOU ledger history
    { id: 'tx_iou_0', date: ym(3, 10), type: 'loan_received', amount: 100000, category: 'Loan Repayment', description: 'Borrowed from Rajesh for home repair', accountId: 'acc_hdfc', counterpartyAccountId: 'acc_person_a', createdAt: now },
    { id: 'tx_iou_1', date: ym(2, 5), type: 'loan_repayment', amount: 10000, category: 'Loan Repayment', description: 'Monthly repayment #1 to Rajesh', accountId: 'acc_hdfc', counterpartyAccountId: 'acc_person_a', createdAt: now },
    { id: 'tx_iou_2', date: ym(1, 5), type: 'loan_repayment', amount: 10000, category: 'Loan Repayment', description: 'Monthly repayment #2 to Rajesh', accountId: 'acc_hdfc', counterpartyAccountId: 'acc_person_a', createdAt: now },
    { id: 'tx_iou_3', date: ym(0, 5), type: 'loan_repayment', amount: 10000, category: 'Loan Repayment', description: 'Monthly repayment #3 to Rajesh', accountId: 'acc_hdfc', counterpartyAccountId: 'acc_person_a', voiceRaw: 'Paid 10000 back to Rajesh from HDFC bank', createdAt: now },

    // Organization money pool ledger (strictly segregated!)
    { id: 'tx_org_1', date: ym(2, 8), type: 'org_inflow', amount: 30000, category: 'Organization Event', description: 'Annual member dues (15 members × ₹2,000)', accountId: 'acc_org_pool', createdAt: now },
    { id: 'tx_org_2', date: ym(1, 14), type: 'org_inflow', amount: 18500, category: 'Organization Event', description: 'Community festival sponsorship', accountId: 'acc_org_pool', createdAt: now },
    { id: 'tx_org_3', date: ym(1, 24), type: 'org_outflow', amount: 12400, category: 'Organization Event', description: 'Sound system & tent rental', accountId: 'acc_org_pool', createdAt: now },
    { id: 'tx_org_4', date: ym(0, 7), type: 'org_outflow', amount: 6800, category: 'Organization Event', description: 'Refreshments & printing pamphlets', accountId: 'acc_org_pool', voiceRaw: 'Spent 6800 from neighborhood welfare pool for refreshments', createdAt: now },

    // Current month personal transactions
    { id: 'tx_c1', date: ym(0, 1), type: 'income', amount: 125000, category: 'Salary', description: 'Monthly Salary — December', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_c2', date: ym(0, 2), type: 'expense', amount: 26000, category: 'Rent & Housing', description: 'Apartment rent', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_c3', date: ym(0, 3), type: 'fund_contribution', amount: 15000, category: 'Savings Goal', description: 'Monthly Emergency Fund allocation', accountId: 'acc_hdfc', fundId: 'fund_emergency', createdAt: now },
    { id: 'tx_c4', date: ym(0, 4), type: 'transfer', amount: 12000, category: 'Transfer', description: 'HDFC Millennia credit card bill payment', accountId: 'acc_hdfc', counterpartyAccountId: 'acc_cc_hdfc', createdAt: now },
    { id: 'tx_c5', date: ym(0, 8), type: 'expense', amount: 4850, category: 'Groceries', description: 'Weekly groceries & fresh produce', accountId: 'acc_hdfc', voiceRaw: 'Paid 4850 for groceries from HDFC bank', createdAt: now },
    { id: 'tx_c6', date: ym(0, 10), type: 'expense', amount: 3400, category: 'Fuel & Transport', description: 'Petrol tank full', accountId: 'acc_cc_icici', createdAt: now },
    { id: 'tx_c7', date: ym(0, 12), type: 'expense', amount: 4200, category: 'Utilities & Bills', description: 'Electricity & fiber internet', accountId: 'acc_hdfc', createdAt: now },
    { id: 'tx_c8', date: ym(0, 14), type: 'expense', amount: 2150, category: 'Dining & Coffee', description: 'Family dinner', accountId: 'acc_cc_hdfc', voiceRaw: 'Swiped 2150 on HDFC card for family dinner', createdAt: now },
    { id: 'tx_c9', date: ym(0, 15), type: 'expense', amount: 850, category: 'Healthcare', description: 'Pharmacy medicines', accountId: 'acc_cash', createdAt: now },
    { id: 'tx_c10', date: ym(0, 17), type: 'income', amount: 9500, category: 'Freelance & Bonus', description: 'Weekend advisory session', accountId: 'acc_hdfc', createdAt: now },
  ];

  return {
    accounts,
    transactions,
    funds,
    holdings,
    settings: defaultSettings(),
  };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const IDB_NAME = 'paisaledger_idb';
const IDB_STORE = 'vault';
const IDB_KEY = 'sqlite_bytes';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbLoad(): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openIdb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val instanceof Uint8Array ? val : val instanceof ArrayBuffer ? new Uint8Array(val) : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function idbSave(bytes: Uint8Array): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const db = await openIdb();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(copy, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    return false;
  }
}

let sqlPromise: Promise<SqlJsStatic> | null = null;
function getSqlStatic(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: (file: string) => {
        if (typeof window !== 'undefined' && window.location?.href && window.location.protocol !== 'file:') {
          return new URL(file, window.location.href).href;
        }
        return `./${file}`;
      },
    });
  }
  return sqlPromise;
}

export class PaisaDatabase {
  private db: Database;

  private constructor(db: Database) {
    this.db = db;
    this.db.run(SCHEMA_SQL);
  }

  static async open(): Promise<PaisaDatabase> {
    const SQL = await getSqlStatic();
    let initialBytes: Uint8Array | null = null;

    if (window.paisaDesktop?.isElectron) {
      initialBytes = await window.paisaDesktop.loadDb();
    } else {
      // Request durable storage on iPhone Safari / mobile browsers so offline DB isn't evicted
      if (navigator.storage?.persist) {
        navigator.storage.persist().catch(() => {});
      }
      initialBytes = await idbLoad();
      if (!initialBytes) {
        const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (saved) {
          try {
            initialBytes = base64ToUint8(saved);
            await idbSave(initialBytes);
          } catch {
            initialBytes = null;
          }
        }
      }
    }

    const db = initialBytes && initialBytes.length > 0 ? new SQL.Database(initialBytes) : new SQL.Database();
    const instance = new PaisaDatabase(db);

    const isEmpty = instance.countRows('accounts') === 0 && instance.countRows('transactions') === 0 && !initialBytes;
    if (isEmpty) {
      instance.writeAll(createSampleState());
      await instance.persist();
    }

    return instance;
  }

  static async fromBytes(bytes: Uint8Array): Promise<PaisaDatabase> {
    const SQL = await getSqlStatic();
    const db = new SQL.Database(bytes);
    const instance = new PaisaDatabase(db);
    await instance.persist();
    return instance;
  }

  private countRows(table: string): number {
    const res = this.db.exec(`SELECT COUNT(*) FROM ${table}`);
    if (!res[0] || !res[0].values[0]) return 0;
    return Number(res[0].values[0][0]) || 0;
  }

  exportBytes(): Uint8Array {
    return this.db.export();
  }

  async persist(): Promise<void> {
    const bytes = this.exportBytes();
    if (window.paisaDesktop?.isElectron) {
      await window.paisaDesktop.saveDb(bytes);
    } else {
      const ok = await idbSave(bytes);
      if (!ok) {
        localStorage.setItem(LOCAL_STORAGE_KEY, uint8ToBase64(bytes));
      }
    }
  }

  readAll(): DatabaseState {
    const accounts: Account[] = [];
    const accRes = this.db.exec(
      `SELECT id, name, type, initial_balance, credit_limit, due_day, statement_day, monthly_commitment, org_name, person_name, notes, include_in_net_worth, created_at FROM accounts ORDER BY created_at ASC`
    );
    if (accRes[0]) {
      for (const row of accRes[0].values) {
        accounts.push({
          id: String(row[0]),
          name: String(row[1]),
          type: String(row[2]) as Account['type'],
          initialBalance: Number(row[3] ?? 0),
          creditLimit: row[4] != null ? Number(row[4]) : undefined,
          dueDay: row[5] != null ? Number(row[5]) : undefined,
          statementDay: row[6] != null ? Number(row[6]) : undefined,
          monthlyCommitment: row[7] != null ? Number(row[7]) : undefined,
          orgName: row[8] != null ? String(row[8]) : undefined,
          personName: row[9] != null ? String(row[9]) : undefined,
          notes: row[10] != null ? String(row[10]) : undefined,
          includeInNetWorth: Number(row[11]) === 1,
          createdAt: String(row[12]),
        });
      }
    }

    const transactions: Transaction[] = [];
    const txRes = this.db.exec(
      `SELECT id, date, type, amount, category, description, account_id, counterparty_account_id, fund_id, voice_raw, created_at FROM transactions ORDER BY date DESC, created_at DESC`
    );
    if (txRes[0]) {
      for (const row of txRes[0].values) {
        transactions.push({
          id: String(row[0]),
          date: String(row[1]),
          type: String(row[2]) as Transaction['type'],
          amount: Number(row[3] ?? 0),
          category: String(row[4]),
          description: String(row[5]),
          accountId: String(row[6]),
          counterpartyAccountId: row[7] != null ? String(row[7]) : undefined,
          fundId: row[8] != null ? String(row[8]) : undefined,
          voiceRaw: row[9] != null ? String(row[9]) : undefined,
          createdAt: String(row[10]),
        });
      }
    }

    const funds: GoalFund[] = [];
    const fRes = this.db.exec(
      `SELECT id, name, category, target_amount, allocated_amount, monthly_contribution, target_date, priority, notes, created_at FROM funds ORDER BY created_at ASC`
    );
    if (fRes[0]) {
      for (const row of fRes[0].values) {
        funds.push({
          id: String(row[0]),
          name: String(row[1]),
          category: String(row[2]),
          targetAmount: Number(row[3] ?? 0),
          allocatedAmount: Number(row[4] ?? 0),
          monthlyContribution: Number(row[5] ?? 0),
          targetDate: String(row[6]),
          priority: String(row[7]) as GoalFund['priority'],
          notes: row[8] != null ? String(row[8]) : undefined,
          createdAt: String(row[9]),
        });
      }
    }

    const holdings: Holding[] = [];
    const hRes = this.db.exec(
      `SELECT id, kind, symbol, name, category, broker_or_folio, units, avg_cost, current_price, sip_amount, last_updated FROM holdings ORDER BY kind ASC, name ASC`
    );
    if (hRes[0]) {
      for (const row of hRes[0].values) {
        holdings.push({
          id: String(row[0]),
          kind: String(row[1]) as Holding['kind'],
          symbol: String(row[2]),
          name: String(row[3]),
          category: String(row[4]),
          brokerOrFolio: String(row[5]),
          units: Number(row[6] ?? 0),
          avgCost: Number(row[7] ?? 0),
          currentPrice: Number(row[8] ?? 0),
          sipAmount: Number(row[9] ?? 0),
          lastUpdated: String(row[10]),
        });
      }
    }

    const settings = defaultSettings();
    const sRes = this.db.exec(`SELECT key, value FROM settings`);
    if (sRes[0]) {
      for (const row of sRes[0].values) {
        const k = String(row[0]);
        const v = String(row[1]);
        try {
          (settings as unknown as Record<string, unknown>)[k] = JSON.parse(v);
        } catch {
          (settings as unknown as Record<string, unknown>)[k] = v;
        }
      }
    }

    return { accounts, transactions, funds, holdings, settings };
  }

  writeAll(state: DatabaseState): void {
    this.db.run('BEGIN TRANSACTION');
    try {
      this.db.run('DELETE FROM accounts');
      this.db.run('DELETE FROM transactions');
      this.db.run('DELETE FROM funds');
      this.db.run('DELETE FROM holdings');
      this.db.run('DELETE FROM settings');

      const accStmt = this.db.prepare(
        `INSERT INTO accounts (id, name, type, initial_balance, credit_limit, due_day, statement_day, monthly_commitment, org_name, person_name, notes, include_in_net_worth, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const a of state.accounts) {
        accStmt.run([
          a.id,
          a.name,
          a.type,
          a.initialBalance,
          a.creditLimit ?? null,
          a.dueDay ?? null,
          a.statementDay ?? null,
          a.monthlyCommitment ?? null,
          a.orgName ?? null,
          a.personName ?? null,
          a.notes ?? null,
          a.includeInNetWorth ? 1 : 0,
          a.createdAt,
        ]);
      }
      accStmt.free();

      const txStmt = this.db.prepare(
        `INSERT INTO transactions (id, date, type, amount, category, description, account_id, counterparty_account_id, fund_id, voice_raw, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const t of state.transactions) {
        txStmt.run([
          t.id,
          t.date,
          t.type,
          t.amount,
          t.category,
          t.description,
          t.accountId,
          t.counterpartyAccountId ?? null,
          t.fundId ?? null,
          t.voiceRaw ?? null,
          t.createdAt,
        ]);
      }
      txStmt.free();

      const fStmt = this.db.prepare(
        `INSERT INTO funds (id, name, category, target_amount, allocated_amount, monthly_contribution, target_date, priority, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const f of state.funds) {
        fStmt.run([
          f.id,
          f.name,
          f.category,
          f.targetAmount,
          f.allocatedAmount,
          f.monthlyContribution,
          f.targetDate,
          f.priority,
          f.notes ?? null,
          f.createdAt,
        ]);
      }
      fStmt.free();

      const hStmt = this.db.prepare(
        `INSERT INTO holdings (id, kind, symbol, name, category, broker_or_folio, units, avg_cost, current_price, sip_amount, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const h of state.holdings) {
        hStmt.run([
          h.id,
          h.kind,
          h.symbol,
          h.name,
          h.category,
          h.brokerOrFolio,
          h.units,
          h.avgCost,
          h.currentPrice,
          h.sipAmount,
          h.lastUpdated,
        ]);
      }
      hStmt.free();

      const sStmt = this.db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)`);
      for (const [k, v] of Object.entries(state.settings)) {
        sStmt.run([k, JSON.stringify(v)]);
      }
      sStmt.free();

      this.db.run('COMMIT');
    } catch (err) {
      this.db.run('ROLLBACK');
      throw err;
    }
  }
}
