// Leitura de texto da tela. Sem dependência do Electron, para poder testar em Node puro.
const path = require('node:path');

const IDLE_MS = 45_000; // sem uso, o motor sai da memória
let worker = null;
let starting = null;
let idle = null;
let queue = Promise.resolve();

const unpacked = (p) => p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');

async function getWorker() {
  if (worker) return worker;
  starting ??= (async () => {
    const { createWorker } = require('tesseract.js');
    const w = await createWorker('eng', 1, {
      langPath: unpacked(path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int')),
      workerPath: unpacked(path.join(path.dirname(require.resolve('tesseract.js/package.json')), 'src/worker-script/node/index.js')),
      cacheMethod: 'none',
      gzip: true,
      errorHandler: (e) => console.error('ocr', e)
    });
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    worker = w;
    return w;
  })().finally(() => { starting = null; });
  return starting;
}

async function release() {
  clearTimeout(idle);
  const w = worker;
  worker = null;
  if (w) await w.terminate();
}

/** Apaga manchas claras grandes demais para serem letras (nuvens, neve, janelas). */
function clean(lum, w, h, bright, screenH) {
  const max = Math.max(24, screenH * 0.045), seen = new Uint8Array(w * h), stack = [];
  for (let s = 0; s < lum.length; s++) {
    if (seen[s] || lum[s] < bright) continue;
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    const blob = [s];
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < lum.length && !seen[j] && lum[j] >= bright) { seen[j] = 1; stack.push(j); blob.push(j); }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const solid = blob.length > 90 && blob.length / (bw * bh) > 0.85 && bw > 8 && bh > 8;
    if (bw > max * 1.6 || bh > max || solid) for (const i of blob) lum[i] = 0;
  }
}

// Desenho dos dígitos na fonte "uniform" do Minecraft, usada nos nomes da batalha.
// O zero cortado engana o Tesseract; comparar com o desenho resolve.
const DIGITS = [
  '..##../.#..#./#....#/#...##/#..#.#/#.#..#/##...#/#....#/.#..#./..##..', '..#../.##../#.#../..#../..#../..#../..#../..#../..#../#####',
  '.####./#....#/#....#/.....#/...##./..#.../.#..../#...../#...../######', '.####./#....#/#....#/.....#/..###./.....#/.....#/#....#/#....#/.####.',
  '....#./...##./..#.#./.#..#./#...#./#...#./######/....#./....#./....#.', '######/#...../#...../#...../#####./.....#/.....#/.....#/#....#/.####.',
  '..###./.#..../#...../#...../#####./#....#/#....#/#....#/#....#/.####.', '######/.....#/.....#/....#./....#./....#./...#../...#../...#../...#..',
  '.####./#....#/#....#/#....#/.####./#....#/#....#/#....#/#....#/.####.', '.####./#....#/#....#/#....#/.#####/.....#/.....#/.....#/....#./.###..'
].flatMap((t, n) => [0, 1].map((bold) => {
  const rows = t.split('/').map((r) => (bold ? [...`${r}.`].map((c, i, a) => (c === '#' || a[i - 1] === '#' ? 1 : 0)) : [...r].map((c) => (c === '#' ? 1 : 0))));
  return { n, bold, w: rows[0].length, rows };
}));

