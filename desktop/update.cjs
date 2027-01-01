// Atualização do app instalado. Só confere se há versão nova; baixar e instalar depende de um clique.
const { app, shell } = require('electron');

const PAGE = 'https://github.com/zardzeprime/cobbledex/releases/latest';
const EVERY = 12 * 60 * 60 * 1000;
// a versão portátil não tem instalação para atualizar: abre a página de download
const portable = !!process.env.PORTABLE_EXECUTABLE_FILE;

let updater = null, status = { state: 'idle', current: app.getVersion() }, tell = () => {};
const set = (s) => { status = { ...status, ...s }; tell(status); };

function load() {
  if (updater) return updater;
  updater = require('electron-updater').autoUpdater;
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = true;
  updater.logger = process.env.COBBLEDEX_SMOKE ? console : { info() {}, debug() {}, warn: console.warn, error: console.error };
  updater.on('download-progress', (p) => { const pct = Math.round(p.percent); if (pct !== status.pct) set({ state: 'downloading', pct }); });
  updater.on('error', () => {}); // tratado em quem chamou
  return updater;
}

async function check() {
  if (!app.isPackaged || ['checking', 'downloading', 'installing'].includes(status.state)) return status;
  set({ state: 'checking' });
  try {
    const r = await load().checkForUpdates();
    if (r?.isUpdateAvailable) set({ state: 'available', version: r.updateInfo.version, portable });
    else set({ state: 'none' });
  } catch (e) { console.error('atualização', e.stack); set({ state: 'error' }); }
  return status;
}

/** Baixa (conferindo a soma do arquivo), instala e reabre. */
async function install(reopen = true) {
  if (portable) { void shell.openExternal(PAGE); return; }
  if (status.state !== 'available') return;
  set({ state: 'downloading', pct: 0 });
  try {
    await load().downloadUpdate();
    set({ state: 'installing' });
    setTimeout(() => updater.quitAndInstall(true, reopen), 300);
  } catch (e) { console.error('atualização', e.message); set({ state: 'error' }); }
}

function start(onChange) {
  tell = onChange;
  if (!app.isPackaged) return;
  setTimeout(check, 15_000).unref?.(); // depois de abrir, sem atrasar nada
  setInterval(check, EVERY).unref?.();
}

module.exports = { start, check, install, status: () => status };
