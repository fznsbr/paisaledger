import React, { useMemo, useState } from 'react';
import { Plus, RefreshCw, Trash2, Upload, X, Download } from 'lucide-react';
import { AppSettings, Holding, InvestmentKind } from '../types';
import { formatCompactINR, formatINR, formatPct, todayISO, uid } from '../lib/format';
import { parseHoldingsCsv, sampleHoldingsCsvTemplate } from '../lib/portfolioCsv';
import { DonutChart } from '../components/Charts';

interface InvestmentsPageProps {
  holdings: Holding[];
  settings: AppSettings;
  onSaveHolding: (h: Holding) => void;
  onBulkImport: (items: Holding[]) => void;
  onDeleteHolding: (id: string) => void;
  onApplyPriceUpdates: (updates: Array<{ id: string; currentPrice: number }>, syncedAt: string) => void;
  onNotify: (msg: string) => void;
}

export const InvestmentsPage: React.FC<InvestmentsPageProps> = ({
  holdings,
  settings,
  onSaveHolding,
  onBulkImport,
  onDeleteHolding,
  onApplyPriceUpdates,
  onNotify,
}) => {
  const [tab, setTab] = useState<'all' | InvestmentKind>('all');
  const [syncing, setSyncing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvKind, setCsvKind] = useState<InvestmentKind>('stock');

  // Add/Edit Holding form state
  const [editId, setEditId] = useState<string | null>(null);
  const [kind, setKind] = useState<InvestmentKind>('mutual_fund');
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Flexi Cap MF');
  const [brokerOrFolio, setBrokerOrFolio] = useState('');
  const [units, setUnits] = useState('');
  const [avgCost, setAvgCost] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [sipAmount, setSipAmount] = useState('0');

  const mfList = holdings.filter((h) => h.kind === 'mutual_fund');
  const stockList = holdings.filter((h) => h.kind === 'stock');
  const visible = tab === 'all' ? holdings : tab === 'mutual_fund' ? mfList : stockList;

  const mfValue = mfList.reduce((s, h) => s + h.units * h.currentPrice, 0);
  const stockValue = stockList.reduce((s, h) => s + h.units * h.currentPrice, 0);
  const totalValue = mfValue + stockValue;
  const totalCost = holdings.reduce((s, h) => s + h.units * h.avgCost, 0);
  const gain = totalValue - totalCost;
  const gainPct = totalCost > 0 ? (gain / totalCost) * 100 : 0;
  const monthlySip = mfList.reduce((s, h) => s + (h.sipAmount || 0), 0);

  const previewCsv = useMemo(
    () => (csvText.trim() ? parseHoldingsCsv(csvText, csvKind) : []),
    [csvText, csvKind]
  );

  const openEdit = (h?: Holding) => {
    if (h) {
      setEditId(h.id);
      setKind(h.kind);
      setSymbol(h.symbol);
      setName(h.name);
      setCategory(h.category);
      setBrokerOrFolio(h.brokerOrFolio);
      setUnits(String(h.units));
      setAvgCost(String(h.avgCost));
      setCurrentPrice(String(h.currentPrice));
      setSipAmount(String(h.sipAmount));
    } else {
      setEditId(null);
      setKind(tab === 'stock' ? 'stock' : 'mutual_fund');
      setSymbol('');
      setName('');
      setCategory(tab === 'stock' ? 'Equity Stock' : 'Flexi Cap MF');
      setBrokerOrFolio(tab === 'stock' ? 'Zerodha' : 'Folio');
      setUnits('');
      setAvgCost('');
      setCurrentPrice('');
      setSipAmount(tab === 'stock' ? '0' : '5000');
    }
    setShowAdd(true);
  };

  const handleSaveHolding = (e: React.FormEvent) => {
    e.preventDefault();
    const u = Number.parseFloat(units);
    const ac = Number.parseFloat(avgCost);
    const cp = Number.parseFloat(currentPrice) || ac;
    if (!name.trim() || !Number.isFinite(u) || u <= 0 || !Number.isFinite(ac) || ac <= 0) return;

    onSaveHolding({
      id: editId || uid('hold'),
      kind,
      symbol: symbol.trim() || name.trim().slice(0, 8).toUpperCase(),
      name: name.trim(),
      category: category.trim() || (kind === 'mutual_fund' ? 'Mutual Fund' : 'Equity'),
      brokerOrFolio: brokerOrFolio.trim() || 'Manual',
      units: u,
      avgCost: ac,
      currentPrice: cp,
      sipAmount: Math.max(0, Number.parseFloat(sipAmount) || 0),
      lastUpdated: todayISO(),
    });
    setShowAdd(false);
  };

  const handleLoadCsvFile = async () => {
    if (window.paisaDesktop?.isElectron) {
      const res = await window.paisaDesktop.openCsv();
      if (!res.canceled && res.content) setCsvText(res.content);
    } else {
      setCsvText(sampleHoldingsCsvTemplate());
    }
  };

  const handleImportCommit = () => {
    if (previewCsv.length === 0) return;
    onBulkImport(previewCsv);
    onNotify(`Imported ${previewCsv.length} holdings offline.`);
    setCsvText('');
    setShowCsv(false);
  };

  const handleSyncPrices = async () => {
    if (settings.offlineOnlyMode) {
      onNotify('Offline-Only Mode is ON. Disable it in Settings to allow manual online price sync.');
      return;
    }
    if (!window.paisaDesktop?.isElectron) {
      onNotify('Online AMFI/Yahoo sync runs in the Electron desktop app. Use inline edit or CSV import in browser preview.');
      return;
    }
    setSyncing(true);
    try {
      const res = await window.paisaDesktop.syncPortfolioPrices({ holdings, offlineOnly: settings.offlineOnlyMode });
      if (!res.ok) {
        onNotify(res.error || 'Price sync failed.');
      } else if (res.updates && res.updates.length > 0) {
        onApplyPriceUpdates(res.updates, res.syncedAt || new Date().toISOString());
        onNotify(`Updated ${res.updates.length} prices${res.warnings?.length ? ` (${res.warnings.length} skipped)` : ''}.`);
      } else {
        onNotify(res.warnings?.[0] || 'No matching prices found to update.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([sampleHoldingsCsvTemplate()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paisaledger-portfolio-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="content-inner">
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Portfolio Value</div>
          <div className="kpi-value num">{formatINR(totalValue)}</div>
          <div className="kpi-foot">{holdings.length} holdings ({mfList.length} MF · {stockList.length} Stocks)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Invested Cost</div>
          <div className="kpi-value num">{formatINR(totalCost)}</div>
          <div className="kpi-foot">Active SIPs: {formatINR(monthlySip)}/mo</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Unrealized P&L</div>
          <div className={`kpi-value num ${gain >= 0 ? 'text-success' : 'text-danger'}`}>
            {gain >= 0 ? '+' : ''}
            {formatINR(gain)}
          </div>
          <div className={`kpi-foot num ${gain >= 0 ? 'text-success' : 'text-danger'}`}>{formatPct(gainPct)} return</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Price Updates</div>
          <div className="kpi-value" style={{ fontSize: 18 }}>
            {settings.offlineOnlyMode ? 'Offline Only' : 'Manual Sync'}
          </div>
          <div className="kpi-foot">
            {settings.lastPriceSyncAt ? `Last synced ${settings.lastPriceSyncAt.slice(0, 10)}` : 'CSV & inline edits ready'}
          </div>
        </div>
      </div>

      <div className="grid-main-side">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="filter-bar" style={{ justifyContent: 'space-between' }}>
            <div className="tab-row">
              <button className={`tab-btn ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>All ({holdings.length})</button>
              <button className={`tab-btn ${tab === 'mutual_fund' ? 'active' : ''}`} onClick={() => setTab('mutual_fund')}>Mutual Funds ({mfList.length})</button>
              <button className={`tab-btn ${tab === 'stock' ? 'active' : ''}`} onClick={() => setTab('stock')}>Stocks ({stockList.length})</button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-sm" onClick={handleSyncPrices} disabled={syncing}>
                <RefreshCw size={13} /> {syncing ? 'Syncing...' : 'Sync NAV/Prices'}
              </button>
              <button className="btn btn-sm" onClick={() => setShowCsv(true)}>
                <Upload size={13} /> Import CSV
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => openEdit()}>
                <Plus size={13} /> Add Holding
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Instrument</th>
                  <th className="text-right">Units</th>
                  <th className="text-right">Avg Cost</th>
                  <th className="text-right">LTP / NAV</th>
                  <th className="text-right">Value</th>
                  <th className="text-right">P&L</th>
                  <th className="text-right"></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((h) => {
                  const invested = h.units * h.avgCost;
                  const curr = h.units * h.currentPrice;
                  const pnl = curr - invested;
                  const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;
                  return (
                    <tr key={h.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{h.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          <span className={`badge ${h.kind === 'mutual_fund' ? 'badge-primary' : 'badge-info'}`} style={{ marginRight: 6 }}>
                            {h.kind === 'mutual_fund' ? 'MF' : 'Stock'}
                          </span>
                          {h.symbol} · {h.brokerOrFolio}
                          {h.sipAmount > 0 ? ` · SIP ${formatCompactINR(h.sipAmount)}` : ''}
                        </div>
                      </td>
                      <td className="text-right num">{h.units.toLocaleString('en-IN', { maximumFractionDigits: 3 })}</td>
                      <td className="text-right num">{formatINR(h.avgCost, true)}</td>
                      <td className="text-right num">
                        <input
                          className="input num"
                          style={{ width: 92, height: 28, textAlign: 'right', padding: '0 6px' }}
                          type="number"
                          step="0.01"
                          value={h.currentPrice}
                          onChange={(e) => {
                            const val = Number.parseFloat(e.target.value);
                            if (Number.isFinite(val) && val > 0) {
                              onSaveHolding({ ...h, currentPrice: val, lastUpdated: todayISO() });
                            }
                          }}
                          title="Edit NAV or share price inline"
                        />
                      </td>
                      <td className="text-right num" style={{ fontWeight: 650 }}>{formatINR(curr)}</td>
                      <td className={`text-right num ${pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {pnl >= 0 ? '+' : ''}
                        {formatINR(pnl)}
                        <div style={{ fontSize: 11 }}>{formatPct(pnlPct)}</div>
                      </td>
                      <td className="text-right" style={{ whiteSpace: 'nowrap' }}>
                        <button className="btn btn-sm" onClick={() => openEdit(h)} style={{ marginRight: 6 }}>Edit</button>
                        <button className="btn btn-icon btn-sm btn-danger" onClick={() => onDeleteHolding(h.id)}><Trash2 size={13} /></button>
                      </td>
                    </tr>
                  );
                })}
                {visible.length === 0 && (
                  <tr><td colSpan={7}><div className="empty-state">No holdings in this tab yet. Add one or import a CSV!</div></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Portfolio Split</h3>
              <p className="card-sub">Mutual Funds vs Direct Equity</p>
            </div>
          </div>
          <DonutChart
            centerLabel="Total Value"
            centerValue={formatCompactINR(totalValue)}
            segments={[
              { label: 'Mutual Funds', value: mfValue, color: 'var(--primary)' },
              { label: 'Direct Stocks', value: stockValue, color: 'var(--info)' },
            ]}
          />
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            <strong>Tip:</strong> Put AMFI scheme codes (like <code>122639</code>) in Symbol for exact mutual fund NAV matching and NSE symbols (like <code>TCS</code>) for stock sync.
          </div>
        </div>
      </div>

      {showAdd && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowAdd(false)}>
          <form className="modal" onSubmit={handleSaveHolding}>
            <div className="modal-header">
              <h2 className="modal-title">{editId ? 'Edit Holding' : 'Add Investment Holding'}</h2>
              <button type="button" className="btn btn-icon" onClick={() => setShowAdd(false)}><X size={16} /></button>
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Type</label>
                <select className="select" value={kind} onChange={(e) => setKind(e.target.value as InvestmentKind)}>
                  <option value="mutual_fund">Mutual Fund</option>
                  <option value="stock">Stock</option>
                </select>
              </div>
              <div className="field">
                <label>{kind === 'mutual_fund' ? 'AMFI Code / Symbol' : 'Ticker Symbol (NSE)'}</label>
                <input className="input" placeholder={kind === 'mutual_fund' ? '122639' : 'TCS'} value={symbol} onChange={(e) => setSymbol(e.target.value)} />
              </div>
              <div className="field full">
                <label>Name</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
              </div>
              <div className="field">
                <label>Category</label>
                <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div className="field">
                <label>Broker / Folio</label>
                <input className="input" value={brokerOrFolio} onChange={(e) => setBrokerOrFolio(e.target.value)} />
              </div>
              <div className="field">
                <label>Units / Qty</label>
                <input className="input num" type="number" step="0.001" value={units} onChange={(e) => setUnits(e.target.value)} required />
              </div>
              <div className="field">
                <label>Avg Buy Price / NAV (₹)</label>
                <input className="input num" type="number" step="0.01" value={avgCost} onChange={(e) => setAvgCost(e.target.value)} required />
              </div>
              <div className="field">
                <label>Current Price / NAV (₹)</label>
                <input className="input num" type="number" step="0.01" value={currentPrice} onChange={(e) => setCurrentPrice(e.target.value)} />
              </div>
              <div className="field">
                <label>Monthly SIP (₹, optional)</label>
                <input className="input num" type="number" min={0} value={sipAmount} onChange={(e) => setSipAmount(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editId ? 'Save Changes' : 'Add Holding'}</button>
            </div>
          </form>
        </div>
      )}

      {showCsv && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowCsv(false)}>
          <div className="modal" style={{ maxWidth: 660 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Import Portfolio CSV (Offline)</h2>
                <p className="card-sub">Supports generic, Zerodha Kite, Groww, or CAMS-style column headers.</p>
              </div>
              <button className="btn btn-icon" onClick={() => setShowCsv(false)}><X size={16} /></button>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="btn btn-sm" onClick={handleLoadCsvFile}>
                <Upload size={13} /> {window.paisaDesktop?.isElectron ? 'Choose CSV File' : 'Load Sample CSV'}
              </button>
              <button className="btn btn-sm" onClick={handleDownloadTemplate}>
                <Download size={13} /> Download Template
              </button>
              <select className="select" style={{ height: 30 }} value={csvKind} onChange={(e) => setCsvKind(e.target.value as InvestmentKind)}>
                <option value="mutual_fund">Default: Mutual Fund</option>
                <option value="stock">Default: Stock</option>
              </select>
            </div>
            <textarea
              className="textarea"
              rows={7}
              placeholder="Paste CSV rows here (header + data)..."
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            {previewCsv.length > 0 && (
              <div className="parsed-preview">
                <strong>Ready to import {previewCsv.length} holding(s):</strong>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  {previewCsv.slice(0, 5).map((p) => `${p.name} (${p.units} units)`).join(' · ')}
                  {previewCsv.length > 5 ? ` · +${previewCsv.length - 5} more` : ''}
                </div>
              </div>
            )}
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowCsv(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={previewCsv.length === 0} onClick={handleImportCommit}>
                Import {previewCsv.length || ''} Holdings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
