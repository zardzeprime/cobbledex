// Gera public/data/formats-db.json: quem pode em cada tier, regras, uso real e sets de cada formato.
// Uso: node scripts/build-tiers.mjs <pasta com formats-data.ts (pokemon-showdown, MIT), pokedex.json, moves.json, items.js,
//      learnsets.json (play.pokemonshowdown.com/data) e sets-<formato>.json / stats-<formato>.json (data.pkmn.cc)>
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = process.argv[2], DATA = path.resolve(import.meta.dirname, '../public/data');
const read = (f) => JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8'));
const id = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const run = (f, name, fix = (x) => x) => { const box = { exports: {} }; vm.runInNewContext(fix(fs.readFileSync(path.join(SRC, f), 'utf8')), box); return box.exports[name]; };
const FD = run('formats-data.ts', 'FormatsData', (s) => s.replace(/^export const FormatsData[^=]*=/m, 'exports.FormatsData ='));
const items = run('items.js', 'BattleItems'), sdMoves = read('moves.json'), sdDex = read('pokedex.json'), LS = read('learnsets.json');
const species = Array.from({ length: 9 }, (_, i) => JSON.parse(fs.readFileSync(`${DATA}/chunks/gen-${i + 1}.json`, 'utf8'))).flatMap((c) => Object.values(c));
const setsDb = JSON.parse(fs.readFileSync(`${DATA}/sets-db.json`, 'utf8'));

/* ---------- tier de cada forma: a que não tem a sua herda da base, como no Showdown ---------- */
const tier = (slug, field) => {
  const k = id(slug), d = sdDex[k], own = FD[k];
  const f = own && (own.tier || own.natDexTier || own.isNonstandard) ? own : (d?.baseSpecies && FD[id(d.battleOnly && !Array.isArray(d.battleOnly) ? d.battleOnly : d.baseSpecies)]) || own;
  if (!f || /gmax$|totem$|bias$|starter$/.test(k)) return '';
  const t = field === 'nat' ? f.natDexTier || (f.tier === 'Illegal' ? '' : f.tier) : f.tier;
  return !t || /Illegal|CAP|Unreleased/.test(t) ? '' : t.replace(/[()]/g, '');
};
const gen9 = {}, nat = {}, slugs = new Set();
for (const p of species) for (const s of [p.slug, ...p.forms.map((f) => f.showdownSlug)]) {
  const k = id(s);
  slugs.add(k);
  const a = tier(s, 'gen9'), b = tier(s, 'nat');
  if (a) gen9[k] = a;
  if (b) nat[k] = b;
}

/* ---------- quem é cada um; forma só de aparência fica com a base ---------- */
const who = {}, need = {};
for (const p of species) {
  const sig = (x) => [x.types, x.stats, (x.abilities || []).map((a) => a.id)].map((a) => a?.join()).join('|');
  for (const f of [{ id: 'base', showdownSlug: p.slug }, ...p.forms]) {
    const k = id(f.showdownSlug), d = sdDex[k];
    if (!gen9[k] && !nat[k]) continue;
    const mega = /^(mega|primal)/.test(f.id);
    if (d?.battleOnly && !mega && !d.requiredItem && !d.requiredItems) continue;
    if (f.id !== 'base' && sig({ ...p, ...f }) === sig(p) && !d?.requiredItem) continue;
    who[k] ??= [p.id, f.id];
    const it = d?.requiredItems || (d?.requiredItem && [d.requiredItem]);
    if (it) need[k] = it.filter((x) => !/ium Z$/.test(x));
  }
}

