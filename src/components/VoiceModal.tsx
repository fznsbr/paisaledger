import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Mic, Square, X, AlertCircle, Sparkles } from 'lucide-react';
import { Account, AppSettings, GoalFund, Transaction, TransactionType, VoiceEngineStatus } from '../types';
import { parseVoiceCommand } from '../lib/voiceParser';
import { startWavRecording, ActiveRecording } from '../lib/audioRecorder';
import { formatINR, uid } from '../lib/format';

interface VoiceModalProps {
  accounts: Account[];
  funds: GoalFund[];
  settings: AppSettings;
  onClose: () => void;
  onSave: (tx: Transaction) => void;
}

const SAMPLE_PROMPTS = [
  'Paid 650 for groceries from HDFC Bank',
  'Received 85k salary into HDFC Bank',
  'Paid 10000 back to Rajesh',
  'Spent 1200 from welfare pool for snacks',
  'Swiped 4200 on ICICI card for fuel',
  'Added 5000 to emergency fund from HDFC Bank',
  'Collected 3000 for welfare pool dues',
];

const TX_TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer / Card Bill',
  loan_received: 'Borrowed (IOU +)',
  loan_repayment: 'Loan Repayment (IOU -)',
  org_inflow: 'Org Pool Collection (+)',
  org_outflow: 'Org Pool Expense (-)',
  fund_contribution: 'Goal Fund Allocation',
  fund_withdrawal: 'Goal Fund Withdrawal',
};

