import fs from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadAbilitiesDb, loadDexIndex, loadMovesDb, loadPokemonDetail, loadSetsDb } from '../src/data/dataStore';
import { endsOf, potentialOf, teamFit } from '../src/brain/potential';
import type { BrainDb } from '../src/brain/builds';
import type { DexIndexItem } from '../src/types/pokemon';

let dex: DexIndexItem[], db: BrainDb;
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(fs.readFileSync(`public${url}`)));
  const [d, moves, abilities, sets] = await Promise.all([loadDexIndex(), loadMovesDb(), loadAbilitiesDb(), loadSetsDb()]);
  dex = d; db = { moves, abilities, sets };
});
const pot = async (id: number, form = 'base') => (await potentialOf((await loadPokemonDetail(id))!, form, dex, db))!;

describe('potencial competitivo', () => {
  it('avalia pelo que o Pokémon vira', async () => {
    const gible = await pot(443);
    expect(gible.final.name).toBe('Garchomp');
    expect(gible.final.steps).toHaveLength(2);
    expect(['S', 'A']).toContain(gible.grade);
    expect((await pot(147)).grade).toBe('S');
  });
  it('fraco é fraco, mesmo sem nível de uso', async () => {
    for (const id of [165, 201, 19, 132]) expect((await pot(id)).grade).toBe('D');
  });
  it('respeita a forma regional', async () => {
    const e = async (id: number, f: string) => endsOf((await loadPokemonDetail(id))!, f).map((x) => `${x.id}:${x.form}`);
    expect(await e(37, 'base')).toEqual(['38:base']);
    expect(await e(37, 'alola')).toEqual(['38:alola']);
    expect((await pot(52, 'galar')).final).toMatchObject({ name: 'Perrserker', form: 'base' });
    expect((await pot(79, 'galar')).final).toMatchObject({ name: 'Slowking', form: 'galar' });
  });
  it('diz o que acrescenta ao time', async () => {
    const a = await pot(150), b = await pot(147);
    expect(await teamFit(a, [], dex, db)).toEqual([]);
    const fit = await teamFit(a, [b.fighter], dex, db);
    for (const n of fit) expect(b.wins).not.toContain(n);
  });
});
