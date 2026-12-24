import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  Target,
  TrendingUp,
  BookOpenCheck,
  Sparkles,
  Settings,
  Mic,
  Plus,
  Sun,
  Moon,
  WifiOff,
  Wifi,
} from 'lucide-react';
import { Account, AppSettings, DatabaseState, GoalFund, Holding, Transaction } from './types';
import { PaisaDatabase, createSampleState, defaultSettings } from './lib/db';
import { analyzeFinances, computeAccountSummaries } from './lib/analyzer';
import { todayISO, uid } from './lib/format';
import { VoiceModal } from './components/VoiceModal';
import { TransactionModal } from './components/TransactionModal';
import { OverviewPage } from './pages/OverviewPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { FundsPage } from './pages/FundsPage';
import { InvestmentsPage } from './pages/InvestmentsPage';
import { AccountsPage } from './pages/AccountsPage';
import { InsightsPage } from './pages/InsightsPage';
import { SettingsPage } from './pages/SettingsPage';

type TabId = 'overview' | 'transactions' | 'funds' | 'investments' | 'accounts' | 'insights' | 'settings';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
  { id: 'transactions', label: 'Transactions', icon: <ArrowLeftRight size={17} /> },
  { id: 'funds', label: 'Funds & Goals', icon: <Target size={17} /> },
  { id: 'investments', label: 'MF & Stocks', icon: <TrendingUp size={17} /> },
  { id: 'accounts', label: 'Accounts & Ledgers', icon: <BookOpenCheck size={17} /> },
  { id: 'insights', label: 'Insights & Advisor', icon: <Sparkles size={17} /> },
  { id: 'settings', label: 'Settings & Voice', icon: <Settings size={17} /> },
];

const PAGE_TITLES: Record<TabId, string> = {
  overview: 'Overview',
  transactions: 'Transactions',
  funds: 'Funds & Goals',
  investments: 'Mutual Funds & Stocks',
  accounts: 'Accounts & Separate Ledgers',
  insights: 'Financial Analysis & Suggestions',
  settings: 'Settings & Offline Voice',
};

