// Gera public/sprites/*.webp (renders HOME 160px, ~4 KB cada) + public/sprites/items/*.png
// e src/data/spriteIds.json (slug da forma -> id da PokéAPI, usado para GIFs e HD).
// Uso: node scripts/build-sprites.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public/sprites');
const RAW = 'https://raw.githubusercontent.com/PokeAPI';
const SPR = `${RAW}/sprites/master/sprites`;
fs.mkdirSync(path.join(OUT, 'items'), { recursive: true });

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.status === 404) return null;
      if (r.ok) return Buffer.from(await r.arrayBuffer());
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  return null;
}
const csv = async (name) => {
  const [head, ...rows] = (await get(`${RAW}/pokeapi/master/data/v2/csv/${name}.csv`)).toString().trim().split('\n');
  const keys = head.split(',');
  return rows.map((r) => Object.fromEntries(r.split(',').map((v, i) => [keys[i], v])));
};

const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const byName = new Map();
for (const f of await csv('pokemon_forms')) {
  // Formas cosméticas usam "<id>-<forma>.png"; as demais têm id próprio de Pokémon.
  const cosmetic = f.is_default === '0' && f.form_identifier;
  byName.set(flat(f.identifier), cosmetic ? `${f.pokemon_id}-${f.form_identifier}` : f.pokemon_id);
}
for (const p of await csv('pokemon')) byName.set(flat(p.identifier), p.id);

const ALIAS = [
  [/-f-mega$/, '-female-mega'], [/-m-mega$/, '-male-mega'], [/-f$/, '-female'],
  [/-alola-totem$/, '-totem-alola'], [/^mimikyu-busted-totem$/, 'mimikyu-totem-busted'],
  [/^(marowak)-alola-totem$/, 'marowak-totem'],
  [/^mimikyu-totem$/, 'mimikyu-totem-disguised'], [/-galar$/, '-galar-standard'],
  [/^(tauros-paldea)(aqua|blaze|combat)$/, '$1-$2-breed'], [/^(pikachu-.+)$/, '$1-cap'],
  [/^necrozma-duskmane$/, 'necrozma-dusk'], [/^necrozma-dawnwings$/, 'necrozma-dawn'],
  [/^zygarde-10%$/, 'zygarde-10'], [/^zygarde-10c$/, 'zygarde-10-power-construct'],
  [/^zygarde-50c$/, 'zygarde-50-power-construct'], [/^greninja-bond$/, 'greninja-battle-bond'],
  [/^rockruff-dusk$/, 'rockruff-own-tempo'], [/^minior-meteor$/, 'minior-red-meteor'],
  [/^toxtricity-gmax$/, 'toxtricity-amped-gmax'], [/^urshifu-gmax$/, 'urshifu-single-strike-gmax'],
  [/^(squawkabilly-.+)$/, '$1-plumage'], [/^maushold-four$/, 'maushold-family-of-four'],
  [/^(ogerpon-\w+?)(-tera)?$/, '$1-mask'], [/^alcremie-(\w+)$/, 'alcremie-$1-strawberry-sweet'],
  [/^greninja-ash$/, 'greninja-ash']
];
function resolve(slug) {
  if (byName.has(flat(slug))) return byName.get(flat(slug));
  for (const [re, to] of ALIAS) {
    if (re.test(slug)) {
      const hit = byName.get(flat(slug.replace(re, to)));
      if (hit) return hit;
    }
  }
  return null;
}

const jobs = [];
const ids = {};
const missing = [];
for (let g = 1; g <= 9; g++) {
  const chunk = JSON.parse(fs.readFileSync(path.join(ROOT, `public/data/chunks/gen-${g}.json`), 'utf8'));
  for (const p of Object.values(chunk)) {
    jobs.push({ file: String(p.id), id: String(p.id) });
    for (const f of p.forms) {
      if (/bias$/.test(f.showdownSlug)) continue; // mesma aparência da base
      const id = resolve(f.showdownSlug);
      if (!id || id === String(p.id)) {
        if (!id) missing.push(f.showdownSlug);
        continue;
      }
      ids[f.showdownSlug] = id;
      jobs.push({ file: f.showdownSlug, id });
    }
  }
}

let ok = 0;
const failed = [];
async function sprite({ file, id }) {
  const dest = path.join(OUT, `${file}.webp`);
  if (fs.existsSync(dest)) return void ok++;
  for (const dir of ['other/home/', 'other/official-artwork/', '']) {
    const buf = await get(`${SPR}/pokemon/${dir}${id}.png`);
    if (!buf) continue;
    await sharp(buf).trim().resize(160, 160, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: dir ? 'lanczos3' : 'nearest' })
      .webp({ quality: 78, alphaQuality: 80, effort: 6 }).toFile(dest);
    return void ok++;
  }
  failed.push(file);
  delete ids[file];
}

const itemSrc = fs.readFileSync(path.join(ROOT, 'src/data/itemsCatalog.ts'), 'utf8');
const items = [...new Set([...itemSrc.matchAll(/spriteSlug: '([^']+)'/g)].map((m) => m[1]))];
const stones = (await csv('items')).map((i) => i.identifier).filter((n) => /ite(-[xyz])?$/.test(n) || /-ball$/.test(n));
// ícones do que os Pokémon dropam (os de Minecraft ficam com um ícone genérico)
const drops = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/items-db.json'), 'utf8')).filter((d) => d.mod !== 'minecraft')
  .map((d) => d.en.toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-'));
async function item(slug) {
  const dest = path.join(OUT, 'items', `${slug}.png`);
  if (fs.existsSync(dest)) return;
  const buf = await get(`${SPR}/items/${slug}.png`);
  if (buf) fs.writeFileSync(dest, buf);
  else if (items.includes(slug)) failed.push(`item:${slug}`);
}

const queue = [...jobs.map((j) => () => sprite(j)), ...[...new Set([...items, ...stones, ...drops])].map((s) => () => item(s))];
await Promise.all(Array.from({ length: 24 }, async () => {
  while (queue.length) await queue.shift()();
}));
fs.writeFileSync(path.join(ROOT, 'src/data/spriteIds.json'), JSON.stringify(ids));
console.log(`${ok}/${jobs.length} sprites · sem id: ${missing.join(', ') || '-'} · falhas: ${failed.join(', ') || '-'}`);
