import { makeFighter, type Fighter } from '../brain/battle';
import { variantOf } from '../brain/builds';
import { loadPokemonDetail } from '../data/dataStore';
import { resolveHeldItem } from '../data/itemsCatalog';
import { memberFor } from '../brain/team';
import type { BrainDb } from '../brain/builds';
import type { Slot } from '../lib';

const ZERO: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
/** Vaga do time pronta para os cálculos. */
export async function fighterOf(s: Slot, level = 50): Promise<Fighter | null> {
  const p = await loadPokemonDetail(s.pokemonId);
  if (!p) return null;
  return makeFighter(p, variantOf(p, s.variantKey), { ability: s.abilityId, item: s.itemId ? resolveHeldItem(s.itemId).enName : '', nature: s.nature || 'Hardy', evs: s.evs || ZERO, tera: s.tera, moves: s.moves }, s.level || level);
}

/** O Pokémon em campo com os golpes lidos da tela. Item e EVs só entram quando vêm do time salvo. */
export async function fieldFighter(m: { id: number; form: string; level: number | null }, moves: string[], slots: (Slot | null)[], db: BrainDb, level: number): Promise<Fighter | null> {
  const s = slots.find((x) => x?.pokemonId === m.id && x.variantKey === m.form), f = s ? await fighterOf({ ...s, level: m.level || level }) : (await memberFor({ pokemonId: m.id, form: m.form }, db, m.level || level))?.fighter;
  return f ? { ...f, item: s ? f.item : '', moves } : null;
}