export const App: React.FC = () => {
  const dbRef = useRef<PaisaDatabase | null>(null);
  const [state, setState] = useState<DatabaseState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('overview');
  const [showVoice, setShowVoice] = useState(false);
  const [txModal, setTxModal] = useState<Partial<Transaction> | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    let active = true;
    PaisaDatabase.open()
      .then((db) => {
        if (!active) return;
        dbRef.current = db;
        setState(db.readAll());
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!state) return;
    document.documentElement.setAttribute('data-theme', state.settings.theme);
  }, [state?.settings.theme]);

  // Global shortcut: Ctrl/Cmd+K opens Voice Command Entry
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowVoice(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commit = useCallback((updater: (prev: DatabaseState) => DatabaseState) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      const db = dbRef.current;
      if (db) {
        db.writeAll(next);
        db.persist().catch((err) => console.error('Failed to persist SQLite DB:', err));
      }
      return next;
    });
  }, []);

  const accountSummaries = useMemo(
    () => (state ? computeAccountSummaries(state.accounts, state.transactions) : []),
    [state]
  );

  const report = useMemo(() => (state ? analyzeFinances(state) : null), [state]);

  // --- Mutations ---
  const handleSaveTransaction = (tx: Transaction) => {
    commit((prev) => {
      const existing = prev.transactions.find((t) => t.id === tx.id);
      const transactions = existing
        ? prev.transactions.map((t) => (t.id === tx.id ? tx : t))
        : [tx, ...prev.transactions].sort((a, b) => (a.date < b.date ? 1 : -1));

      // Keep goal fund allocation in sync for new fund transactions
      let funds = prev.funds;
      if (!existing && tx.fundId) {
        if (tx.type === 'fund_contribution') {
          funds = prev.funds.map((f) =>
            f.id === tx.fundId ? { ...f, allocatedAmount: f.allocatedAmount + tx.amount } : f
          );
        } else if (tx.type === 'fund_withdrawal') {
          funds = prev.funds.map((f) =>
            f.id === tx.fundId ? { ...f, allocatedAmount: Math.max(0, f.allocatedAmount - tx.amount) } : f
          );
        }
      }
      return { ...prev, transactions, funds };
    });
    notify(tx.voiceRaw ? `Voice entry saved: ${tx.description}` : 'Transaction saved locally.');
  };

  const handleDeleteTransaction = (id: string) => {
    commit((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    notify('Transaction deleted.');
  };

  const handleSaveFund = (fund: GoalFund) => {
    commit((prev) => ({
      ...prev,
      funds: prev.funds.some((f) => f.id === fund.id)
        ? prev.funds.map((f) => (f.id === fund.id ? fund : f))
        : [...prev.funds, fund],
    }));
    notify(`Saved goal fund: ${fund.name}`);
  };

  const handleDeleteFund = (id: string) => {
    commit((prev) => ({
      ...prev,
      funds: prev.funds.filter((f) => f.id !== id),
    }));
    notify('Goal fund removed.');
  };

  const handleAdjustFund = (fundId: string, delta: number, label: string) => {
    commit((prev) => {
      const bank = prev.accounts.find((a) => a.type === 'bank') || prev.accounts[0];
      const funds = prev.funds.map((f) =>
        f.id === fundId ? { ...f, allocatedAmount: Math.max(0, f.allocatedAmount + delta) } : f
      );
      const tx: Transaction = {
        id: uid('tx'),
        date: todayISO(),
        type: delta >= 0 ? 'fund_contribution' : 'fund_withdrawal',
        amount: Math.abs(delta),
        category: 'Savings Goal',
        description: label,
        accountId: bank?.id || '',
        fundId,
        createdAt: new Date().toISOString(),
      };
      return { ...prev, funds, transactions: bank ? [tx, ...prev.transactions] : prev.transactions };
    });
    notify(label);
  };

  const handleSaveHolding = (h: Holding) => {
    commit((prev) => ({
      ...prev,
      holdings: prev.holdings.some((x) => x.id === h.id)
        ? prev.holdings.map((x) => (x.id === h.id ? h : x))
        : [...prev.holdings, h],
    }));
  };

  const handleBulkImportHoldings = (items: Holding[]) => {
    commit((prev) => ({
      ...prev,
      holdings: [...prev.holdings, ...items],
    }));
  };

  const handleDeleteHolding = (id: string) => {
    commit((prev) => ({
      ...prev,
      holdings: prev.holdings.filter((h) => h.id !== id),
    }));
    notify('Holding deleted.');
  };

  const handleApplyPriceUpdates = (updates: Array<{ id: string; currentPrice: number }>, syncedAt: string) => {
    const map = new Map(updates.map((u) => [u.id, u.currentPrice]));
    commit((prev) => ({
      ...prev,
      holdings: prev.holdings.map((h) =>
        map.has(h.id) ? { ...h, currentPrice: map.get(h.id)!, lastUpdated: todayISO() } : h
      ),
      settings: { ...prev.settings, lastPriceSyncAt: syncedAt },
    }));
  };

  const handleSaveAccount = (acc: Account) => {
    commit((prev) => ({
      ...prev,
      accounts: prev.accounts.some((a) => a.id === acc.id)
        ? prev.accounts.map((a) => (a.id === acc.id ? acc : a))
        : [...prev.accounts, acc],
    }));
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    commit((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleBackupDb = async () => {
    const db = dbRef.current;
    if (!db) return;
    const bytes = db.exportBytes();
    const filename = `paisaledger-backup-${todayISO()}.sqlite`;
    if (window.paisaDesktop?.isElectron) {
      const res = await window.paisaDesktop.backupDb(bytes);
      if (!res.canceled) {
        handleUpdateSettings({ lastBackupAt: new Date().toLocaleString('en-IN') });
        notify('SQLite backup saved successfully.');
      }
      return;
    }

    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const file = new File([copy], filename, { type: 'application/x-sqlite3' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'PaisaLedger Backup' });
        handleUpdateSettings({ lastBackupAt: new Date().toLocaleString('en-IN') });
        notify('Backup shared to Files / iCloud Drive.');
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    handleUpdateSettings({ lastBackupAt: new Date().toLocaleString('en-IN') });
    notify('Downloaded SQLite backup file.');
  };

  const handleRestoreDb = async () => {
    if (window.paisaDesktop?.isElectron) {
      const res = await window.paisaDesktop.restoreDb();
      if (!res.canceled && res.bytes) {
        const nextDb = await PaisaDatabase.fromBytes(res.bytes);
        dbRef.current = nextDb;
        setState(nextDb.readAll());
        notify('Database restored from backup.');
      }
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.sqlite,.db';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        const buf = new Uint8Array(await file.arrayBuffer());
        const nextDb = await PaisaDatabase.fromBytes(buf);
        dbRef.current = nextDb;
        setState(nextDb.readAll());
        notify('Database restored from uploaded SQLite file.');
      };
      input.click();
    }
  };

  const handleClearData = () => {
    if (!window.confirm('Clear all transactions, funds, holdings, and accounts to start fresh? Export a backup first if needed.')) return;
    commit(() => ({
      accounts: [
        {
          id: uid('acc'),
          name: 'Primary Bank Account',
          type: 'bank',
          initialBalance: 0,
          includeInNetWorth: true,
          createdAt: new Date().toISOString(),
        },
        {
          id: uid('acc'),
          name: 'Cash Wallet',
          type: 'cash',
          initialBalance: 0,
          includeInNetWorth: true,
          createdAt: new Date().toISOString(),
        },
      ],
      transactions: [],
      funds: [],
      holdings: [],
      settings: { ...defaultSettings(), hasSampleData: false },
    }));
    notify('Cleared sample data. Ready for your own finances!');
  };

  const handleLoadSampleData = () => {
    commit(() => createSampleState());
    notify('Sample dataset reloaded.');
  };

  if (loadError) {
    return (
      <div style={{ padding: 40, maxWidth: 540, margin: '0 auto' }}>
        <h2>Could not open local SQLite database</h2>
        <p style={{ color: 'var(--danger)' }}>{loadError}</p>
      </div>
    );
  }

  if (!state || !report) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100dvh', color: 'var(--text-secondary)' }}>
        Opening local SQLite vault…
      </div>
    );
  }

  const MOBILE_TABS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Home', icon: <LayoutDashboard size={19} /> },
    { id: 'transactions', label: 'Ledger', icon: <ArrowLeftRight size={19} /> },
    { id: 'funds', label: 'Funds', icon: <Target size={19} /> },
    { id: 'investments', label: 'Portfolio', icon: <TrendingUp size={19} /> },
    { id: 'accounts', label: 'Accounts', icon: <BookOpenCheck size={19} /> },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">₹</div>
          <div>
            <div className="brand-title">PaisaLedger</div>
            <div className="brand-sub">Offline iPhone &amp; Desktop</div>
          </div>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-title">
            <Mic size={13} /> Voice Shortcut
          </div>
          <div className="sidebar-footer-copy">
            Press <strong>Ctrl/Cmd + K</strong> on desktop or tap the floating <strong>Voice</strong> button on iPhone.
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <h1 className="page-title">{PAGE_TITLES[tab]}</h1>
            <span className={`status-pill ${state.settings.offlineOnlyMode ? '' : 'amber'}`}>
              {state.settings.offlineOnlyMode ? <WifiOff size={12} /> : <Wifi size={12} />}
              {state.settings.offlineOnlyMode ? '100% Offline' : 'Manual Sync Allowed'}
            </span>
          </div>

          <div className="topbar-actions">
            <button
              className={`btn btn-icon mobile-top-icon ${tab === 'insights' ? 'btn-primary' : ''}`}
              onClick={() => setTab('insights')}
              title="Advisor & Insights"
              aria-label="Advisor & Insights"
            >
              <Sparkles size={16} />
            </button>
            <button
              className={`btn btn-icon mobile-top-icon ${tab === 'settings' ? 'btn-primary' : ''}`}
              onClick={() => setTab('settings')}
              title="Settings & iPhone Install"
              aria-label="Settings & Backup"
            >
              <Settings size={16} />
            </button>
            <button
              className="btn btn-icon"
              onClick={() => handleUpdateSettings({ theme: state.settings.theme === 'light' ? 'dark' : 'light' })}
              title="Toggle light/dark theme"
              aria-label="Toggle theme"
            >
              {state.settings.theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            <button className="btn" onClick={() => setTxModal({})} aria-label="Add Transaction">
              <Plus size={15} /> <span className="topbar-add-label">Transaction</span>
            </button>
            <button className="btn btn-voice" onClick={() => setShowVoice(true)}>
              <Mic size={15} /> Voice Entry <span className="kbd">⌘K</span>
            </button>
          </div>
        </header>

        <main className="content-scroll">
          {tab === 'overview' && (
            <OverviewPage
              report={report}
              accounts={accountSummaries}
              funds={state.funds}
              transactions={state.transactions}
              onNavigate={(t) => setTab(t as TabId)}
              onOpenVoice={() => setShowVoice(true)}
              onQuickRepay={(tx) => setTxModal(tx)}
            />
          )}
          {tab === 'transactions' && (
            <TransactionsPage
              accounts={state.accounts}
              funds={state.funds}
              transactions={state.transactions}
              onAdd={() => setTxModal({})}
              onEdit={(tx) => setTxModal(tx)}
              onDelete={handleDeleteTransaction}
              onOpenVoice={() => setShowVoice(true)}
              onNotify={notify}
            />
          )}
          {tab === 'funds' && (
            <FundsPage
              funds={state.funds}
              onSaveFund={handleSaveFund}
              onDeleteFund={handleDeleteFund}
              onAdjustFund={handleAdjustFund}
            />
          )}
          {tab === 'investments' && (
            <InvestmentsPage
              holdings={state.holdings}
              settings={state.settings}
              onSaveHolding={handleSaveHolding}
              onBulkImport={handleBulkImportHoldings}
              onDeleteHolding={handleDeleteHolding}
              onApplyPriceUpdates={handleApplyPriceUpdates}
              onNotify={notify}
            />
          )}
          {tab === 'accounts' && (
            <AccountsPage
              accounts={accountSummaries}
              transactions={state.transactions}
              onSaveAccount={handleSaveAccount}
              onQuickTransaction={(tx) => setTxModal(tx)}
              onNotify={notify}
            />
          )}
          {tab === 'insights' && <InsightsPage report={report} />}
          {tab === 'settings' && (
            <SettingsPage
              settings={state.settings}
              onUpdateSettings={handleUpdateSettings}
              onBackupDb={handleBackupDb}
              onRestoreDb={handleRestoreDb}
              onClearData={handleClearData}
              onLoadSampleData={handleLoadSampleData}
            />
          )}
        </main>
      </div>

      {/* Floating thumb-zone Voice button on iPhone */}
      <button className="mobile-fab" onClick={() => setShowVoice(true)} aria-label="Voice Entry">
        <Mic size={18} /> Voice
      </button>

      {/* Native-style iPhone Bottom Tab Bar */}
      <nav className="mobile-tabbar" aria-label="Bottom Navigation">
        {MOBILE_TABS.map((item) => (
          <button
            key={item.id}
            className={`mobile-tab ${tab === item.id ? 'active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {showVoice && (
        <VoiceModal
          accounts={state.accounts}
          funds={state.funds}
          settings={state.settings}
          onClose={() => setShowVoice(false)}
          onSave={handleSaveTransaction}
        />
      )}

      {txModal && (
        <TransactionModal
          accounts={state.accounts}
          funds={state.funds}
          initial={txModal}
          onClose={() => setTxModal(null)}
          onSave={handleSaveTransaction}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
