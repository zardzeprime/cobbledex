const { contextBridge, ipcRenderer } = require('electron');

const on = (channel, cb) => {
  const f = (_e, v) => cb(v);
  ipcRenderer.on(channel, f);
  return () => ipcRenderer.off(channel, f);
};
let asks = 0;

contextBridge.exposeInMainWorld('cobble', {
  version: process.versions.electron,
  scan: () => ipcRenderer.invoke('scan'),
  onScan: (cb) => {
    void ipcRenderer.invoke('last-scan').then((r) => r && cb(r)); // janela aberta depois da leitura
    return on('scan', cb);
  },
  onCommand: (cb) => on('command', cb),
  onGame: (cb) => on('game', cb),
  voiceStatus: () => ipcRenderer.invoke('voice-status'),
  onVoiceStatus: (cb) => on('voice-status', cb),
  voiceInstall: () => ipcRenderer.send('voice-install'),
  voiceSay: (id, text) => ipcRenderer.send('voice-say', id, text),
  voiceQuiet: () => ipcRenderer.send('voice-quiet'),
  voiceWarm: (list) => ipcRenderer.send('voice-warm', list),
  onVoice: (cb) => on('voice', cb),
  onStatus: (cb) => {
    void ipcRenderer.invoke('field-on').then((f) => f && cb('campo')); // painel aberto pela própria Pokédex de campo
    return on('status', cb);
  },
  field: (v) => ipcRenderer.send('field', v),
  openShots: () => ipcRenderer.send('open-shots'),
  getConfig: () => ipcRenderer.invoke('config'),
  setConfig: (c) => ipcRenderer.invoke('set-config', c),
  onConfig: (cb) => on('config', cb),
  update: () => ipcRenderer.invoke('update'),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  installUpdate: () => ipcRenderer.send('update-install'),
  onUpdate: (cb) => on('update', cb),
  displays: () => ipcRenderer.invoke('displays'),
  preview: () => ipcRenderer.invoke('preview'),
  toggleOverlay: (v) => ipcRenderer.send('overlay', v),
  resizeOverlay: (h) => ipcRenderer.send('overlay-height', h),
  openMain: (path) => ipcRenderer.send('open', path),
  onNavigate: (cb) => on('navigate', cb),
  memory: () => ipcRenderer.invoke('memory'),
  llmModels: () => ipcRenderer.invoke('llm-models'),
  llmAsk: (messages, onToken) => {
    const id = ++asks;
    const off = on(`llm-${id}`, onToken);
    return ipcRenderer.invoke('llm-ask', id, messages).finally(off);
  }
});