/** Lê os dígitos logo depois de "Nv." a partir da posição da palavra. null quando não tem certeza. */
function levelAt(lum, w, h, bx0, by0, by1, bright) {
  const pad = Math.round((by1 - by0) * 0.15);
  const top = Math.max(0, by0 - pad), bot = Math.min(h - 1, by1 + pad), tall = by1 - by0;
  const segs = [];
  let cur = null;
  const end = Math.min(w, bx0 + Math.round(tall * 7));
  for (let x = Math.max(0, bx0 - 2); x < end; x++) {
    let a = h, b = -1;
    for (let y = top; y <= bot; y++) if (lum[y * w + x] >= bright) { if (y < a) a = y; b = y; }
    if (b >= 0) { if (cur) { cur.x1 = x; cur.y0 = Math.min(cur.y0, a); cur.y1 = Math.max(cur.y1, b); } else cur = { x0: x, x1: x, y0: a, y1: b }; } else if (cur) { segs.push(cur); cur = null; }
  }
  if (cur) segs.push(cur);
  const cap = segs[0] ? segs[0].y1 - segs[0].y0 + 1 : 0;
  const dot = segs.findIndex((s, i) => i > 0 && i < 4 && s.y1 - s.y0 + 1 < cap * 0.45);
  if (dot < 0) return null;
  let text = '', last = segs[dot].x1;
  for (const s of segs.slice(dot + 1, dot + 4)) {
    const sh = s.y1 - s.y0 + 1, sw = s.x1 - s.x0 + 1;
    if (sh < cap * 0.8 || s.x0 - last > cap * 1.3) break;
    let best = -1, bs = 0;
    for (const t of DIGITS) {
      if (Math.abs(sw / sh - t.w / 10) > 0.2) continue;
      let hit = 0;
      // amostra 3×3 pontos em cada pixel da fonte
      for (let r = 0; r < 10; r++) for (let c = 0; c < t.w; c++) {
        let on = 0;
        for (const dy of [0.25, 0.5, 0.75]) for (const dx of [0.25, 0.5, 0.75]) on += lum[(s.y0 + Math.floor(((r + dy) / 10) * sh)) * w + s.x0 + Math.floor(((c + dx) / t.w) * sw)] >= bright ? 1 : 0;
        hit += t.rows[r][c] ? on / 9 : 1 - on / 9;
      }
      const score = hit / (10 * t.w);
      if (score > bs) { bs = score; best = t.n; }
    }
    if (bs < 0.8) return null;
    text += best;
    last = s.x1;
  }
  const n = Number(text);
  return n >= 1 && n <= 100 ? n : null;
}

/**
 * Recorta uma região (0–1) de um bitmap BGRA e devolve um PGM de 8 bits:
 * texto claro (ou escuro, com `dark`: caixas claras de GBA e DS) vira preto sobre branco, na altura em que o Tesseract acerta mais.
 */
function prepare(bgra, width, height, region, scale, bright = 185, dark = false) {
  const x0 = Math.floor(region.x * width), y0 = Math.floor(region.y * height);
  const w = Math.floor(region.w * width), h = Math.floor(region.h * height);
  const W = Math.round(w * scale), H = Math.round(h * scale);
  const head = Buffer.from(`P5\n${W} ${H}\n255\n`);
  const out = Buffer.allocUnsafe(head.length + W * H);
  head.copy(out);
  // claridade = canal mais escuro: branco passa, grama e céu coloridos não
  const lum = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let p = ((y + y0) * width + x0) * 4;
    for (let x = 0; x < w; x++, p += 4) lum[y * w + x] = dark ? 255 - Math.max(bgra[p], bgra[p + 1], bgra[p + 2]) : Math.min(bgra[p], bgra[p + 1], bgra[p + 2]);
  }
  clean(lum, w, h, bright, height);
  const lo = bright - 20, span = 60;
  for (let Y = 0; Y < H; Y++) {
    const sy = Math.min(h - 1, Math.max(0, (Y + 0.5) / scale - 0.5)), y1 = Math.floor(sy), fy = sy - y1, y2 = Math.min(h - 1, y1 + 1);
    const row = head.length + Y * W;
    for (let X = 0; X < W; X++) {
      const sx = Math.min(w - 1, Math.max(0, (X + 0.5) / scale - 0.5)), x1 = Math.floor(sx), fx = sx - x1, x2 = Math.min(w - 1, x1 + 1);
      const v = (lum[y1 * w + x1] * (1 - fx) + lum[y1 * w + x2] * fx) * (1 - fy) + (lum[y2 * w + x1] * (1 - fx) + lum[y2 * w + x2] * fx) * fy;
      out[row + X] = Math.max(0, Math.min(255, 255 - ((v - lo) * 255) / span));
    }
  }
  return { pgm: out, W, H, lum, w, h };
}

const FOE = { x: 0.64, y: 0, w: 0.36, h: 0.4 };
const ALLY = { x: 0, y: 0, w: 0.36, h: 0.4 };
const FULL = { x: 0, y: 0, w: 1, h: 1 };

