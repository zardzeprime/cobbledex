// CobbleDex para PC: janela principal, painel por cima do jogo, atalhos globais e leitura da tela.
// Só lê a imagem da tela e, com o Sábio ligado, o registro do jogo. Não abre, altera nem conversa com o Minecraft.
const { app, BrowserWindow, Menu, Tray, desktopCapturer, globalShortcut, ipcMain, nativeImage, net, protocol, screen, shell } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const ocr = require('./ocr.cjs');
const update = require('./update.cjs');
const gamelog = require('./gamelog.cjs');
const voice = require('./voice.cjs');

const DIST = path.join(__dirname, '..', 'dist');
const ORIGIN = 'app://cobbledex';
const OLLAMA = 'http://127.0.0.1:11434';

// O jogo precisa mais da placa de vídeo do que este app.
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('renderer-process-limit', '1');
app.commandLine.appendSwitch('process-per-site'); // app e painel dividem o mesmo processo
app.commandLine.appendSwitch('in-process-gpu'); // sem um processo só para a GPU
app.commandLine.appendSwitch('js-flags', '--optimize-for-size');
try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* sem permissão: segue normal */ } // o jogo vem primeiro
// nada de baixar componentes do Chromium por conta própria
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

/* ---------- configuração ---------- */
const DEFAULTS = { hotkeyScan: 'F9', hotkeyOverlay: 'F10', hotkeySave: 'F7', hotkeyNext: 'F8', hotkeyField: 'F6', hotkeySage: 'F4', sage: false, sageVoice: true, sageVoiceName: '', sageVolume: 80, sageTalk: 'normal', record: false, auto: false, autoSeconds: 4, display: '', overlay: false, startup: false, llm: false, llmModel: '', generic: false, overlayPos: null };
const CONFIG = () => path.join(app.getPath('userData'), 'config.json');
let config = { ...DEFAULTS };
function loadConfig() {
  try { config = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG(), 'utf8')) }; } catch { /* primeira vez */ }
}
function saveConfig() {
  try { fs.writeFileSync(CONFIG(), JSON.stringify(config, null, 2)); } catch { /* disco cheio ou sem permissão: segue em memória */ }
}
/** Aceita só chaves conhecidas, com o tipo certo. */
function cleanConfig(c) {
  const out = {};
  for (const k of ['hotkeyScan', 'hotkeyOverlay', 'hotkeySave', 'hotkeyNext', 'hotkeyField', 'hotkeySage', 'sageVoiceName', 'display', 'llmModel']) if (typeof c?.[k] === 'string' && c[k].length < 120) out[k] = c[k];
  for (const k of ['auto', 'startup', 'llm', 'generic', 'record', 'sage', 'sageVoice']) if (typeof c?.[k] === 'boolean') out[k] = c[k];
  if (Number.isFinite(c?.autoSeconds)) out.autoSeconds = Math.max(2, Math.min(30, Math.round(c.autoSeconds)));
  if (Number.isFinite(c?.sageVolume)) out.sageVolume = Math.max(0, Math.min(100, Math.round(c.sageVolume)));
  if (['pouco', 'normal', 'muito'].includes(c?.sageTalk)) out.sageTalk = c.sageTalk;
  return out;
}

/* ---------- janelas ---------- */
let main = null, overlay = null, tray = null, overlayGone = null, lastScan = null;
const broadcast = (channel, v) => { for (const w of [main, overlay]) if (w && !w.isDestroyed()) w.webContents.send(channel, v); };
const webPreferences = { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' };

function lock(win) {
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN)) e.preventDefault(); });
}

function openMain(route = '/') {
  if (main) {
    if (main.isMinimized()) main.restore();
    main.show();
    main.focus();
    if (route !== '/') main.webContents.send('navigate', route);
    return;
  }
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  main = new BrowserWindow({
    width: Math.min(1320, width), height: Math.min(860, height), minWidth: 420, minHeight: 560, backgroundColor: '#131614', autoHideMenuBar: true, show: false,
    title: 'CobbleDex', icon: path.join(DIST, 'icons/icon-512.png'), webPreferences
  });
  lock(main);
  main.once('ready-to-show', () => main?.show());
  // fechar solta a memória da janela; o app continua na bandeja com os atalhos
  main.on('closed', () => { main = null; });
  void main.loadURL(ORIGIN + route);
}

