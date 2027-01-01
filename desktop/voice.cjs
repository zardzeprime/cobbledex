// Voz Alex (Kokoro), gerada neste PC. Baixa uma vez, roda em processo separado e guarda cada frase pronta.
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { app, net, utilityProcess } = require('electron');
const { speller } = require('./pronounce.cjs');

// A versão completa gera duas vezes mais rápido que a compactada (int8) no processador.
const PACK = 'kokoro-multi-lang-v1_0';
const OLD = 'kokoro-int8-multi-lang-v1_0';
const URL_ = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${PACK}.tar.bz2`;
const SHA = '554078e536e7f426be00f3bda601307dbc26b3baa3607af962abe61fe167c25c';
const SIZE = 349894751;
const NEED = ['model.onnx', 'voices.bin', 'tokens.txt', 'espeak-ng-data'];
const IDLE_MS = 300_000; // calado há um tempo: devolve a memória
const CACHE_MAX = 150 * 1024 * 1024;

const ROOT = () => path.join(app.getPath('userData'), 'voz');
const MODEL = () => path.join(ROOT(), PACK);
const CACHE = () => path.join(ROOT(), 'frases');
const installed = () => NEED.every((f) => fs.existsSync(path.join(MODEL(), f)));

/** Apaga o modelo que não é mais usado e as frases gravadas com ele. */
function clean() {
  try {
    if (!fs.existsSync(path.join(ROOT(), OLD))) return;
    for (const d of [path.join(ROOT(), OLD), CACHE()]) fs.rmSync(d, { recursive: true, force: true });
  } catch (e) { console.error('voz', e); }
}

/* ---------- download ---------- */
let state = null, notify = () => {};
const status = () => state || { state: installed() ? 'ready' : 'none' };
const set = (s) => { state = s; notify(s); };

async function install() {
  if (['downloading', 'ready'].includes(status().state)) return;
  set({ state: 'downloading', pct: 0 });
  const tmp = path.join(ROOT(), 'baixando'), file = path.join(tmp, 'voz.tar.bz2');
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    const r = await net.fetch(URL_);
    if (!r.ok || !r.body) throw new Error(`download ${r.status}`);
    const out = await fs.promises.open(file, 'w'), hash = crypto.createHash('sha256');
    let got = 0, shown = 0;
    try {
      for await (const part of r.body) {
        await out.write(part);
        hash.update(part);
        got += part.length;
        const pct = Math.min(99, Math.floor((got / SIZE) * 100));
        if (pct > shown) { shown = pct; set({ state: 'downloading', pct }); }
      }
    } finally { await out.close(); }
    if (hash.digest('hex') !== SHA) throw new Error('arquivo diferente do esperado');
    // o tar do próprio Windows sabe abrir bz2; só sai o que o português usa
    const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
    await new Promise((ok, no) => execFile(tar, ['-xjf', 'voz.tar.bz2', ...NEED.map((f) => `${PACK}/${f}`)], { cwd: tmp, windowsHide: true }, (e) => (e ? no(e) : ok())));
    fs.rmSync(MODEL(), { recursive: true, force: true });
    fs.renameSync(path.join(tmp, PACK), MODEL());
    if (!installed()) throw new Error('pacote incompleto');
    set({ state: 'ready' });
  } catch (e) {
    console.error('voz', e);
    set({ state: 'error' });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/* ---------- gerar ---------- */
let worker = null, idle = null, job = 0, busy = null;
const queue = [];

function start() {
  if (worker) return worker;
  const w = utilityProcess.fork(path.join(__dirname, 'voice-worker.cjs'), [MODEL()], { serviceName: 'CobbleDex voz' });
  worker = w;
  w.on('spawn', () => { try { os.setPriority(w.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* segue normal */ } });
  w.on('message', (m) => { if (busy?.id === m.id) { const b = busy; busy = null; b.done(!!m.ok); pump(); } });
  w.on('exit', () => { if (worker === w) worker = null; if (busy) { const b = busy; busy = null; b.done(false); pump(); } });
  return w;
}
function stop() { clearTimeout(idle); queue.splice(0).forEach((q) => q.done(false)); worker?.kill(); }
function pump() {
  clearTimeout(idle);
  if (busy) return;
  busy = queue.shift() || null;
  if (busy) start().postMessage({ id: busy.id, text: busy.text, file: busy.file });
  else { idle = setTimeout(() => worker?.kill(), IDLE_MS); idle.unref?.(); }
}

let spell = null;
/** Troca a escrita dos nomes de Pokémon para a voz ler direito. */
function spoken(text) {
  try { spell ??= speller(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'dist', 'data', 'dex-index.json'), 'utf8')).map((p) => p.name)); } catch { spell = (t) => t; }
  return spell(text);
}

const nameOf = (text) => `${crypto.createHash('sha1').update(`alex2|${text}`).digest('hex')}.wav`;
/** Arquivo da frase. Gera só se ainda não existir. `first` passa na frente do que é só preparo. */
function phrase(raw, first) {
  const text = spoken(raw);
  const name = nameOf(text), file = path.join(CACHE(), name);
  if (fs.existsSync(file)) { const now = new Date(); fs.utimes(file, now, now, () => {}); return Promise.resolve(name); }
  return new Promise((ok) => {
    const q = { id: ++job, text, file, first, done: (fine) => ok(fine ? name : null) };
    const at = first ? queue.findIndex((x) => !x.first) : -1;
    if (at < 0) queue.push(q); else queue.splice(at, 0, q);
    pump();
  });
}

/** Apaga as frases menos usadas quando a pasta passa do limite. */
function trim() {
  try {
    const all = fs.readdirSync(CACHE()).map((n) => { const s = fs.statSync(path.join(CACHE(), n)); return { n, size: s.size, at: s.mtimeMs }; }).sort((a, b) => b.at - a.at);
    let sum = 0;
    for (const f of all) { sum += f.size; if (sum > CACHE_MAX) fs.unlinkSync(path.join(CACHE(), f.n)); }
  } catch { /* ainda não há frases */ }
}

const split = (text) => (String(text).slice(0, 900).match(/[^.!?]+[.!?]*/g) || []).map((s) => s.trim()).filter(Boolean)
  .reduce((l, s) => { if (l.length && /\b(Mr|Jr)\.$/.test(l[l.length - 1])) l[l.length - 1] += ` ${s}`; else l.push(s); return l; }, []);

let speaking = 0;
/** Entrega as frases na ordem, cada uma assim que fica pronta. */
async function say(id, text, send) {
  const me = (speaking = id);
  if (status().state !== 'ready') { send({ id, fail: true }); return; }
  fs.mkdirSync(CACHE(), { recursive: true });
  // a fala anterior que ainda não foi gerada perdeu a vez
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].first) queue.splice(i, 1)[0].done(false);
  const parts = split(text).map((s) => phrase(s, true));
  for (const [i, p] of parts.entries()) {
    const name = await p;
    if (speaking !== me) return;
    if (!name) { send({ id, fail: i === 0, end: true }); return; }
    send({ id, url: `/voz/${name}`, end: i === parts.length - 1 });
  }
}
const quiet = () => { speaking = 0; for (let i = queue.length - 1; i >= 0; i--) if (queue[i].first) queue.splice(i, 1)[0].done(false); };
/** Deixa prontas as frases que mais se repetem, uma por vez e só quando não há fala na fila. */
async function warm(list) {
  if (status().state !== 'ready') return;
  fs.mkdirSync(CACHE(), { recursive: true });
  trim();
  await Promise.all([...new Set(list.flatMap(split))].slice(0, 200).map((s) => phrase(s, false)));
}
/** Caminho de uma frase pronta, para o app:// servir. */
const fileFor = (name) => (/^[0-9a-f]{40}\.wav$/.test(name) ? path.join(CACHE(), name) : null);

module.exports = { clean, status, install, say, quiet, warm, stop, fileFor, split, onStatus: (f) => { notify = f; } };