/* ---------- golpes que a Gen 9 não deixa: fora do jogo, ou que aquela espécie não aprende lá ---------- */
const oldMoves = Object.entries(sdMoves).filter(([, m]) => m.isNonstandard && m.isNonstandard !== 'Custom').map(([k]) => k);
const old = new Set(oldMoves);
const learnsNow = (slug) => {
  const out = new Set();
  let k = id(slug);
  for (let n = 0; k && n < 6; n++) {
    const d = sdDex[k];
    for (const [m, how] of Object.entries(LS[k]?.learnset || {})) if (how.some((h) => h.startsWith('9'))) out.add(m);
    // formas que mudam em campo ou só de aparência aprendem o da base
    const up = d?.changesFrom || (!LS[k]?.learnset && d?.baseSpecies) || (d?.baseSpecies && /^(rotom|necrozma|calyrex|kyurem|zacian|zamazenta|giratina|dialga|palkia|ogerpon|terapagos|arceus|deoxys|shaymin|landorus|thundurus|tornadus|enamorus|hoopa)/.test(k) ? d.baseSpecies : '') || d?.prevo;
    k = up && id(up) !== k ? id(up) : '';
  }
  return out;
};
const cant = {};
for (const p of species) for (const v of [p, ...p.forms.map((f) => ({ ...f, slug: f.showdownSlug }))]) {
  const k = id(v.slug);
  if (!gen9[k]) continue;
  const now = learnsNow(v.slug);
  if (now.size < 4 && !['ditto', 'unown', 'cosmog', 'cosmoem'].includes(k)) { console.log('sem lista de golpes:', k, now.size); continue; }
  const src = v.moves || p.moves, all = [...new Set([...(src.levelUp || []).map((x) => x[1]), ...(src.tm || []), ...(src.evolution || []), ...(src.egg || []), ...(src.tutor || [])])];
  const no = all.filter((m) => !old.has(m) && sdMoves[m] && !now.has(m));
  if (no.length) cant[k] = no;
}
const oldItems = Object.entries(items).filter(([, i]) => i.isNonstandard && i.isNonstandard !== 'Custom').map(([k]) => k);

/* ---------- uso e sets ---------- */
const FORMATS = { ag: 'gen9anythinggoes', ubers: 'gen9ubers', ou: 'gen9ou', uu: 'gen9uu', ru: 'gen9ru', nu: 'gen9nu', pu: 'gen9pu', zu: 'gen9zu', lc: 'gen9lc', monotype: 'gen9monotype', ndubers: 'gen9nationaldexubers', ndou: 'gen9nationaldex', nduu: 'gen9nationaldexuu', ndru: 'gen9nationaldexru' };
const one = (x) => (Array.isArray(x) ? x : x === undefined ? [] : [x]);
const spread = (e) => ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((s) => e?.[s] || 0);
const top = {}, sets = {};
for (const [key, file] of Object.entries(FORMATS)) {
  const use = Object.entries(read(`stats-${file}.json`).pokemon).map(([n, v]) => [id(n), v.usage.weighted]).filter(([k]) => slugs.has(k)).sort((a, b) => b[1] - a[1]);
  // abaixo de 0,5% já é gosto pessoal
  top[key] = use.filter((x, i) => i < 30 || x[1] > 0.005).slice(0, 120).map(([k, u]) => [k, Math.round(u * 1000) / 10]);
  sets[key] = {};
  for (const [n, list] of Object.entries(read(`sets-${file}.json`))) {
    const k = id(n);
    if (!slugs.has(k)) continue;
    sets[key][k] = Object.values(list).slice(0, 3).map((s) => ({ m: s.moves.map((x) => one(x).map(id)), a: one(s.ability).map(id), i: one(s.item), n: one(s.nature)[0], e: spread(one(s.evs)[0]), t: one(s.teratypes) }));
  }
}
fs.writeFileSync(`${DATA}/formats-db.json`, JSON.stringify({ at: new Date().toISOString().slice(0, 10), who, need, gen9, nat, oldMoves, oldItems, cant, top, sets }));
console.log(Object.keys(gen9).length, 'na Gen 9,', Object.keys(nat).length, 'no National Dex,', Object.keys(cant).length, 'com golpes de fora,', Math.round(fs.statSync(`${DATA}/formats-db.json`).size / 1024), 'KB');
const c = {}; for (const t of Object.values(gen9)) c[t] = (c[t] || 0) + 1; console.log(c);
for (const k of ['ubers', 'zu']) console.log(k, top[k].length, top[k].slice(0, 8).join(' '), '| sets', Object.keys(sets[k]).length);
const odd = (setsDb && Object.entries(sets).flatMap(([f, x]) => Object.entries(x).filter(([k]) => cant[k]).flatMap(([k, l]) => l.flatMap((s) => s.m.flat().filter((m) => cant[k].includes(m)).map((m) => `${f}:${k}:${m}`)))));
console.log('golpe de set oficial marcado como proibido:', odd.filter((x) => !x.startsWith('nd')).slice(0, 30).join(' '));