const OVER_W = 300;
/** Cria o painel sem mostrar: é nele que o Sábio fala. */
function ensureOverlay() {
  clearTimeout(overlayGone);
  if (!overlay) {
    const area = gameDisplay().workArea;
    const pos = config.overlayPos && screen.getAllDisplays().some((d) => inside(config.overlayPos, d.workArea)) ? config.overlayPos
      : { x: area.x + area.width - OVER_W - 16, y: area.y + Math.round(area.height * 0.32) };
    overlay = new BrowserWindow({
      ...pos, width: OVER_W, height: 200, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
      skipTaskbar: true, show: false, hasShadow: false, focusable: false, alwaysOnTop: true, title: 'CobbleDex painel', webPreferences
    });
    overlay.setAlwaysOnTop(true, 'screen-saver');
    overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    lock(overlay);
    overlay.once('ready-to-show', () => { if (config.overlay) overlay?.showInactive(); });
    overlay.on('moved', () => { const [x, y] = overlay.getPosition(); config.overlayPos = { x, y }; saveConfig(); });
    overlay.on('closed', () => { overlay = null; });
    void overlay.loadURL(`${ORIGIN}/overlay`);
    return true;
  }
  return false;
}
function showOverlay() {
  config.overlay = true;
  if (!ensureOverlay()) overlay.showInactive();
}
function hideOverlay() {
  if (field) setField(false); // sem painel não há por que olhar a tela
  config.overlay = false;
  overlay?.hide();
  clearTimeout(overlayGone);
  if (!config.sage) overlayGone = setTimeout(() => overlay?.destroy(), 90_000); // escondido há um tempo: devolve a memória
}
const inside = (p, a) => p.x >= a.x - 20 && p.y >= a.y - 20 && p.x < a.x + a.width - 40 && p.y < a.y + a.height - 40;
const toggleOverlay = (v = !(overlay?.isVisible())) => (v ? showOverlay() : hideOverlay());

/* ---------- captura e leitura ---------- */
const gameDisplay = () => screen.getAllDisplays().find((d) => String(d.id) === config.display) || screen.getPrimaryDisplay();

async function capture(maxWidth = 2560) {
  const d = gameDisplay();
  const w = Math.round(d.size.width * d.scaleFactor), h = Math.round(d.size.height * d.scaleFactor);
  const k = Math.min(1, maxWidth / w);
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(w * k), height: Math.round(h * k) } });
  const src = sources.find((s) => s.display_id === String(d.id)) || (sources.length === 1 ? sources[0] : null);
  return src && !src.thumbnail.isEmpty() ? { image: src.thumbnail, display: d } : null;
}

/** Bitmap da tela com as nossas próprias janelas apagadas, para não ler a si mesmo. */
function toBitmap({ image, display }) {
  const { width, height } = image.getSize();
  const data = image.toBitmap();
  for (const win of [overlay, main]) {
    if (!win || win.isDestroyed() || !win.isVisible() || win.isMinimized()) continue;
    if (win === main && !win.isFocused()) continue; // atrás do jogo não aparece na captura
    const b = win.getBounds(), kx = width / display.bounds.width, ky = height / display.bounds.height;
    const x0 = Math.max(0, Math.floor((b.x - display.bounds.x) * kx)), x1 = Math.min(width, Math.ceil((b.x - display.bounds.x + b.width) * kx));
    const y0 = Math.max(0, Math.floor((b.y - display.bounds.y) * ky)), y1 = Math.min(height, Math.ceil((b.y - display.bounds.y + b.height) * ky));
    if (x1 > x0) for (let y = y0; y < y1; y++) data.fill(0, (y * width + x0) * 4, (y * width + x1) * 4);
  }
  return { data, width, height };
}

