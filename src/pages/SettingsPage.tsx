import React, { useEffect, useState } from 'react';
import { Database, Download, Mic, RotateCcw, Shield, Trash2, Upload } from 'lucide-react';
import { AppSettings, VoiceEngineStatus } from '../types';

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onBackupDb: () => void;
  onRestoreDb: () => void;
  onClearData: () => void;
  onLoadSampleData: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  onBackupDb,
  onRestoreDb,
  onClearData,
  onLoadSampleData,
}) => {
  const [dbPath, setDbPath] = useState<string>('On-device IndexedDB (SQLite WASM)');
  const [voiceStatus, setVoiceStatus] = useState<VoiceEngineStatus | null>(null);
  const [swReady, setSwReady] = useState<boolean>(false);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);

  useEffect(() => {
    if (window.paisaDesktop?.isElectron) {
      window.paisaDesktop.getDbPath().then(setDbPath).catch(() => {});
      window.paisaDesktop.getVoiceStatus(settings).then(setVoiceStatus).catch(() => {});
    } else {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistration().then((reg) => {
          setSwReady(Boolean(reg && (reg.active || reg.waiting || reg.installing)));
        }).catch(() => {});
      }
      if (navigator.storage?.persisted) {
        navigator.storage.persisted().then(setStoragePersisted).catch(() => {});
      }
    }
  }, [settings]);

  const recheckVoice = () => {
    if (window.paisaDesktop?.isElectron) {
      window.paisaDesktop.getVoiceStatus(settings).then(setVoiceStatus).catch(() => {});
    }
  };

  return (
    <div className="content-inner">
      {/* iPhone PWA Install & Offline Readiness */}
      {!window.paisaDesktop?.isElectron && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h3 className="card-title">Install on iPhone (Works 100% Offline)</h3>
              <p className="card-sub">No Mac, Xcode, or App Store needed — runs full-screen in Airplane Mode.</p>
            </div>
            <span className={`badge ${swReady ? 'badge-success' : 'badge-warning'}`}>
              {swReady ? 'Offline Cache Ready' : 'Serve over HTTPS'}
            </span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            1. Open this app URL in <strong>Safari</strong> on your iPhone.<br />
            2. Tap the <strong>Share</strong> button (square with arrow up) → <strong>Add to Home Screen</strong>.<br />
            3. Launch <strong>PaisaLedger</strong> from your Home Screen — your SQLite database is stored locally on-device ({storagePersisted === true ? 'Persistent storage granted' : storagePersisted === false ? 'Use Export .sqlite occasionally to back up to Files/iCloud' : 'IndexedDB vault active'}).
          </div>
        </div>
      )}

      {/* Privacy & Appearance */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Shield size={16} color="var(--primary)" /> Privacy & Offline Controls
            </h3>
            <p className="card-sub">Your financial records live exclusively inside a local SQLite database file.</p>
          </div>
        </div>

        <label className="toggle-switch">
          <input
            type="checkbox"
            checked={settings.offlineOnlyMode}
            onChange={(e) => onUpdateSettings({ offlineOnlyMode: e.target.checked })}
          />
          <span>
            <strong>Strict Offline-Only Mode</strong> — Blocks even manual AMFI/Yahoo portfolio price sync requests.
          </span>
        </label>

        <div className="form-grid">
          <div className="field">
            <label>Display Theme</label>
            <select
              className="select"
              value={settings.theme}
              onChange={(e) => onUpdateSettings({ theme: e.target.value as 'light' | 'dark' })}
            >
              <option value="light">Light (Warm Paper)</option>
              <option value="dark">Dark (Charcoal Slate)</option>
            </select>
          </div>
          <div className="field">
            <label>Monthly Income Target (₹)</label>
            <input
              className="input num"
              type="number"
              min={0}
              value={settings.monthlyIncomeTarget}
              onChange={(e) => onUpdateSettings({ monthlyIncomeTarget: Number.parseFloat(e.target.value) || 0 })}
            />
          </div>
        </div>
      </div>

      {/* Offline Voice Engine Setup */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Mic size={16} color="var(--primary)" /> Offline Voice Setup
            </h3>
            <p className="card-sub">iPhone built-in dictation works out of the box; desktop supports local Whisper.</p>
          </div>
          {window.paisaDesktop?.isElectron && (
            <button className="btn btn-sm" onClick={recheckVoice}>Re-check Engine</button>
          )}
        </div>

        {voiceStatus ? (
          <div className={`banner ${voiceStatus.available ? 'good' : 'warn'}`} style={{ padding: '10px 14px' }}>
            {voiceStatus.message}
          </div>
        ) : (
          <div className="banner" style={{ padding: '10px 14px' }}>
            On <strong>iPhone</strong>, tap the floating <strong>Voice</strong> button and press the microphone icon on your iOS keyboard — Apple’s built-in on-device dictation types directly into the offline transaction parser!
          </div>
        )}

        <div className="form-grid">
          <div className="field">
            <label>Whisper Binary Path (optional if in PATH)</label>
            <input
              className="input"
              placeholder="e.g. C:\whisper\whisper-cli.exe or /usr/local/bin/whisper-cli"
              value={settings.whisperBinaryPath}
              onChange={(e) => onUpdateSettings({ whisperBinaryPath: e.target.value })}
            />
          </div>
          <div className="field">
            <label>GGML Model Path (for whisper.cpp)</label>
            <input
              className="input"
              placeholder="e.g. /models/ggml-base.en.bin"
              value={settings.whisperModelPath}
              onChange={(e) => onUpdateSettings({ whisperModelPath: e.target.value })}
            />
          </div>
        </div>
        <div className="field-hint">
          No Whisper installed yet? You can immediately use built-in OS offline dictation (<code>Win + H</code> on Windows, double-tap <code>Fn</code> on macOS) straight inside the Voice Entry box (`Ctrl/Cmd + K`).
        </div>
      </div>

      {/* SQLite Backup & Sample Data */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Database size={16} color="var(--primary)" /> SQLite Database & Backups
            </h3>
            <p className="card-sub" style={{ wordBreak: 'break-all' }}>Location: {dbPath}</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={onBackupDb}>
            <Download size={14} /> Export .sqlite Backup
          </button>
          <button className="btn" onClick={onRestoreDb}>
            <Upload size={14} /> Restore Backup
          </button>
          <button className="btn" onClick={onLoadSampleData}>
            <RotateCcw size={14} /> Reload Sample Data
          </button>
          <button className="btn btn-danger" onClick={onClearData}>
            <Trash2 size={14} /> Clear All Data & Start Fresh
          </button>
        </div>
        {settings.lastBackupAt && (
          <div className="field-hint">Last backup exported: {settings.lastBackupAt}</div>
        )}
      </div>
    </div>
  );
};
