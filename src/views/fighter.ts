import { makeFighter, type Fighter } from '../brain/battle';
import { variantOf } from '../brain/builds';
import { loadPokemonDetail } from '../data/dataStore';
import { resolveHeldItem } from '../data/itemsCatalog';
import type { Slot } from '../lib';

const ZERO: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
/** Vaga do time pronta para os cálculos. */
export async function fighterOf(s: Slot, level = 50): Promise<Fighter | null> {
  const p = await loadPokemonDetail(s.pokemonId);
  if (!p) return null;
  return makeFighter(p, variantOf(p, s.variantKey), { ability: s.abilityId, item: s.itemId ? resolveHeldItem(s.itemId).enName : '', nature: s.nature || 'Hardy', evs: s.evs || ZERO, tera: s.tera, moves: s.moves }, s.level || level);
}
