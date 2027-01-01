// Gera desktop/screens.json: pontos de cor das telas do Cobblemon, para achar a moldura na captura
// sem ler texto. Uso: node scripts/build-screens.mjs <pasta com as texturas da GUI do mod>
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = process.argv[2];
const px = async (f) => { const { data, info } = await sharp(path.join(dir, `${f}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height, at: (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)] }; };
const inside = (x, y, rs) => rs.some(([a, b, w, h]) => x >= a && y >= b && x < a + w && y < b + h);
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Metade dos pontos em bordas (dizem onde a moldura está), metade em áreas lisas (dizem qual é). */
async function frame(file, skip, count = 140) {
  const t = await px(file), edge = [], flat = [];
  for (let y = 2; y < t.h - 2; y++) for (let x = 2; x < t.w - 2; x++) {
    const c = t.at(x, y);
    if (c[3] !== 255 || inside(x, y, skip)) continue;
    const near = [[2, 0], [0, 2], [-2, 0], [0, -2]].map(([a, b]) => t.at(x + a, y + b));
    const d = Math.max(...near.map((n) => (n[3] === 255 ? Math.max(...[0, 1, 2].map((i) => Math.abs(n[i] - c[i]))) : 0)));
    (d > 40 ? edge : d < 8 ? flat : []).push([x, y, c[0], c[1], c[2]]);
  }
  const pick = (a, n) => Array.from({ length: Math.min(n, a.length) }, () => a[Math.floor(rnd() * a.length)]);
  const e = pick(edge, count / 2), f = pick(flat, count / 2);
  return { w: t.w, h: t.h, pts: e.flatMap((x, i) => (f[i] ? [x, f[i]] : [x])) };
}

const types = async (file) => {
  const t = await px(file), d = t.h, out = [];
  for (let n = 0; n < 18; n++) {
    const sig = [];
    for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 9; gx++) {
      // média do bloco: não depende de onde cada pixel cai em telas de outro tamanho
      const k = d / 9, sum = [0, 0, 0];
      let solid = true;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const c = t.at(n * d + gx * k + i, gy * k + j); if (c[3] < 200) solid = false; for (const q of [0, 1, 2]) sum[q] += c[q] / (k * k); }
      sig.push(solid ? sum.map(Math.round) : 0);
    }
    out.push(sig);
  }
  return out;
};

/** Fundo do retrato, para separar o Pokémon do que está atrás dele. */
const back = async (file, n) => { const t = await px(file), o = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) o.push(t.at(Math.floor(((x + 0.5) / n) * t.w), Math.floor(((y + 0.5) / n) * t.h)).slice(0, 3)); return o; };

const out = {
  under: await back('battle_battle_info_underlay', 14), backPc: await back('pc_portrait_background', 22), backSummary: await back('summary_portrait_background', 22),
  // áreas desenhadas por cima da moldura ficam de fora: texto, retrato, caixas e botões
  pc: await frame('pc_pc_base', [[0, 0, 82, 128], [9, 128, 63, 69], [0, 150, 12, 30], [85, 10, 264, 172], [85, 180, 175, 25], [315, 180, 34, 25]]),
  summary: await frame('summary_summary_base', [[4, 1, 70, 24], [6, 32, 66, 66], [0, 100, 77, 50], [77, 0, 134, 161], [214, 20, 117, 141]]),
  ...Object.fromEntries(await Promise.all([['slot', 'party_slot', 0], ['slotOn', 'party_slot_active', 6], ['slotKo', 'party_slot_fainted', 0], ['slotKoOn', 'party_slot_fainted_active', 6]].map(async ([k, f, dx]) =>
    [k, { ...(await frame(`party_${f}`, [[0, 9, 14 + dx, 21], [20 + dx, 1, 30, 29], [0, 24, 62, 6], [6 + dx, 2, 14, 10]], 48)), dx }]))),
  types: await types('types'), typesSmall: await types('types_small')
};
fs.writeFileSync('desktop/screens.json', JSON.stringify(out));
for (const k of ['pc', 'summary', 'slot', 'slotOn', 'slotKo', 'slotKoOn']) console.log(k, out[k].w, out[k].h, out[k].pts.length);
console.log(fs.statSync('desktop/screens.json').size, 'bytes');