let scanning = null;
function scan(auto = false) {
  return (scanning ??= (async () => {
    const t = Date.now();
    if (!auto) broadcast('status', 'lendo');
    try {
      const shot = await capture();
      if (!shot) throw new Error('sem-captura');
      if (config.record && !auto) keepShot(shot.image);
      const { width } = shot.image.getSize();
      const shrink = width / (shot.display.size.width * shot.display.scaleFactor);
      const { words, scene } = await ocr.readAll({ ...toBitmap(shot), shrink }, { auto, generic: config.generic });
      const result = { words, scene, ms: Date.now() - t, at: Date.now(), auto };
      if (!auto || words.length || scene) { lastScan = result; broadcast('scan', result); }
      return result;
    } catch (e) {
      console.error(e);
      const result = { words: [], ms: Date.now() - t, at: Date.now(), auto, error: e.message === 'sem-captura' ? 'Não consegui capturar a tela. Confira o monitor escolhido em Ajustes.' : 'A leitura falhou. Tente de novo.' };
      if (!auto) { lastScan = result; broadcast('scan', result); }
      return result;
    }
  })().finally(() => { scanning = null; broadcast('status', field ? 'campo' : ''); }));
}

/* ---------- gravação de telas (só quando a pessoa liga, e só neste PC) ---------- */
const SHOTS = () => path.join(app.getPath('pictures'), 'CobbleDex');
function keepShot(image) {
  try {
    const dir = SHOTS();
    fs.mkdirSync(dir, { recursive: true });
    if (fs.readdirSync(dir).length >= 100) return; // não enche o disco
    fs.writeFile(path.join(dir, `tela-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`), image.toPNG(), (e) => { if (e) console.error(e); });
  } catch (e) { console.error(e); }
}

/* ---------- Pokédex de campo: acompanha o Pokémon que está na mira ---------- */
let field = false, fieldTimer = null, aimed = '', doubt = '';
function setField(on) {
  clearTimeout(fieldTimer);
  field = on;
  aimed = '';
  if (on) { showOverlay(); fieldTimer = setTimeout(fieldLoop, 50); }
  broadcast('status', on ? 'campo' : '');
  trayMenu();
}
/** Lê só o nome que está na mira. */
async function look(shot, still) {
  const t = Date.now();
  const { words, scene } = await ocr.readAll(toBitmap(shot), { aim: true });
  const key = words.map((w) => w.text).join(' ');
  // olhou para o lado: mantém o último na tela
  // sem nome legível, só vale se repetir: pode ser um quadro em movimento
  const clear = /[a-z]{3}/i.test(words[0]?.text || '') || doubt === key;
  doubt = key;
  if (still() && scene && clear && key !== aimed) { aimed = key; lastScan = { words, scene, ms: Date.now() - t, at: Date.now(), auto: true }; broadcast('scan', lastScan); }
}
async function fieldLoop() {
  const t = Date.now();
  try {
    const shot = scanning ? null : await capture();
    if (shot && field) await look(shot, () => field);
  } catch (e) { console.error(e); }
  // descansa pelo menos 4× o que a leitura custou
  if (field) fieldTimer = setTimeout(fieldLoop, Math.max(900, (Date.now() - t) * 4));
}