export const VoiceModal: React.FC<VoiceModalProps> = ({ accounts, funds, settings, onClose, onSave }) => {
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [engineStatus, setEngineStatus] = useState<VoiceEngineStatus | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recorderRef = useRef<ActiveRecording | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    if (window.paisaDesktop?.isElectron) {
      window.paisaDesktop.getVoiceStatus(settings).then(setEngineStatus).catch(() => {});
    }
    return () => {
      recorderRef.current?.cancel();
    };
  }, [settings]);

  const parsed = useMemo(
    () => (text.trim().length >= 3 ? parseVoiceCommand(text, accounts, funds) : null),
    [text, accounts, funds]
  );

  // Editable overrides synced whenever raw parsed text changes
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('General');
  const [date, setDate] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [counterpartyAccountId, setCounterpartyAccountId] = useState('');
  const [fundId, setFundId] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!parsed) return;
    setType(parsed.type);
    setAmount(parsed.amount != null ? String(parsed.amount) : '');
    setCategory(parsed.category);
    setDate(parsed.date);
    setAccountId(parsed.accountId || accounts[0]?.id || '');
    setCounterpartyAccountId(parsed.counterpartyAccountId || '');
    setFundId(parsed.fundId || '');
    setDescription(parsed.description);
  }, [parsed, accounts]);

  const handleMicToggle = async () => {
    setVoiceError(null);
    if (recording && recorderRef.current) {
      setRecording(false);
      setTranscribing(true);
      try {
        const wavBytes = await recorderRef.current.stop();
        recorderRef.current = null;
        if (window.paisaDesktop?.isElectron) {
          const res = await window.paisaDesktop.transcribeWav({ wavBytes, config: settings });
          if (res.ok && res.transcript) {
            setText(res.transcript);
          } else {
            setVoiceError(res.error || 'Local transcription returned empty text.');
          }
        } else {
          setVoiceError(
            'Browser preview mode cannot invoke local Whisper directly. Press Win+H (Windows) or Fn+Fn (macOS) to dictate offline into the box above, or run the Electron desktop app with whisper.cpp configured.'
          );
        }
      } catch (err) {
        setVoiceError(err instanceof Error ? err.message : String(err));
      } finally {
        setTranscribing(false);
      }
      return;
    }

    if (!window.paisaDesktop?.isElectron) {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      inputRef.current?.focus();
      setVoiceError(
        isIOS
          ? 'On iPhone, tap the microphone key on the bottom-right of your keyboard to use Apple’s built-in on-device dictation straight into the box above!'
          : 'Tap the box above and use OS dictation (Win+H on Windows, double-tap Fn on macOS). In the Electron desktop app, Whisper runs locally inside the mic button.'
      );
      return;
    }

    try {
      recorderRef.current = await startWavRecording();
      setRecording(true);
    } catch {
      setVoiceError('Microphone permission denied or unavailable. You can still type or use OS dictation right into the box.');
    }
  };

  const handleCommit = () => {
    const numeric = Number.parseFloat(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setVoiceError('Please enter a valid positive amount before saving.');
      return;
    }
    onSave({
      id: uid('tx'),
      date: date || new Date().toISOString().slice(0, 10),
      type,
      amount: Math.round(numeric),
      category: category || 'General',
      description: description || text.trim() || 'Voice entry',
      accountId,
      counterpartyAccountId: counterpartyAccountId || undefined,
      fundId: fundId || undefined,
      voiceRaw: text.trim(),
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 660 }}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} color="var(--primary)" /> Offline Voice Command Entry
            </h2>
            <p className="card-sub">
              Speak or dictate what happened — parsed 100% locally with zero cloud calls.
            </p>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="voice-box">
          <button
            className={`mic-btn ${recording ? 'recording' : ''}`}
            onClick={handleMicToggle}
            title={recording ? 'Stop & transcribe locally' : 'Record locally via Whisper'}
            disabled={transcribing}
          >
            {recording ? <Square size={17} fill="currentColor" /> : <Mic size={19} />}
          </button>
          <input
            ref={inputRef}
            className="input"
            placeholder={
              recording
                ? 'Listening locally... click Stop when finished'
                : transcribing
                  ? 'Transcribing offline with Whisper...'
                  : 'e.g. "Paid 650 for groceries from HDFC Bank"'
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && parsed && parsed.amount) handleCommit();
            }}
          />
        </div>

        {engineStatus && (
          <div style={{ fontSize: 12, color: engineStatus.available ? 'var(--success)' : 'var(--text-muted)' }}>
            {engineStatus.available ? '● ' : '○ '}
            {engineStatus.message}
          </div>
        )}

        {voiceError && (
          <div className="banner warn" style={{ padding: '10px 12px' }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{voiceError}</span>
          </div>
        )}

        <div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
            Try an example command:
          </div>
          <div className="chip-row">
            {SAMPLE_PROMPTS.map((p) => (
              <button key={p} className="chip" onClick={() => { setText(p); setVoiceError(null); }}>
                “{p}”
              </button>
            ))}
          </div>
        </div>

        {parsed && (
          <div className="parsed-preview">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontWeight: 650, fontSize: 13 }}>
                Detected Transaction {amount ? `· ${formatINR(Number(amount) || 0)}` : ''}
              </span>
              <span className={`badge ${parsed.confidence >= 80 ? 'badge-success' : parsed.confidence >= 55 ? 'badge-warning' : 'badge-danger'}`}>
                {parsed.confidence}% match confidence
              </span>
            </div>

            {parsed.notes.length > 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {parsed.notes.join(' · ')}
              </div>
            )}

            <div className="form-grid">
              <div className="field">
                <label>Transaction Type</label>
                <select className="select" value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
                  {Object.entries(TX_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Amount (₹)</label>
                <input
                  className="input num"
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Primary Account</label>
                <select className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              {(type === 'transfer' || type === 'loan_received' || type === 'loan_repayment') && (
                <div className="field">
                  <label>{type === 'transfer' ? 'To Account / Card' : 'Person (IOU Ledger)'}</label>
                  <select className="select" value={counterpartyAccountId} onChange={(e) => setCounterpartyAccountId(e.target.value)}>
                    <option value="">— Select —</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
              )}
              {(type === 'fund_contribution' || type === 'fund_withdrawal') && (
                <div className="field">
                  <label>Goal Fund</label>
                  <select className="select" value={fundId} onChange={(e) => setFundId(e.target.value)}>
                    <option value="">— Select Fund —</option>
                    {funds.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="field">
                <label>Category</label>
                <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div className="field">
                <label>Date</label>
                <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="field full">
                <label>Description</label>
                <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>
          </div>
        )}

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!parsed || !amount} onClick={handleCommit}>
            <Check size={15} /> Save Transaction
          </button>
        </div>
      </div>
    </div>
  );
};
