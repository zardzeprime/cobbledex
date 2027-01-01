import type { DexIndexItem } from '../types/pokemon';

/** Palavra lida pelo OCR, com posição relativa (0–1) na imagem inteira. */
export interface OcrWord { text: string; conf: number; x: number; y: number; w: number; h: number; line: number }
export interface Spotted { id: number; name: string; level: number | null; side: 'foe' | 'ally' | 'other'; conf: number; x: number; y: number }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Trocas típicas do OCR em fonte pixelada
const canon = (s: string) => norm(s).replace(/0/g, 'o').replace(/[1|!]/g, 'l').replace(/i/g, 'l').replace(/5/g, 's').replace(/8/g, 'b').replace(/vv/g, 'w').replace(/rn/g, 'm').replace(/r/g, 'n').replace(/m/g, 'h');

function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      low = Math.min(low, cur[j]);
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

export interface NameIndex { exact: Map<string, DexIndexItem>; byLen: Map<number, [string, DexIndexItem][]> }
export function buildNameIndex(dex: DexIndexItem[]): NameIndex {
  const exact = new Map<string, DexIndexItem>();
  const byLen = new Map<number, [string, DexIndexItem][]>();
  for (const p of dex) {
    const c = canon(p.name);
    exact.set(c, p);
    byLen.set(c.length, [...(byLen.get(c.length) || []), [c, p]]);
  }
  return { exact, byLen };
}

/** Nome mais próximo de um texto lido; null quando não dá para ter certeza. */
export function matchName(text: string, idx: NameIndex): { p: DexIndexItem; conf: number } | null {
  const c = canon(text);
  if (c.length < 3) return null;
  const hit = idx.exact.get(c);
  if (hit) return { p: hit, conf: 1 };
  const max = c.length >= 9 ? 2 : c.length >= 6 ? 1 : 0;
  if (!max) return null;
  let best: DexIndexItem | null = null, bd = max + 1, tie = false;
  for (let l = c.length - max; l <= c.length + max; l++) {
    for (const [n, p] of idx.byLen.get(l) || []) {
      const d = distance(c, n, max);
      if (d < bd) { bd = d; best = p; tie = false; } else if (d === bd && d <= max) tie = true;
    }
  }
  return best && bd <= max && !tie ? { p: best, conf: 1 - bd * 0.2 } : null;
}

const LEVEL = /^(?:n[vyu]|l[vyu]|niv|nivel|level|lvl)\.?:?(\d{1,3})?$/i;
// O OCR confunde dígitos da fonte do Minecraft com letras parecidas.
const digits = (s: string) => {
  const d = s.replace(/[oOQD]/g, '0').replace(/[lI|i]/g, '1').replace(/[sS]/g, '5').replace(/G/g, '6').replace(/B/g, '8').replace(/[zZ]/g, '2').replace(/[^0-9]/g, '');
  const n = Number(d);
  return d && n >= 1 && n <= 100 ? n : null;
};

/** Nível na mesma altura do nome, logo à direita. O OCR às vezes põe os dois em linhas diferentes. */
function levelNear(words: OcrWord[], name: OcrWord, endX: number): number | null {
  const near = words
    .filter((w) => w.x >= endX - name.h && w.x - endX < name.h * 16 && Math.abs(w.y + w.h / 2 - name.y - name.h / 2) < Math.max(name.h, w.h) * 0.9)
    .sort((a, b) => a.x - b.x);
  for (let i = 0; i < near.length; i++) {
    const t = near[i].text.replace(/[^\w.:|]/g, '');
    const m = t.match(LEVEL);
    if (m) return m[1] ? digits(m[1]) : near[i + 1] ? digits(near[i + 1].text) : null;
    const glued = t.match(/^(?:[nl][vyu])\.?(\S{1,3})$/i);
    if (glued) return digits(glued[1]);
  }
  return null;
}

/**
 * Acha Pokémon no texto da tela. Na batalha do Cobblemon o seu time fica no canto
 * superior esquerdo e o adversário no superior direito.
 */
export function spotPokemon(words: OcrWord[], idx: NameIndex, cobblemon = true): Spotted[] {
  const lines = new Map<number, OcrWord[]>();
  for (const w of words) if (w.text.trim()) lines.set(w.line, [...(lines.get(w.line) || []), w]);
  const out: Spotted[] = [];
  for (const line of lines.values()) {
    line.sort((a, b) => a.x - b.x);
    for (let i = 0; i < line.length; i++) {
      if (norm(line[i].text).length < 2) continue; // risco ou borda lida como letra
      let found: { p: DexIndexItem; conf: number } | null = null, used = 1;
      for (const n of [3, 2, 1]) {
        if (i + n > line.length) continue;
        const part = line.slice(i, i + n);
        // só junta palavras realmente coladas ("Mr. Mime", "Iron Valiant")
        if (part.some((w, k) => k > 0 && w.x - (part[k - 1].x + part[k - 1].w) > w.h * 1.6)) continue;
        const m = matchName(part.map((w) => w.text).join(''), idx);
        if (m && (!found || m.conf > found.conf)) { found = m; used = n; }
      }
      if (!found) continue;
      const w = line[i];
      const level = levelNear(words, w, line[i + used - 1].x + line[i + used - 1].w);
      const conf = found.conf * (0.55 + 0.45 * Math.min(1, w.conf / 80)) + (level ? 0.15 : 0);
      // nomes curtos (Mew, Abra, Onix) precisam de mais evidência
      if (canon(found.p.name).length <= 4 && !level && w.conf < 70) { i += used - 1; continue; }
      const cx = w.x + w.w / 2;
      const top = w.y < 0.36;
      out.push({ id: found.p.id, name: found.p.name, level, side: top && level && cx > 0.6 ? 'foe' : top && level && cx < 0.4 ? 'ally' : 'other', conf: Math.min(1, conf), x: cx, y: w.y });
      i += used - 1;
    }
  }
  const best = new Map<string, Spotted>();
  for (const s of out) {
    const k = `${s.id}:${s.side}`;
    const b = best.get(k);
    // o nome também aparece no texto da batalha; vale o que tem nível
    if (!b || Number(!!s.level) * 2 + s.conf > Number(!!b.level) * 2 + b.conf) best.set(k, s);
  }
  const res = [...best.values()].filter((s) => s.conf >= 0.5).sort((a, b) => b.conf - a.conf);
  if (!cobblemon) {
    // nos jogos oficiais o adversário fica sempre acima do seu Pokémon na tela
    const lv = res.filter((s) => s.level).sort((a, b) => a.y - b.y);
    for (const s of res) s.side = !s.level ? 'other' : s === lv[0] ? 'foe' : 'ally';
    if (lv[0]) { res.splice(res.indexOf(lv[0]), 1); res.unshift(lv[0]); }
  }
  return res;
}
