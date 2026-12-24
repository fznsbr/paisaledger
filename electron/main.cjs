const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { detectVoiceEngine, transcribeWavLocally } = require('./voice.cjs');
const { syncAmfiNavs, syncYahooStocks } = require('./priceSync.cjs');

let mainWindow = null;

function getDbFilePath() {
  return path.join(app.getPath('userData'), 'paisaledger.sqlite');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'PaisaLedger — Offline Personal Finance',
    backgroundColor: '#f6f7f4',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// SQLite binary persistence via IPC (sql.js runs in renderer, saved atomically on disk)
ipcMain.handle('db:load', async () => {
  const filePath = getDbFilePath();
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const buf = fs.readFileSync(filePath);
  return new Uint8Array(buf);
});

ipcMain.handle('db:save', async (_event, bytes) => {
  const filePath = getDbFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(bytes));
  fs.renameSync(tmpPath, filePath);
  return { ok: true, path: filePath, updatedAt: new Date().toISOString() };
});

ipcMain.handle('db:path', async () => {
  return getDbFilePath();
});

ipcMain.handle('db:backup', async (_event, bytes) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export PaisaLedger SQLite Backup',
    defaultPath: `paisaledger-backup-${new Date().toISOString().slice(0, 10)}.sqlite`,
    filters: [{ name: 'SQLite Database', extensions: ['sqlite', 'db'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  fs.writeFileSync(result.filePath, Buffer.from(bytes));
  return { canceled: false, path: result.filePath };
});

ipcMain.handle('db:restore', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Restore PaisaLedger SQLite Backup',
    properties: ['openFile'],
    filters: [{ name: 'SQLite Database', extensions: ['sqlite', 'db'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return { canceled: true };
  const buf = fs.readFileSync(result.filePaths[0]);
  return { canceled: false, bytes: new Uint8Array(buf), path: result.filePaths[0] };
});

ipcMain.handle('file:exportText', async (_event, payload) => {
  const { defaultName, content, filters } = payload || {};
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export File',
    defaultPath: defaultName || 'export.csv',
    filters: filters || [{ name: 'CSV Files', extensions: ['csv'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  fs.writeFileSync(result.filePath, String(content ?? ''), 'utf8');
  return { canceled: false, path: result.filePath };
});

ipcMain.handle('file:openCsv', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import Portfolio CSV',
    properties: ['openFile'],
    filters: [{ name: 'CSV Files', extensions: ['csv', 'txt'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return { canceled: true };
  const content = fs.readFileSync(result.filePaths[0], 'utf8');
  return { canceled: false, content, path: result.filePaths[0] };
});

// 100% offline local STT bridge (whisper.cpp / faster-whisper / vosk)
ipcMain.handle('voice:status', async (_event, config) => {
  return detectVoiceEngine(config || {});
});

ipcMain.handle('voice:transcribe', async (_event, payload) => {
  const { wavBytes, config } = payload || {};
  return transcribeWavLocally(wavBytes, config || {}, app.getPath('temp'));
});

// Optional user-triggered online portfolio NAV/price refresh
ipcMain.handle('portfolio:sync', async (_event, payload) => {
  const { holdings, offlineOnly } = payload || {};
  if (offlineOnly) {
    return { ok: false, error: 'Offline-Only Mode is enabled. Disable it in Settings to sync prices.' };
  }
  const list = Array.isArray(holdings) ? holdings : [];
  const mfList = list.filter((h) => h.kind === 'mutual_fund');
  const stockList = list.filter((h) => h.kind === 'stock');

  const updates = [];
  const warnings = [];

  if (mfList.length > 0) {
    const mfResult = await syncAmfiNavs(mfList);
    updates.push(...mfResult.updates);
    warnings.push(...mfResult.warnings);
  }
  if (stockList.length > 0) {
    const stockResult = await syncYahooStocks(stockList);
    updates.push(...stockResult.updates);
    warnings.push(...stockResult.warnings);
  }

  return { ok: true, updates, warnings, syncedAt: new Date().toISOString() };
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
