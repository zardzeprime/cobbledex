import { loadPokemonDetail } from '../data/dataStore';
import { toId, evText, STAT_LABELS, type BrainDb, type Six } from '../brain/builds';
import { resolveHeldItem } from '../data/itemsCatalog';
import { buildVariantsList } from '../utils/variantHelpers';
import { abilityName, moveName, uid, type Slot } from '../lib';
import type { DexIndexItem, PokemonType } from '../types/pokemon';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function slotName(s: Slot, label?: string) {
  return s.variantKey === 'base' ? s.name : `${s.name}-${(label || s.variantKey).replace(/\s+/g, '-')}`;
}

export async function exportTeam(slots: (Slot | null)[], db: BrainDb): Promise<string> {
  const out: string[] = [];
  for (const s of slots) {
    if (!s) continue;
    const p = await loadPokemonDetail(s.pokemonId);
    const v = p && buildVariantsList(p).find((x) => x.key === s.variantKey);
    out.push([
      `${slotName(s, v?.label)}${s.itemId ? ` @ ${resolveHeldItem(s.itemId).enName}` : ''}`,
      s.abilityId && `Ability: ${abilityName(db, s.abilityId)}`,
      s.level && s.level !== 100 && `Level: ${s.level}`,
      s.shiny && 'Shiny: Yes',
      s.tera && `Tera Type: ${cap(s.tera)}`,
      s.evs?.some(Boolean) && `EVs: ${evText(s.evs)}`,
      s.nature && `${s.nature} Nature`,
      ...s.moves.filter(Boolean).map((m) => `- ${moveName(db, m)}`)
    ].filter(Boolean).join('\n'));
  }
  return out.join('\n\n');
}

/** Lê o formato de texto do Pokémon Showdown. Devolve também o que não reconheceu. */
export async function importTeam(text: string, dex: DexIndexItem[], db: BrainDb): Promise<{ slots: Slot[]; unknown: string[] }> {
  const slots: Slot[] = [], unknown: string[] = [];
  const moveIds = new Map(Object.entries(db.moves).map(([id, m]) => [toId(m[8] || m[0]), id]));
  const abilIds = new Map(Object.entries(db.abilities).map(([id, a]) => [toId(a[3] || a[0]), id]));
  const bySlug = new Map(dex.map((p) => [toId(p.slug), p]));
  for (const p of dex) bySlug.set(toId(p.name), p);
  for (const chunk of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('==='));
    if (!lines.length || slots.length >= 6) continue;
    const [left, item = ''] = lines[0].split(/\s@\s/);
    const noGender = left.replace(/\s*\((M|F)\)\s*$/i, '').trim();
    const species = noGender.match(/\(([^)]+)\)$/)?.[1] || noGender;
    let entry = bySlug.get(toId(species)), form = '';
    for (let parts = species.split('-'); !entry && parts.length > 1;) { form = [parts.pop(), form].filter(Boolean).join('-'); entry = bySlug.get(toId(parts.join(''))); }
    if (!entry) { unknown.push(species); continue; }
    const p = await loadPokemonDetail(entry.id);
    if (!p) { unknown.push(species); continue; }
    const v = (form && buildVariantsList(p).find((x) => toId(x.key) === toId(form) || toId(x.showdownSlug) === toId(species) || toId(x.label) === toId(form))) || null;
    if (form && !v) unknown.push(`forma ${form} de ${entry.name}`);
    const s: Slot = { uid: uid(), pokemonId: p.id, slug: p.slug, name: p.name, variantKey: v?.key || 'base', abilityId: '', itemId: item.trim(), moves: [] };
    const evs: Six = [0, 0, 0, 0, 0, 0];
    for (const l of lines.slice(1)) {
      const [, k, val] = l.match(/^([A-Za-z ]+):\s*(.+)$/) || [];
      if (k === 'Ability') s.abilityId = abilIds.get(toId(val)) || '';
      else if (k === 'Level') s.level = Math.max(1, Math.min(100, Number(val) || 50));
      else if (k === 'Shiny') s.shiny = /yes/i.test(val);
      else if (k === 'Tera Type') s.tera = val.toLowerCase() as PokemonType;
      else if (k === 'EVs') for (const e of val.split('/')) { const [n, st] = e.trim().split(/\s+/); const i = STAT_LABELS.findIndex((x) => x.toLowerCase() === st?.toLowerCase()); if (i >= 0) evs[i] = Math.max(0, Math.min(252, Number(n) || 0)); }
      else if (/ Nature$/.test(l)) s.nature = l.replace(/ Nature$/, '').trim();
      else if (l.startsWith('-')) { const name = l.slice(1).split('/')[0].trim(); const id = moveIds.get(toId(name)); if (id) s.moves.push(id); else unknown.push(name); }
    }
    if (evs.some(Boolean)) s.evs = evs;
    s.moves = [0, 1, 2, 3].map((i) => s.moves[i] || '');
    slots.push(s);
  }
  return { slots, unknown };
}