/* ---------- modo automático ---------- */
let timer = null, lastTiny = null, misses = 0, turn = 0, stopLog = null, fighting = false;
/** Miniatura do canto onde fica a placa do adversário. */
function tiny(image) {
  const { width, height } = image.getSize();
  // fora do Cobblemon não há lugar fixo para a placa: compara a tela toda
  if (config.generic) return image.resize({ width: 64, height: 36, quality: 'good' }).toBitmap();
  return image.crop({ x: Math.floor(width * 0.72), y: 0, width: Math.floor(width * 0.28), height: Math.floor(height * 0.16) }).resize({ width: 48, height: 16, quality: 'good' }).toBitmap();
}
const changed = (a, b) => { if (!a || a.length !== b.length) return true; let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length > 6; };
function schedule() {
  clearTimeout(timer);
  lastTiny = null;
  misses = 0;
  if (!config.auto && !config.sage) return;
  const loop = async () => {
    try {
      // o Sábio também repara em quem está na mira, e para isso precisa da tela inteira
      const aim = config.sage && !config.generic && !field;
      const shot = await capture(aim ? undefined : 480);
      const t = shot && tiny(shot.image);
      // andando, o canto da tela muda o tempo todo: sem batalha à vista, a leitura cara fica mais rara
      const due = !aim || turn++ % (1 + Math.min(3, Math.floor(misses / 4))) === 0;
      if (shot && aim && !scanning) await look(shot, () => config.sage);
      if (t && due && changed(lastTiny, t)) {
        lastTiny = t;
        const r = await scan(true);
        misses = r.words.length || r.scene ? 0 : misses + 1;
        if (r.scene?.kind === 'battle') fighting = true;
        // duas leituras seguidas sem as placas: a batalha acabou
        else if (fighting && misses > 1) { fighting = false; broadcast('game', { type: 'battle-end' }); }
        if ((r.words.length || r.scene) && !overlay?.isVisible()) showOverlay();
      }
    } catch (e) { console.error(e); }
    // fora de batalha vai espaçando as leituras, até 4× o intervalo
    if (config.sage && !config.generic) timer = setTimeout(loop, config.autoSeconds * 1000);
    else if (config.auto || config.sage) timer = setTimeout(loop, config.autoSeconds * (config.generic ? 2000 : 1000) * (1 + Math.min(3, misses / 4)));
  };
  timer = setTimeout(loop, 500);
}

/** Liga ou desliga tudo o que o Sábio precisa. */
function setSage() {
  if (config.sage && !stopLog) { ensureOverlay(); stopLog = gamelog.watch((e) => broadcast('game', e)); }
  if (!config.sage && stopLog) { voice.stop(); stopLog(); stopLog = null; if (!overlay?.isVisible()) hideOverlay(); }
}

/* ---------- atalhos e bandeja ---------- */
function bindKeys() {
  globalShortcut.unregisterAll();
  const failed = [];
  const bind = (k, f) => { let ok = false; try { ok = globalShortcut.register(k, f); } catch { /* combinação inválida */ } if (!ok) failed.push(k); };
  bind(config.hotkeyScan, () => { showOverlay(); void scan(); });
  const used = new Set([config.hotkeyScan]);
  const command = (c) => () => { if (overlay?.isVisible()) overlay.webContents.send('command', c); };
  for (const [k, f] of [[config.hotkeyOverlay, () => toggleOverlay()], [config.hotkeySave, command('save')], [config.hotkeyNext, command('next')], [config.hotkeyField, () => (config.generic ? (showOverlay(), void scan()) : setField(!field))], ...(config.sage ? [[config.hotkeySage, () => overlay?.webContents.send('command', 'report')]] : [])]) {
    if (used.has(k)) failed.push(k); else bind(k, f);
    used.add(k);
  }
  return failed;
}
function trayMenu() {
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir CobbleDex', click: () => openMain() },
    { label: 'Ler a tela', accelerator: config.hotkeyScan, registerAccelerator: false, click: () => { showOverlay(); void scan(); } },
    { label: 'Mostrar ou esconder o painel', accelerator: config.hotkeyOverlay, registerAccelerator: false, click: () => toggleOverlay() },
    ...(config.generic ? [] : [{ label: 'Pokédex de campo', type: 'checkbox', checked: field, accelerator: config.hotkeyField, registerAccelerator: false, click: () => setField(!field) }]),
    { label: 'Sábio', type: 'checkbox', checked: config.sage, click: (i) => applyConfig({ sage: i.checked }) },
    { label: 'Ler sozinho', type: 'checkbox', checked: config.auto, click: (i) => applyConfig({ auto: i.checked }) },
    { type: 'separator' },
    ...(update.status().state === 'available' ? [{ label: `Atualizar para a versão ${update.status().version}`, click: () => { openMain('/ajustes'); void update.install(); } }] : []),
    { label: 'Sair', click: () => app.quit() }
  ]));
}
let failedKeys = [];
function applyConfig(patch) {
  const c = cleanConfig(patch);
  const before = config;
  config = { ...config, ...c };
  if (c.hotkeyScan || c.hotkeyOverlay || c.hotkeySave || c.hotkeyNext || c.hotkeyField || c.hotkeySage || config.sage !== before.sage) failedKeys = bindKeys();
  if (config.sage !== before.sage) { setSage(); if (config.sage) showOverlay(); }
  if (config.sage !== before.sage || config.auto !== before.auto || config.autoSeconds !== before.autoSeconds || config.display !== before.display) schedule();
  if (config.startup !== before.startup && app.isPackaged) app.setLoginItemSettings({ openAtLogin: config.startup, args: ['--hidden'] });
  if (Object.keys(c).length) { saveConfig(); trayMenu(); broadcast('config', config); }
  return { config, failedKeys };
}

