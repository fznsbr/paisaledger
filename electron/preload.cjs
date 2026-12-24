const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('paisaDesktop', {
  isElectron: true,
  loadDb: () => ipcRenderer.invoke('db:load'),
  saveDb: (bytes) => ipcRenderer.invoke('db:save', bytes),
  getDbPath: () => ipcRenderer.invoke('db:path'),
  backupDb: (bytes) => ipcRenderer.invoke('db:backup', bytes),
  restoreDb: () => ipcRenderer.invoke('db:restore'),
  exportText: (payload) => ipcRenderer.invoke('file:exportText', payload),
  openCsv: () => ipcRenderer.invoke('file:openCsv'),
  getVoiceStatus: (config) => ipcRenderer.invoke('voice:status', config),
  transcribeWav: (payload) => ipcRenderer.invoke('voice:transcribe', payload),
  syncPortfolioPrices: (payload) => ipcRenderer.invoke('portfolio:sync', payload),
});
