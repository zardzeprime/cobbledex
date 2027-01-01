// Descobre qual tela do Cobblemon está aberta comparando a moldura com as texturas do mod.
// São algumas centenas de pixels: custa poucos milissegundos e não precisa ler texto.
const S = require('./screens.json');

const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];

const at = (img, x, y) => (Math.floor(y) * img.width + Math.floor(x)) * 4;
function close(img, x, y, r, g, b, tol = 26) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return false;
  const p = at(img, x, y), d = img.data;
  return Math.abs(d[p + 2] - r) <= tol && Math.abs(d[p + 1] - g) <= tol && Math.abs(d[p] - b) <= tol;
}
/** Fração dos pontos que batem com a moldura em (ox, oy). Desiste cedo quando não parece. */
function score(img, f, ox, oy, g) {
  let hit = 0;
  for (let i = 0; i < f.pts.length; i++) {
    const [x, y, r, gr, b] = f.pts[i];
    if (close(img, ox + (x + 0.5) * g, oy + (y + 0.5) * g, r, gr, b)) hit++;
    if (i === 15 && hit < 9) return 0;
  }
  return hit / f.pts.length;
}

/** Tamanhos de interface possíveis. A captura pode ter sido reduzida, por isso `shrink`. */
function scales({ width, height, shrink = 1 }) {
  const out = [];
  for (let n = 1; n <= 10; n++) if (320 * n * shrink <= width + 2 && 240 * n * shrink <= height + 90 * shrink) out.push(n * shrink);
  return out.reverse();
}

/** Janela comum tem barra de título e a barra de tarefas: o meio do jogo não é o meio da tela. */
function centered(img, f, g) {
  const cx = Math.floor((img.width / g - f.w) / 2) * g, cy = ((img.height / g - f.h) / 2) * g;
  const reach = Math.max(48, img.height * 0.05), side = Math.max(4, g * 2);
  let best = null;
  for (let dy = 0; dy <= reach; dy++) for (const sy of dy ? [1, -1] : [1]) {
    for (let dx = -side; dx <= side; dx++) {
      const x = cx + dx, y = Math.round(cy) + dy * sy, s = score(img, f, x, y, g);
      if (s > 0.72 && (!best || s > best.s)) best = { s, x, y, g };
    }
    if (best && best.s > 0.97) return best;
  }
  return best;
}

/** Os 6 do time, na lateral esquerda enquanto se anda pelo mundo. */
function party(img, g) {
  const guiH = img.height / g, y0 = (Math.floor(guiH / 2) - 100) * g, reach = Math.max(48, img.height * 0.05);
  const kinds = [S.slot, S.slotOn, S.slotKo, S.slotKoOn];
  let best = null;
  for (let dy = 0; dy <= reach; dy++) for (const sy of dy ? [1, -1] : [1]) {
    const y = Math.round(y0) + dy * sy, slots = [];
    let sum = 0;
    for (let i = 0; i < 6; i++) {
      let top = 0, k = null;
      for (const f of kinds) { const s = score(img, f, 0, y + i * 34 * g, g); if (s > top) { top = s; k = f; } }
      if (top > 0.78) { slots.push({ i, dx: k.dx }); sum += top; }
    }
    if (slots.length && (!best || sum > best.sum)) best = { sum, x: 0, y, g, slots };
  }
  return best && (best.slots.length > 1 || best.sum > 0.9) ? best : null;
}

function findScene(img) {
  for (const g of scales(img)) for (const kind of ['pc', 'summary']) {
    const hit = centered(img, S[kind], g);
    if (hit) return { kind, ...hit };
  }
  return null;
}
function findParty(img) {
  let best = null;
  for (const g of scales(img)) { const p = party(img, g); if (p && (!best || p.sum > best.sum)) best = p; }
  return best && { kind: 'party', ...best };
}