/* ---------- Ollama (opcional, só nesta máquina) ---------- */
async function llmModels() {
  try {
    const r = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(1500) });
    return (await r.json()).models.map((m) => m.name);
  } catch { return []; }
}
async function llmAsk(sender, id, messages) {
  const clean = (Array.isArray(messages) ? messages : []).slice(-10).map((m) => ({ role: String(m.role), content: String(m.content).slice(0, 12000) }));
  const r = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(180_000),
    // keep_alive curto: o modelo sai da memória logo depois da conversa
    body: JSON.stringify({ model: config.llmModel, messages: clean, stream: true, think: false, keep_alive: '2m', options: { num_ctx: 4096, temperature: 0.3 } })
  });
  if (!r.ok) throw new Error(`Ollama respondeu ${r.status}`);
  let buf = '', full = '';
  const dec = new TextDecoder();
  for await (const part of r.body) {
    buf += dec.decode(part, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const l of lines) {
      if (!l.trim()) continue;
      const t = JSON.parse(l).message?.content || '';
      full += t;
      if (t && !sender.isDestroyed()) sender.send(`llm-${id}`, t);
    }
  }
  return full;
}

async function smoke(file) {
  let code = 1;
  if (file === 'update') { // instala a versão nova por cima e sai
    const s = await update.check();
    if (s.state !== 'available') { console.error(s); app.exit(1); return; }
    await update.install(false);
    return;
  }
  try {
    const image = nativeImage.createFromPath(file);
    const words = await ocr.read({ data: image.toBitmap(), ...image.getSize() });
    const page = await serve({ url: `${ORIGIN}/time` });
    const text = words.map((w) => w.text).join(' ');
    fs.writeFileSync(`${file}.txt`, `${page.status} ${text}`);
    if (page.status === 200 && text.includes('Dragonite')) code = 0;
  } catch (e) { fs.writeFileSync(`${file}.txt`, String(e.stack)); }
  app.exit(code);
}

/* ---------- início ---------- */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'";
async function serve(req) {
  const url = new URL(req.url);
  if (url.pathname.startsWith('/voz/')) {
    const f = voice.fileFor(url.pathname.slice(5));
    try { return new Response(await fs.promises.readFile(f), { headers: { 'content-type': 'audio/wav', 'cache-control': 'no-store' } }); } catch { return new Response('', { status: 404 }); }
  }
  let file = path.normalize(path.join(DIST, decodeURIComponent(url.pathname)));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) return new Response('', { status: 403 });
  const isFile = /\.[a-z0-9]+$/i.test(url.pathname);
  if (!isFile) file = path.join(DIST, 'index.html');
  try {
    const r = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(r.headers);
    if (!isFile) headers.set('Content-Security-Policy', CSP);
    return new Response(r.body, { status: 200, headers });
  } catch { return new Response('', { status: 404 }); }
}

app.on('second-instance', () => openMain());
app.on('window-all-closed', () => { /* segue na bandeja */ });
app.on('activate', () => openMain());
app.on('will-quit', () => { globalShortcut.unregisterAll(); voice.stop(); saveConfig(); });

