// Gera public/data/games/*.json: o que muda em cada jogo oficial em relação à base do Cobblemon
// (quem existe, tipos, status, habilidades, golpes que aprende, itens e sets da época).
// Uso: node scripts/build-games.mjs <pasta do pacote npm pokemon-showdown (MIT)>
// Rode depois de build-data e build-extras.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SD = path.resolve(process.argv[2]);
const { Dex } = require(path.join(SD, 'dist/sim/dex'));
const DATA = path.resolve(import.meta.dirname, '../public/data');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const baseMoves = read(`${DATA}/moves-db.json`);
const mons = Array.from({ length: 9 }, (_, i) => read(`${DATA}/chunks/gen-${i + 1}.json`)).flatMap((c) => Object.values(c));

// [arquivo, mod do Showdown, geração, sets]
const GAMES = [
  ['g3', 'gen3', 3, 'gen3'], ['g4', 'gen4', 4, 'gen4'], ['g5', 'gen5', 5, 'gen5'], ['g6', 'gen6', 6, 'gen6'], ['g7', 'gen7', 7, 'gen7'],
  ['g8', 'gen8', 8, 'gen8'], ['bdsp', 'gen8bdsp', 8, 'gen8'], ['g9', 'gen9', 9, 'gen9'], ['hack', 'gen9', 9, null]
];
const ST = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const CAT = { Physical: 'P', Special: 'S', Status: 'T' };
fs.mkdirSync(`${DATA}/games`, { recursive: true });

for (const [file, mod, gen, rb] of GAMES) {
  const dex = Dex.mod(mod), hack = file === 'hack';
  const has = (x) => x.exists && x.gen <= gen && (hack ? !['CAP', 'Custom', 'LGPE'].includes(x.isNonstandard) : !x.isNonstandard);
  const moveOk = (m) => has(dex.moves.get(m)) && !dex.moves.get(m).isMax && (hack || !dex.moves.get(m).isZ);

  /** Golpes de uma espécie neste jogo, herdando os de quem veio antes na linha evolutiva. */
  const learn = (sp) => {
    const l = new Map(), m = new Set(), e = new Set(), t = new Set(), v = new Set(), seen = new Set();
    const walk = (s, own) => {
      if (!s?.exists || seen.has(s.id)) return;
      seen.add(s.id);
      const ls = dex.species.getLearnsetData(s.id).learnset || {};
      for (const [mv, codes] of Object.entries(ls)) {
        if (!moveOk(mv)) continue;
        for (const c of codes) {
          if (!hack && Number(c[0]) !== gen) continue;
          const k = c[1];
          if (k === 'L') { const n = Number(c.slice(2)); if (own) { if (!l.has(mv) || (!hack && n < l.get(mv))) l.set(mv, n); } else v.add(mv); }
          else if (k === 'M') m.add(mv); else if (k === 'E') e.add(mv); else if (k === 'T' || k === 'R') t.add(mv); else if (k === 'V' && hack) t.add(mv);
        }
      }
      if (s.changesFrom || (s.baseSpecies !== s.name && (!Object.keys(ls).length || Object.keys(ls).length < 8))) walk(dex.species.get(s.changesFrom || s.baseSpecies), own);
      if (s.prevo) walk(dex.species.get(s.prevo), false);
    };
    walk(sp, true);
    const used = new Set(l.keys());
    const rest = (set) => [...set].filter((x) => !used.has(x) && used.add(x));
    return [[...l].sort((a, b) => a[1] - b[1]).map(([x, n]) => [n, x]), rest(m), rest(t), rest(e), rest(v)];
  };

  const out = { gen, mons: {}, moves: {}, known: [], items: [], forms: {}, sets: {}, tiers: {} };
  const use = new Set();
  const sets = rb ? read(path.join(SD, `dist/data/random-battles/${rb}/sets.json`)) : {};
  for (const p of mons) for (const [k, base, form] of [[p.slug, true, 'base'], ...p.forms.map((f) => [f.showdownSlug, false, f.id])]) {
    const sp = dex.species.get(id(k));
    if (!has(sp) || (id(sp.name) !== id(k) && !sp.cosmeticFormes) || /gmax$/.test(id(k))) continue;
    if (sp.isMega && !(gen === 6 || gen === 7 || hack)) continue;
    const moves = learn(sp);
    if (!moves[0].length && !moves[1].length) continue;
    const a = Object.entries(sp.abilities).filter(([s]) => s !== 'S' || hack).map(([s, n]) => (s === 'H' ? `${id(n)}*` : id(n)));
    const evolves = sp.evos.some((e) => has(dex.species.get(e)));
    out.mons[id(k)] = [sp.types.map(id), ST.map((s) => sp.baseStats[s]), a, moves, evolves ? 1 : 0];
    (out.forms[p.id] ??= []).push([form, id(k)]);
    for (const x of [...moves[0].map((y) => y[1]), ...moves.slice(1).flat()]) use.add(x);
    const tier = (sp.tier || '').replace(/[()]/g, '');
    if (tier && tier !== 'Illegal') out.tiers[id(k)] = tier;
    if (base || !out.sets[id(k)]) {
      const s = sets[id(k)]?.sets;
      if (s) out.sets[id(k)] = s.map((x) => ({ r: x.role, p: x.movepool.map(id), a: (x.abilities || []).map(id), t: x.teraTypes || [] }));
    }
  }
  for (const m of use) {
    const mv = dex.moves.get(m), b = baseMoves[m];
    const now = [id(mv.type), CAT[mv.category], mv.basePower, mv.accuracy === true ? 0 : mv.accuracy, mv.pp, mv.priority];
    // só guarda o que difere da base; golpe que a base não tem vai com nome e descrição
    if (!b) out.moves[m] = [...now, mv.name, mv.shortDesc || mv.desc];
    else if (now[0] !== b[1] || now[1] !== b[2] || now[2] !== b[3] || (now[3] || 0) !== (b[4] === true ? 0 : b[4] || 0)) out.moves[m] = now;
  }
  out.known = [...use];
  out.items = dex.items.all().filter((i) => has(i)).map((i) => i.id);
  if (hack) { delete out.sets; delete out.tiers; }
  const s = JSON.stringify(out);
  fs.writeFileSync(`${DATA}/games/${file}.json`, s);
  console.log(file, Object.keys(out.mons).length, 'formas', use.size, 'golpes', Object.keys(out.moves).length, 'diferentes', Object.values(out.moves).filter((x) => x.length > 6).length, 'novos', out.items.length, 'itens', Math.round(s.length / 1024), 'KB');
}
