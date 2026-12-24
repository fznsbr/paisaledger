export type AccountType =
  | 'bank'
  | 'cash'
  | 'credit_card'
  | 'person_iou'
  | 'org_pool';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initialBalance: number;
  creditLimit?: number;
  dueDay?: number;
  statementDay?: number;
  monthlyCommitment?: number;
  orgName?: string;
  personName?: string;
  notes?: string;
  includeInNetWorth: boolean;
  createdAt: string;
}

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'loan_received'
  | 'loan_repayment'
  | 'org_inflow'
  | 'org_outflow'
  | 'fund_contribution'
  | 'fund_withdrawal';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  accountId: string;
  counterpartyAccountId?: string;
  fundId?: string;
  voiceRaw?: string;
  createdAt: string;
}

export interface GoalFund {
  id: string;
  name: string;
  category: string;
  targetAmount: number;
  allocatedAmount: number;
  monthlyContribution: number;
  targetDate: string; // YYYY-MM-DD
  priority: 'high' | 'medium' | 'low';
  notes?: string;
  createdAt: string;
}

export type InvestmentKind = 'mutual_fund' | 'stock';

export interface Holding {
  id: string;
  kind: InvestmentKind;
  symbol: string;
  name: string;
  category: string;
  brokerOrFolio: string;
  units: number;
  avgCost: number;
  currentPrice: number;
  sipAmount: number;
  lastUpdated: string;
}

export interface AppSettings {
  ownerName: string;
  currency: 'INR';
  monthlyIncomeTarget: number;
  offlineOnlyMode: boolean;
  theme: 'light' | 'dark';
  whisperBinaryPath: string;
  whisperModelPath: string;
  pythonWhisperModel: string;
  voiceLanguage: string;
  lastBackupAt?: string;
  lastPriceSyncAt?: string;
  hasSampleData: boolean;
}

export interface DatabaseState {
  accounts: Account[];
  transactions: Transaction[];
  funds: GoalFund[];
  holdings: Holding[];
  settings: AppSettings;
}

export interface AccountSummary extends Account {
  balance: number; // Positive = asset/available/pool remaining; for credit_card & person_iou positive = amount owed!
  totalInflow: number;
  totalOutflow: number;
  txCount: number;
  utilizationPct?: number;
  payoffMonths?: number | null;
}

export interface ParsedVoiceTransaction {
  raw: string;
  confidence: number; // 0..100
  type: TransactionType;
  amount: number | null;
  date: string;
  category: string;
  description: string;
  accountId?: string;
  counterpartyAccountId?: string;
  fundId?: string;
  notes: string[];
}

export interface HealthCheck {
  id: string;
  title: string;
  status: 'good' | 'warn' | 'critical';
  metric: string;
  target: string;
  detail: string;
  score: number;
  maxScore: number;
}

export interface Recommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  category: string;
  title: string;
  impact: string;
  action: string;
}

export interface AnalysisReport {
  overallScore: number;
  grade: string;
  netWorth: number;
  personalAssets: number;
  personalLiabilities: number;
  liquidCash: number;
  totalInvestments: number;
  totalInvestedCost: number;
  portfolioGain: number;
  portfolioGainPct: number;
  totalOrgPoolBalance: number;
  totalIouOwed: number;
  totalCardDebt: number;
  totalCardLimit: number;
  cardUtilizationPct: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySavings: number;
  savingsRatePct: number;
  emergencyFundMonths: number;
  checks: HealthCheck[];
  recommendations: Recommendation[];
  topExpenseCategories: Array<{ category: string; amount: number; sharePct: number }>;
  monthlySeries: Array<{ month: string; label: string; income: number; expense: number; savings: number }>;
}

export interface VoiceEngineStatus {
  available: boolean;
  engine: string;
  binary: string | null;
  modelPath: string | null;
  hasModel: boolean;
  message: string;
}

export interface PaisaDesktopAPI {
  isElectron: boolean;
  loadDb: () => Promise<Uint8Array | null>;
  saveDb: (bytes: Uint8Array) => Promise<{ ok: boolean; path: string; updatedAt: string }>;
  getDbPath: () => Promise<string>;
  backupDb: (bytes: Uint8Array) => Promise<{ canceled: boolean; path?: string }>;
  restoreDb: () => Promise<{ canceled: boolean; bytes?: Uint8Array; path?: string }>;
  exportText: (payload: {
    defaultName: string;
    content: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<{ canceled: boolean; path?: string }>;
  openCsv: () => Promise<{ canceled: boolean; content?: string; path?: string }>;
  getVoiceStatus: (config: Partial<AppSettings>) => Promise<VoiceEngineStatus>;
  transcribeWav: (payload: {
    wavBytes: Uint8Array;
    config: Partial<AppSettings>;
  }) => Promise<{ ok: boolean; transcript?: string; error?: string; engine?: string }>;
  syncPortfolioPrices: (payload: {
    holdings: Holding[];
    offlineOnly: boolean;
  }) => Promise<{
    ok: boolean;
    error?: string;
    updates?: Array<{ id: string; currentPrice: number; source: string; asOf?: string }>;
    warnings?: string[];
    syncedAt?: string;
  }>;
}

declare global {
  interface Window {
    paisaDesktop?: PaisaDesktopAPI;
  }
}