app.whenReady().then(() => {
  loadConfig();
  app.setAppUserModelId('app.cobbledex.desktop');
  Menu.setApplicationMenu(null);
  protocol.handle('app', serve);
  // nenhum recurso do site precisa de câmera, microfone, localização etc.
  const { session } = require('electron');
  session.defaultSession.setSpellCheckerLanguages([]); // evita baixar dicionário
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(p === 'clipboard-sanitized-write'));

  ipcMain.handle('scan', () => scan());
  ipcMain.handle('last-scan', () => lastScan);
  ipcMain.handle('config', () => config);
  ipcMain.handle('set-config', (_e, c) => applyConfig(c));
  ipcMain.on('field', (_e, on) => { if (!config.generic) setField(!!on); });
  ipcMain.handle('field-on', () => field);
  ipcMain.on('open-shots', () => { try { fs.mkdirSync(SHOTS(), { recursive: true }); void shell.openPath(SHOTS()); } catch (e) { console.error(e); } });
  ipcMain.handle('update', () => update.status());
  ipcMain.handle('update-check', () => update.check());
  ipcMain.on('update-install', () => void update.install());
  voice.clean();
  voice.onStatus((s) => broadcast('voice-status', s));
  ipcMain.handle('voice-status', () => voice.status());
  ipcMain.on('voice-install', () => void voice.install());
  ipcMain.on('voice-say', (e, id, text) => void voice.say(Number(id), String(text), (m) => { if (!e.sender.isDestroyed()) e.sender.send('voice', m); }));
  ipcMain.on('voice-quiet', () => voice.quiet());
  ipcMain.on('voice-warm', (_e, list) => { if (Array.isArray(list)) void voice.warm(list.filter((x) => typeof x === 'string')); });
  ipcMain.handle('displays', () => screen.getAllDisplays().map((d, i) => ({ id: String(d.id), label: `Monitor ${i + 1} (${d.size.width}×${d.size.height})` })));
  ipcMain.handle('preview', async () => { const s = await capture(960).catch(() => null); return s ? `data:image/jpeg;base64,${s.image.toJPEG(70).toString('base64')}` : null; });
  ipcMain.handle('memory', () => Math.round(app.getAppMetrics().reduce((n, m) => n + (m.memory.privateBytes || m.memory.workingSetSize), 0) / 1024));
  ipcMain.handle('llm-models', llmModels);
  ipcMain.handle('llm-ask', (e, id, messages) => llmAsk(e.sender, Number(id), messages));
  ipcMain.on('overlay', (_e, v) => toggleOverlay(typeof v === 'boolean' ? v : undefined));
  ipcMain.on('overlay-height', (e, h) => {
    if (!overlay || e.sender !== overlay.webContents || !Number.isFinite(h)) return;
    const max = gameDisplay().workArea.height - 40;
    overlay.setBounds({ ...overlay.getBounds(), width: OVER_W, height: Math.max(60, Math.min(max, Math.round(h))) });
  });
  ipcMain.on('open', (_e, p) => openMain(typeof p === 'string' && p.startsWith('/') ? p : '/'));

  // Autoteste usado no build: lê uma batalha salva com o app já empacotado e sai.
  if (process.env.COBBLEDEX_SMOKE) { void smoke(process.env.COBBLEDEX_SMOKE); return; }

  const icon = nativeImage.createFromPath(path.join(DIST, 'icons/icon-72.png')).resize({ width: 32, height: 32 });
  try {
    tray = new Tray(icon);
    tray.setToolTip('CobbleDex');
    tray.on('click', () => openMain());
  } catch (e) { console.error('bandeja indisponível', e); }
  config.overlay = false;
  failedKeys = bindKeys();
  trayMenu();
  setSage();
  schedule();
  let seen = '';
  update.start((s) => { broadcast('update', s); if (s.state !== seen) { seen = s.state; trayMenu(); } });
  if (!process.argv.includes('--hidden') || !tray) openMain();
});