/** Tela inteira em tons de cinza: outros jogos usam fontes, cores e posições variadas. */
function prepareGray(bgra, width, height, scale) {
  const W = Math.round(width * scale), H = Math.round(height * scale);
  const head = Buffer.from(`P5\n${W} ${H}\n255\n`);
  const out = Buffer.allocUnsafe(head.length + W * H);
  head.copy(out);
  const at = (x, y) => { const p = (y * width + x) * 4; return bgra[p] * 0.114 + bgra[p + 1] * 0.587 + bgra[p + 2] * 0.299; };
  for (let Y = 0; Y < H; Y++) {
    const sy = Math.min(height - 1, Math.max(0, (Y + 0.5) / scale - 0.5)), y1 = Math.floor(sy), fy = sy - y1, y2 = Math.min(height - 1, y1 + 1);
    for (let X = 0; X < W; X++) {
      const sx = Math.min(width - 1, Math.max(0, (X + 0.5) / scale - 0.5)), x1 = Math.floor(sx), fx = sx - x1, x2 = Math.min(width - 1, x1 + 1);
      const v = (at(x1, y1) * (1 - fx) + at(x2, y1) * fx) * (1 - fy) + (at(x1, y2) * (1 - fx) + at(x2, y2) * fx) * fy;
      out[head.length + Y * W + X] = v;
    }
  }
  return { pgm: out, W, H };
}

async function readRegion(img, region, scale, lineBase, gray = false, dark = false) {
  const { pgm, W, H, lum, w: rw, h: rh } = gray && !dark ? prepareGray(img.data, img.width, img.height, scale) : prepare(img.data, img.width, img.height, region, scale, dark ? 155 : 185, dark);
  const w = await getWorker();
  await w.setParameters({ tessedit_pageseg_mode: gray ? '11' : '6' });
  const { data } = await w.recognize(pgm, {}, { text: false, blocks: true });
  const words = [];
  let line = lineBase;
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
    line++;
    for (const t of l.words) {
      const { x0, y0, x1, y1 } = t.bbox;
      const lv = !gray && /^[nl][vyu]/i.test(t.text) ? levelAt(lum, rw, rh, Math.round(x0 / scale), Math.round(y0 / scale), Math.round(y1 / scale), 185) : null;
      words.push({
        text: lv ? `Nv.${lv}` : t.text, conf: Math.round(t.confidence), line,
        // posições relativas à tela; largura e altura usam a mesma unidade (largura da tela)
        x: region.x + (x0 / W) * region.w, y: region.y + (y0 / H) * region.h,
        w: ((x1 - x0) / W) * region.w, h: ((y1 - y0) / W) * region.w
      });
    }
  }
  return words;
}

const hasBattle = (words) => words.some((w) => /^[nl][vyu]/i.test(w.text));

/**
 * img: { data: BGRA, width, height }.
 * Lê primeiro os cantos da batalha; só varre a tela inteira se não achar nada e for pedido manual.
 */
function read(img, { auto = false, generic = false } = {}) {
  const job = queue.then(async () => {
    clearTimeout(idle);
    const scale = Math.max(1, Math.min(3, 2160 / img.height));
    let late;
    const limit = new Promise((_, no) => { late = setTimeout(() => no(new Error('ocr demorou demais')), 25_000); });
    const work = async () => {
      if (generic) {
        const k = Math.max(1, Math.min(2, 1440 / img.height));
        const w = await readRegion(img, FULL, k, 0, true);
        return hasBattle(w) ? w : w.concat(await readRegion(img, FULL, k, 5000, true, true));
      }
      let words = await readRegion(img, FOE, scale, 0);
      // fundo muito poluído: tenta só a faixa onde fica a primeira placa
      if (!hasBattle(words)) words = await readRegion(img, { ...FOE, h: 0.14 }, scale, 500);
      if (auto && !hasBattle(words)) return [];
      words = words.concat(await readRegion(img, ALLY, scale, 1000));
      if (!auto && !hasBattle(words)) words = await readRegion(img, FULL, Math.min(scale, 2), 2000);
      return words;
    };
    try {
      return await Promise.race([work(), limit]);
    } catch (e) {
      void release().catch(() => {}); // recomeça do zero na próxima
      throw e;
    } finally {
      clearTimeout(late);
      idle = setTimeout(() => void release(), IDLE_MS);
      idle.unref?.();
    }
  });
  queue = job.catch(() => {});
  return job;
}

module.exports = { read, prepare, release, hasBattle };
