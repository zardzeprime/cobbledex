// Leitura de texto da tela. Sem dependência do Electron, para poder testar em Node puro.
const path = require('node:path');
const { findScene, findParty, typesOf, colors, battleColors } = require('./scene.cjs');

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

/** Onde fica cada texto nas telas do Cobblemon, em unidades da interface: [campo, x, y, largura, altura da linha]. */
const PC = [['name', 11, 10.5, 58, 11], ['nature', 9, 135.5, 63, 7], ['ability', 9, 152.5, 63, 7], ...[0, 1, 2, 3].map((i) => ['move', 9, 169 + 7 * i, 63, 7])];
const SUMMARY = [['name', 11, 13.5, 58, 11], ['species', 129, 30, 80, 12], ['nature', 129, 75, 80, 12], ['ability', 129, 90, 80, 12], ...[0, 1, 2, 3].map((i) => ['move', 118, 19 + 25 * i, 79, 11])];

/**
 * Empilha pedaços da tela numa página só, um por linha e com letras do mesmo tamanho: uma leitura
 * curta no lugar de várias. Devolve o texto de cada pedaço.
 */
async function readLines(img, scene, items) {
  const { g, x: ox, y: oy } = scene, parts = [], tall = 52;
  let W = 0;
  for (const [field, x, y, w, h, bright = 185] of items) {
    const r = { x: (ox + x * g) / img.width, y: (oy + y * g) / img.height, w: (w * g) / img.width, h: (h * g) / img.height };
    if (r.x < 0 || r.y < 0 || r.x + r.w > 1 || r.y + r.h > 1) continue;
    const p = prepare(img.data, img.width, img.height, r, tall / (h * g), bright);
    parts.push({ field, ...p });
    W = Math.max(W, p.W);
  }
  if (!parts.length) return [];
  W += 40;
  const gap = 14, H = parts.reduce((n, p) => n + p.H + gap, gap);
  const head = Buffer.from(`P5\n${W} ${H}\n255\n`), page = Buffer.alloc(head.length + W * H, 255);
  head.copy(page);
  let y = gap;
  for (const p of parts) {
    const from = p.pgm.length - p.W * p.H;
    for (let r = 0; r < p.H; r++) p.pgm.copy(page, head.length + (y + r) * W + 20, from + r * p.W, from + (r + 1) * p.W);
    p.top = y;
    y += p.H + gap;
  }
  const w = await getWorker();
  await w.setParameters({ tessedit_pageseg_mode: '6' });
  const { data } = await w.recognize(page, {}, { text: false, blocks: true });
  const out = parts.map((p) => ({ field: p.field, text: '', conf: 0 }));
  for (const b of data.blocks || []) for (const q of b.paragraphs) for (const l of q.lines) for (const t of l.words) {
    const mid = (t.bbox.y0 + t.bbox.y1) / 2, i = parts.findIndex((p) => mid >= p.top - gap / 2 && mid < p.top + p.H + gap / 2);
    if (i >= 0) { out[i].text += `${out[i].text ? ' ' : ''}${t.text}`; out[i].conf = Math.max(out[i].conf, Math.round(t.confidence)); }
  }
  return out;
}

/** PC ou resumo: um Pokémon só, com tudo que a tela mostra dele. */
async function readPanel(img, scene) {
  const pc = scene.kind === 'pc', { g, x, y } = scene;
  const fine = pc ? PC.filter((c) => c[4] === 7).map(([field, x0, y0, width]) => ({ field, ...smallText(img, scene, x0 + 1, y0 + 1.5, width - 2) })) : [];
  // letra sem desenho conhecido (acentos, outra fonte): o leitor comum também tenta, e vale o que ele achar
  const weak = (k) => fine[k].score > 0 && fine[k].score <= 0.65;
  const rest = pc ? PC.filter((c) => c[4] !== 7 || weak(PC.indexOf(c) - 1)) : SUMMARY;
  const read = await readLines(img, scene, rest), small = pc ? read.slice(1) : [];
  const lines = pc ? [read[0], ...fine.map((f, k) => (weak(k) && small[rest.indexOf(PC[k + 1]) - 1]?.text ? small[rest.indexOf(PC[k + 1]) - 1] : f))].filter(Boolean) : read;
  const text = (f) => lines.filter((l) => l.field === f && l.text).map((l) => l.text);
  const lvY = pc ? 1.5 : 4.5, r = { x: (x + 5 * g) / img.width, y: (y + (lvY + 0.5) * g) / img.height, w: (28 * g) / img.width, h: (8.5 * g) / img.height };
  const { lum, w, h } = prepare(img.data, img.width, img.height, r, 1);
  return {
    kind: scene.kind, name: text('name')[0] || '', species: text('species')[0] || '', level: levelAt(lum, w, h, 0, 0, h - 1, 185),
    nature: text('nature')[0] || '', ability: text('ability')[0] || '', moves: text('move'), types: typesOf(img, scene),
    colors: colors(img, x + 7 * g, y + (pc ? 28 : 33) * g, 64 * g, pc ? 'backPc' : 'backSummary')
  };
}

// Letras 5×7 da fonte comum do jogo, tiradas da fonte "typeface-minecraft" (Alex Gabites, licença MIT).
// Cada letra é uma lista de colunas; o bit 2 é o topo das maiúsculas e o bit 8 a linha de base.
const GLYPHS = Object.entries(require('./glyphs.json')).map(([ch, cols]) => ({ ch, cols }));
const ones = (n) => { let c = 0; for (; n; n &= n - 1) c++; return c; };

