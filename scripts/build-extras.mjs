// Gera public/data/sets-db.json (sets competitivos) e public/data/items-db.json (drops)
// e troca para inglês os nomes de itens/golpes nas condições de evolução dos chunks.
// Uso: node scripts/build-extras.mjs <pasta random-battles do pacote npm pokemon-showdown (MIT)> <pasta com pt_br.json/en_us.json do Cobblemon>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { MEGA_STONES } = require('@smogon/calc/dist/data/items');
const [RB, LANG] = process.argv.slice(2);
const DATA = path.resolve(import.meta.dirname, '../public/data');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const id = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

const chunks = Array.from({ length: 9 }, (_, i) => read(`${DATA}/chunks/gen-${i + 1}.json`));
const species = chunks.flatMap((c) => Object.values(c));

/* ---------- sets ---------- */
const src = (f) => read(path.join(RB, f));
const g9 = src('gen9/sets.json'), g8 = src('gen8/sets.json'), g7 = src('gen7/sets.json'), champ = src('champions/sets.json');
const factory = {};
for (const [file, tiers] of [['gen9', ['Uber', 'OU', 'UU', 'RU', 'NU', 'PU']]]) {
  const d = src(`${file}/factory-sets.json`);
  for (const t of tiers) for (const [k, v] of Object.entries(d[t] || {})) (factory[k] ??= []).push(...v.sets);
}
const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const sets = {};
for (const p of species) {
  for (const f of [{ key: p.slug }, ...p.forms.map((f) => ({ key: f.showdownSlug }))]) {
    const k = id(f.key);
    const out = [];
    for (const s of (factory[k] || []).slice(0, 4)) {
      out.push({
        m: s.moves.map((x) => arr(x).map(id)), a: arr(s.ability).map(id), i: arr(s.item), n: arr(s.nature)[0],
        e: ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((x) => s.evs?.[x] || 0), t: arr(s.teraType)
      });
    }
    const rb = g9[k]?.sets || champ[k]?.sets || g8[k]?.sets || g7[k]?.sets || [];
    for (const s of rb) out.push({ r: s.role, p: s.movepool.map(id), a: (s.abilities || []).map(id), t: s.teraTypes || [] });
    if (out.length) sets[k] = out;
  }
}
const stones = {};
for (const [stone, m] of Object.entries(MEGA_STONES)) for (const mega of Object.values(m)) stones[id(mega)] = stone;
const { FormatsData } = require(path.resolve(RB, '../formats-data.js'));
const tiers = {};
for (const p of species) {
  for (const key of [p.slug, ...p.forms.map((f) => f.showdownSlug)]) {
    const f = FormatsData[id(key)];
    const t = (f?.tier && f.tier !== 'Illegal' ? f.tier : f?.natDexTier || '').replace(/[()]/g, '');
    // "RU" do National Dex é o nível padrão de quem ninguém classificou: melhor não ter nível nenhum
    if (t && t !== 'Illegal' && !(t === 'RU' && f.tier !== 'RU')) tiers[id(key)] = t;
  }
}
fs.writeFileSync(`${DATA}/sets-db.json`, JSON.stringify({ sets, stones, tiers }));

/* ---------- drops ---------- */
const items = {};
for (const p of species) {
  for (const d of p.drops) {
    const it = (items[d.itemId || id(d.item)] ??= { en: d.item, pt: d.ptName || '', mod: d.mod, from: [] });
    it.from.push([p.id, d.qty, d.chance]);
  }
}
for (const it of Object.values(items)) it.from.sort((a, b) => parseFloat(b[2]) - parseFloat(a[2]));
fs.writeFileSync(`${DATA}/items-db.json`, JSON.stringify(Object.values(items).sort((a, b) => a.en.localeCompare(b.en))));

/* ---------- condições de evolução ---------- */
if (LANG) {
  const pt = read(path.join(LANG, 'pt_br.json')), en = read(path.join(LANG, 'en_us.json'));
  const dict = new Map();
  for (const [k, v] of Object.entries(pt)) {
    if (/^(item|block)\.cobblemon\.[a-z0-9_]+$/.test(k) || /^cobblemon\.move\.[a-z0-9]+$/.test(k)) if (en[k] && !dict.has(v)) dict.set(v, en[k]);
  }
  const tr = (s) => dict.get(s) || s;
  const fix = (c) => c.split(' + ').map((part) => part
    .replace(/^(Usar|Segurando|Conhecer) (.+?)( \d+×)?$/, (_, v, n, x) => `${v} ${tr(n)}${x || ''}`)
    .replace(/Bioma: Evolution\/Regional\/\w+ (\w+?)biome/i, (_, r) => `Região de ${r}`)
    .replace(/Fase da Lua: FULL.MOON/i, 'Lua cheia')
    .replace(/Held Item=Cobblemon:Kings Rock/i, "segurando King's Rock")
    .replace('Cordão de Ligação', 'Linking Cord').replace('Cabo de Ligação', 'Linking Cord')).join(' + ');
  const walk = (ns) => ns.forEach((n) => { if (n.condition) n.condition = fix(n.condition); walk(n.children); });
  species.forEach((p) => walk(p.evolutions));
  chunks.forEach((c, i) => fs.writeFileSync(`${DATA}/chunks/gen-${i + 1}.json`, JSON.stringify(c)));
  const left = new Set();
  const scan = (ns) => ns.forEach((n) => { if (/Usar|Segurando|Conhecer/.test(n.condition || '')) left.add(n.condition); scan(n.children); });
  species.forEach((p) => scan(p.evolutions));
  console.log([...left].join(' | '));
}
console.log(Object.keys(sets).length, 'sets', Object.keys(stones).length, 'stones', Object.keys(items).length, 'drops');
