// Vigia a batalha do Cobblemon sem ler texto. A barra de vida tem lugar, tamanho e cor fixos no código do mod
// (BattleOverlay.kt), então em poucos milissegundos dá para saber se há batalha e quanta vida cada um tem.
// Para saber se alguém trocou, compara o desenho do nome com o último que foi lido.
const { scales } = require('./scene.cjs');
const LV = /^[nl][vyu]/i;

/* ---------- barra de vida, em unidades da interface ---------- */
const BAR = 97, HIGH = 4;
// lado: canto da placa (negativo conta da direita), começo do texto dentro dela, retrato
const SIDE = { foe: { tile: -152, info: 7, face: 107 }, ally: { tile: 12, info: 40, face: 5 } };

/** Cor que o jogo dá à barra com essa vida. */
const tint = (v) => [v > 0.2 ? Math.min(1, 2 - 2 * v) * 204 : 204, v > 0.5 ? 204 : v > 0.2 ? 408 * v : 0];
function isBar(img, x, y) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return false;
  const p = (Math.floor(y) * img.width + Math.floor(x)) * 4, d = img.data, top = Math.max(d[p + 1], d[p + 2]);
  return Math.abs(d[p] - 69) < 14 && top > 188 && top < 220;
}
/** Vida de um lado, com a placa começando na linha `y0`; null se não há barra ali. */
function bar(img, side, g, y0) {
  const foe = side === 'foe', s = SIDE[side], left = (foe ? img.width : 0) + (s.tile + s.info - 2) * g, top = y0 + 22 * g;
  const from = foe ? left + BAR * g - 1 : left, dir = foe ? -1 : 1;
  // espessura certa na ponta cheia: 4 unidades, com moldura acima e abaixo
  for (let k = 0.5; k < HIGH; k++) if (!isBar(img, from + dir * 0.25 * g, top + k * g)) return null;
  if (isBar(img, from, top - 0.6 * g) || isBar(img, from, top + (HIGH + 0.6) * g)) return null;
  // o número da vida fica por cima da barra: basta uma linha da coluna continuar colorida
  let end = 0;
  for (let i = 0; i < BAR * g; i++) {
    let on = false;
    for (let k = 0.25; k < HIGH && !on; k += 0.5) on = isBar(img, from + dir * i, top + k * g);
    if (on) end = i + 1; else if (i - end > 2 * g) break;
  }
  const hp = end / (BAR * g), p = (Math.floor(top + 0.5 * g) * img.width + Math.floor(from + dir * 0.25 * g)) * 4, [r, gr] = tint(hp);
  // cor e tamanho têm de contar a mesma história
  if (Math.abs(img.data[p + 2] - r) > 30 || Math.abs(img.data[p + 1] - gr) > 30) return null;
  return { hp: Math.round(hp * 100) / 100, x: (foe ? img.width : 0) + s.tile * g, y: y0, g, side };
}
let last = null;
/** As placas da batalha na tela: { foe, ally }, ou null quando não há nenhuma. */
function find(img) {
  const at = (g, y) => { const foe = bar(img, 'foe', g, y), ally = bar(img, 'ally', g, y); return foe || ally ? { foe, ally } : null; };
  // a janela não muda de lugar no meio da luta: tenta primeiro onde estava
  if (last && last.size === `${img.width}x${img.height}`) { const r = at(last.g, last.y); if (r) return r; }
  const reach = Math.max(48, img.height * 0.05);
  for (const g of scales(img)) for (let dy = 0; dy <= reach; dy++) {
    const y = Math.round(10 * g) + dy, r = at(g, y);
    if (r) { last = { size: `${img.width}x${img.height}`, g, y }; return r; }
  }
  return null;
}
/** Faixa da placa onde ficam nome e nível, em fração da tela. */
const nameRegion = (img, b) => ({ x: Math.max(0, (b.x + (SIDE[b.side].info - 3) * b.g) / img.width), y: Math.max(0, (b.y + 4 * b.g) / img.height), w: (101 * b.g) / img.width, h: (14 * b.g) / img.height });
const faceBox = (b) => ({ x: b.x + SIDE[b.side].face * b.g, y: b.y + 8 * b.g, size: 28 * b.g });

/* ---------- o nome mudou? ---------- */
/** Nome e nível de cada lado, em pixels, a partir das palavras lidas. */
function boxes(words, width, height) {
  const out = {};
  for (const side of ['foe', 'ally']) {
    const lv = words.filter((w) => LV.test(w.text) && (side === 'foe' ? w.x > 0.6 : w.x < 0.4)).sort((a, b) => a.y - b.y)[0];
    if (!lv) continue;
    // mesma altura, à esquerda do nível e sem as bordas lidas como letra
    const near = words.filter((w) => w !== lv && w.x < lv.x && lv.x - w.x < 0.16 && Math.abs(w.y - lv.y) < 0.02 && w.text.replace(/[^a-z]/gi, '').length > 1);
    if (!near.length) continue;
    const x0 = Math.min(...near.map((w) => w.x)) * width, x1 = (lv.x + lv.w) * width, y = lv.y * height, h = Math.max(6, lv.h * width);
    out[side] = { x: Math.round(x0), y: Math.round(y), w: Math.round(x1 - x0), h: Math.round(h) };
  }
  return out;
}
const barBox = (b) => ({ x: Math.round(b.x + SIDE[b.side].info * b.g), y: Math.round(b.y + 6 * b.g), w: Math.round(94 * b.g), h: Math.round(10 * b.g) });
/** Letras claras dentro da caixa. */
function ink(img, b) {
  const out = new Uint8Array(b.w * b.h), d = img.data;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const p = (Math.min(img.height - 1, b.y + y) * img.width + Math.max(0, Math.min(img.width - 1, b.x + x))) * 4;
    out[y * b.w + x] = Math.min(d[p], d[p + 1], d[p + 2]) > 185 ? 1 : 0;
  }
  return out;
}
function sameInk(a, b) {
  let both = 0, any = 0;
  for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; any += a[i] | b[i]; }
  return any > 12 && both / any > 0.7;
}

function createWatcher() {
  let size = '', now = {};
  return {
    /** Guarda o que acabou de ser lido. Diz se o adversário ficou guardado. */
    learn(img, words, bars = null) {
      size = `${img.width}x${img.height}`;
      now = {};
      const b = bars ? { ...(bars.foe && { foe: barBox(bars.foe) }), ...(bars.ally && { ally: barBox(bars.ally) }) } : boxes(words, img.width, img.height);
      for (const [side, x] of Object.entries(b)) now[side] = { b: x, ink: ink(img, x) };
      return !!now.foe;
    },
    /** Os mesmos nomes seguem na tela? */
    same(img, bars = null) {
      if (size !== `${img.width}x${img.height}` || !now.foe) return false;
      if (bars) return ['foe', 'ally'].every((s) => !bars[s] || (now[s] && sameInk(now[s].ink, ink(img, now[s].b))));
      return Object.values(now).every((s) => sameInk(s.ink, ink(img, s.b)));
    },
    forget() { now = {}; }
  };
}

module.exports = { createWatcher, boxes, find, nameRegion, faceBox, tint };