/**
 * Lê texto miúdo (meia escala) comparando com o desenho das letras. A interface diz onde está cada
 * pixel da fonte, então não há o que adivinhar. Devolve { text, score }.
 */
function smallText(img, { g, x: ox, y: oy }, x, top, width) {
  const n = Math.round(width * 2);
  let best = { text: '', score: 0 };
  // captura reduzida (4K) borra a letra: com o limiar mais baixo ela volta a fechar
  for (const bright of [190, 160, 135]) for (const px of [0, 0.25, 0.5, 0.75]) for (const py of [0, 0.5, -0.5, 1, -1]) {
    const cols = [];
    for (let c = 0; c < n; c++) {
      let m = 0;
      const sx = Math.floor(ox + (x + (c + px + 0.5) / 2) * g);
      for (let r = 1; r < 10; r++) {
        const sy = Math.floor(oy + (top + (r - 2 + py + 0.5) / 2) * g), p = (sy * img.width + sx) * 4;
        if (sx >= 0 && sy >= 0 && sx < img.width && sy < img.height && Math.min(img.data[p], img.data[p + 1], img.data[p + 2]) >= bright) m |= 1 << r;
      }
      cols.push(m);
    }
    let text = '', bad = 0, all = 0, gap = 9;
    for (let c = 0; c < n;) {
      if (!cols[c]) { c++; gap++; continue; }
      let e = c;
      while (e < n && cols[e]) e++;
      if (text && gap > 2) text += ' ';
      let hit = null;
      for (const q of GLYPHS) {
        if (q.cols.length !== e - c) continue;
        const d = q.cols.reduce((a, v, k) => a + ones(v ^ cols[c + k]), 0);
        if (!hit || d < hit.d) hit = { d, ch: q.ch };
      }
      const size = cols.slice(c, e).reduce((a, v) => a + ones(v), 0);
      all += size;
      bad += hit ? Math.min(size, hit.d) : size;
      if (hit && hit.d <= size * 0.4) text += hit.ch;
      c = e;
      gap = 0;
    }
    const score = all > 6 ? 1 - bad / all : 0;
    if (score > best.score + 0.01) best = { text, score };
  }
  return best;
}

/** Os 6 do time na lateral da tela. */
async function readParty(img, scene) {
  const names = scene.slots.map(({ i, dx }) => smallText(img, scene, dx + 2.25, 34 * i + 25, 40));
  // fonte trocada por pacote de recursos ou "forçar Unicode": cai no leitor comum
  const weak = scene.slots.filter((_, k) => names[k].score < 0.7);
  const lines = weak.length ? await readLines(img, scene, weak.map(({ i, dx }) => [`n${i}`, dx + 1.5, 34 * i + 24, 39, 6])) : [];
  const level = ({ i, dx }) => { const r = smallText(img, scene, dx + 1, 34 * i + 18, 11.5), v = Number(r.text.replace(/[oO]/g, '0').replace(/[lI]/g, '1')); return r.score > 0.8 && v >= 1 && v <= 100 ? v : null; };
  return { kind: 'party', party: scene.slots.map((s, k) => ({ name: lines.find((l) => l.field === `n${s.i}`)?.text || names[k].text, level: level(s) })) };
}

const hasBattle = (words) => words.some((w) => /^[nl][vyu]/i.test(w.text));

/**
 * img: { data: BGRA, width, height }.
 * Lê primeiro os cantos da batalha; só varre a tela inteira se não achar nada e for pedido manual.
 */
function read(img, opts) { return readAll(img, opts).then((r) => r.words); }
/** Como `read`, mas diz também em que tela o jogo está e o que há nela. */
function readAll(img, { auto = false, generic = false } = {}) {
  const job = queue.then(async () => {
    clearTimeout(idle);
    const scale = Math.max(1, Math.min(3, 2160 / img.height));
    let late;
    const limit = new Promise((_, no) => { late = setTimeout(() => no(new Error('ocr demorou demais')), 25_000); });
    const work = async () => {
      if (generic) {
        const k = Math.max(1, Math.min(2, 1440 / img.height));
        const w = await readRegion(img, FULL, k, 0, true);
        return { words: hasBattle(w) ? w : w.concat(await readRegion(img, FULL, k, 5000, true, true)), scene: null };
      }
      const panel = findScene(img);
      if (panel) return { words: [], scene: await readPanel(img, panel) };
      let words = await readRegion(img, FOE, scale, 0);
      // fundo muito poluído: tenta só a faixa onde fica a primeira placa
      if (!hasBattle(words)) words = await readRegion(img, { ...FOE, h: 0.14 }, scale, 500);
      if (auto && !hasBattle(words)) return { words: [], scene: null };
      words = words.concat(await readRegion(img, ALLY, scale, 1000));
      const lvs = words.filter((w) => /^[nl][vyu]/i.test(w.text));
      if (lvs.length) {
        const first = (foe) => lvs.filter((w) => (w.x > 0.5) === foe).sort((a, b) => a.y - b.y)[0];
        const [f, a] = [first(true), first(false)];
        return { words, scene: { kind: 'battle', foe: (f && battleColors(img, f, true)) || null, ally: (a && battleColors(img, a, false)) || null } };
      }
      // fora de batalha: o nome de um selvagem pode estar na tela, e o seu time fica na lateral
      words = await readRegion(img, FULL, Math.min(scale, 2), 2000);
      const side = findParty(img);
      return { words, scene: side ? await readParty(img, side) : null };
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

module.exports = { read, readAll, prepare, release, hasBattle };