/** Qual ícone de tipo está desenhado com o canto em (x, y), do tamanho dado. */
function typeAt(img, x, y, size, small) {
  let best = null;
  for (const [n, sig] of (small ? S.typesSmall : S.types).entries()) {
    let d = 0, k = 0;
    for (let i = 0; i < 81; i++) {
      if (!sig[i]) continue;
      const c = [0, 0, 0];
      for (const a of [0.17, 0.5, 0.83]) for (const b of [0.17, 0.5, 0.83]) {
        const px = x + (((i % 9) + a) / 9) * size, py = y + ((Math.floor(i / 9) + b) / 9) * size;
        if (px < 0 || py < 0 || px >= img.width || py >= img.height) return null;
        const p = at(img, px, py);
        for (const q of [0, 1, 2]) c[q] += img.data[p + 2 - q] / 9;
      }
      for (const q of [0, 1, 2]) d += Math.abs(c[q] - sig[i][q]);
      k += 3;
    }
    if (!best || d / k < best.d) best = { d: d / k, n };
  }
  return best && best.d < 34 ? TYPES[best.n] : null;
}
function typesOf(img, { kind, x, y, g }) {
  const pc = kind === 'pc';
  const get = (gx) => typeAt(img, x + gx * g, y + (pc ? 117 : 123) * g, (pc ? 9 : 18) * g, pc);
  const two = pc ? [get(31), get(41)] : [get(22.5), get(37.5)];
  if (two[0] && two[1]) return two;
  const one = get(pc ? 36 : 30);
  return one ? [one] : [];
}

/** Faixa de cor: 12 matizes × 2 saturações + 4 cinzas. Igual à usada em public/data/form-colors.json. */
function bin(r, g, b) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, d = max - min, s = max ? d / max : 0;
  if (max < 0.12) return 24;
  if (s < 0.16) return 25 + Math.min(2, Math.floor(max * 3));
  const R = r / 255, G = g / 255;
  const h = (max === R ? ((G - b / 255) / d + 6) % 6 : max === G ? (b / 255 - R) / d + 2 : (R - G) / d + 4) / 6;
  return (Math.floor(h * 12) % 12) + (s > 0.5 ? 12 : 0);
}
/** Cores do retrato, sem o fundo que fica atrás do modelo. */
function colors(img, x, y, size, back) {
  const out = new Array(28).fill(0), bg = S[back], n = Math.sqrt(bg.length);
  let total = 0;
  const step = Math.max(1, Math.floor(size / 48));
  for (let j = 0; j < size; j += step) for (let i = 0; i < size; i += step) {
    const px = x + i, py = y + j;
    if (px < 0 || py < 0 || px >= img.width || py >= img.height) continue;
    const [r, g, b] = bg[Math.min(n - 1, Math.floor((j / size) * n)) * n + Math.min(n - 1, Math.floor((i / size) * n))];
    if (close(img, px, py, r, g, b, 14)) continue;
    const p = at(img, px, py);
    out[bin(img.data[p + 2], img.data[p + 1], img.data[p])]++;
    total++;
  }
  return total > 60 ? out.map((v) => Math.round((v / total) * 255)) : null;
}

/** Retrato da placa de batalha, medido a partir de onde está o "Nv." */
function portraitAt(img, lv, foe) {
  const px = lv.x * img.width, py = (lv.y + 0) * img.height;
  const edge = foe ? img.width - px : px;
  let best = null;
  for (const g of scales(img)) for (const c of [
    { off: foe ? 76 : 121, size: 28, dx: foe ? 31 : -104, dy: 1 },
    { off: foe ? 65 : 110, size: 19, dx: foe ? 30 : -94, dy: 2 }
  ]) {
    const miss = Math.abs(edge / g - c.off);
    if (miss < 2.2 && (!best || miss < best.miss)) best = { miss, g, ...c };
  }
  return best && { x: px + best.dx * best.g, y: py + best.dy * best.g, size: best.size * best.g };
}
function battleColors(img, lv, foe) {
  const q = portraitAt(img, lv, foe);
  return q && colors(img, q.x, q.y, q.size, 'under');
}

const FACE = 12;
/** Miniatura do retrato, para reconhecer o mesmo Pokémon depois sem depender do nome. */
function face(img, { x, y, size }) {
  const out = Buffer.alloc(FACE * FACE * 3), k = size / FACE;
  if (x < 0 || y < 0 || x + size > img.width || y + size > img.height) return null;
  for (let j = 0; j < FACE; j++) for (let i = 0; i < FACE; i++) {
    const c = [0, 0, 0];
    let n = 0;
    for (let v = Math.floor(y + j * k); v < y + (j + 1) * k && v < img.height; v++) for (let u = Math.floor(x + i * k); u < x + (i + 1) * k && u < img.width; u++) { const p = (v * img.width + u) * 4; for (const q of [0, 1, 2]) c[q] += img.data[p + 2 - q]; n++; }
    for (const q of [0, 1, 2]) out[(j * FACE + i) * 3 + q] = c[q] / (n || 1);
  }
  return out.toString('base64');
}

module.exports = { findScene, findParty, typesOf, colors, battleColors, portraitAt, face, scales };
