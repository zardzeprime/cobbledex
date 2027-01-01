import fs from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DexIndexItem } from '../src/types/pokemon';
import { respond, type Ctx } from '../src/brain/assistant';
import { calcStat, getBuilds, learnset, variantOf, type BrainDb } from '../src/brain/builds';
import { duel, hitsOf } from '../src/brain/battle';
import { buildNameIndex, spotPokemon, type OcrWord } from '../src/brain/screen';
import { buildTeam, memberFor } from '../src/brain/team';
import { loadAbilitiesDb, loadDexIndex, loadDropsDb, loadMovesDb, loadPokemonDetail, loadSetsDb } from '../src/data/dataStore';
import { catchChance } from '../src/views/Catch';
import { exportTeam, importTeam } from '../src/views/team-io';

const ocr = createRequire(import.meta.url)('../desktop/ocr.cjs');
let dex: DexIndexItem[], db: BrainDb, ctx: Ctx;

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(fs.readFileSync(`public${url}`)));
  const [d, moves, abilities, sets, drops] = await Promise.all([loadDexIndex(), loadMovesDb(), loadAbilitiesDb(), loadSetsDb(), loadDropsDb()]);
  dex = d;
  db = { moves, abilities, sets };
  ctx = { dex, db, drops, team: [], box: [445, 149, 248, 94, 212, 637, 658, 376].map((pokemonId) => ({ pokemonId, form: 'base' })) };
});

describe('builds', () => {
  it('só recomenda golpes que o Pokémon aprende, para a Pokédex inteira', async () => {
    const bad: string[] = [];
    for (const { id } of dex) {
      const p = (await loadPokemonDetail(id))!;
      const v = variantOf(p);
      const learn = learnset(v);
      const builds = getBuilds(p, v, db);
      if (!builds.length) bad.push(`${p.name}: sem build`);
      for (const b of builds) {
        if (b.moves.some((m) => !learn.has(m))) bad.push(`${p.name}: ${b.moves}`);
        if (b.evs.reduce((a, x) => a + x, 0) > 510) bad.push(`${p.name}: EVs`);
        if (!v.abilities.some((a) => a.id === b.ability)) bad.push(`${p.name}: ${b.ability}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('respeita o limite de nível', async () => {
    const p = (await loadPokemonDetail(445))!;
    const v = variantOf(p);
    const learn = learnset(v, 20);
    for (const b of getBuilds(p, v, db, { levelCap: 20 })) for (const m of b.moves) expect(learn.has(m)).toBe(true);
  });
  it('calcula os status como no jogo', () => {
    // Garchomp nv. 50 Jolly 252 Spe = 169; nv. 100 Adamant 252 Atk = 394
    expect(calcStat(5, 102, 31, 252, 50, 'Jolly')).toBe(169);
    expect(calcStat(1, 130, 31, 252, 100, 'Adamant')).toBe(394);
  });
});

describe('batalha e time', () => {
  it('Ground não acerta Flying e Ice dói 4× em Garchomp', async () => {
    const a = (await memberFor({ pokemonId: 445, form: 'base' }, db))!.fighter;
    const b = (await memberFor({ pokemonId: 149, form: 'base' }, db))!.fighter;
    expect(hitsOf({ ...a, moves: ['earthquake'] }, b, db)[0].max).toBe(0);
    expect(hitsOf({ ...b, moves: ['icespinner'] }, a, db)[0].min).toBeGreaterThan(100);
    expect(duel(b, a, db).score).toBeGreaterThan(50);
  });
  it('monta 6 diferentes só com a Box', async () => {
    const plan = await buildTeam(ctx.box, [], dex, db);
    const ids = plan.members.map((m) => m.pick.pokemonId);
    expect(new Set(ids).size).toBe(6);
    expect(ids.every((i) => ctx.box.some((b) => b.pokemonId === i))).toBe(true);
  });
  it('exporta e importa no formato do Showdown sem perder nada', async () => {
    const text = 'Garchomp @ Life Orb\nAbility: Rough Skin\nLevel: 50\nTera Type: Fire\nEVs: 252 Atk / 4 SpD / 252 Spe\nJolly Nature\n- Earthquake\n- Outrage\n- Stone Edge\n- Swords Dance';
    const r = await importTeam(`${text}\n\nNinetales-Alola @ Light Clay\nAbility: Snow Warning\nTimid Nature\n- Aurora Veil`, dex, db);
    expect(r.unknown).toEqual([]);
    expect(r.slots[1].variantKey).toMatch(/alola/);
    expect((await exportTeam([r.slots[0]], db))).toBe(text);
  });
});

it('captura segue a fórmula do Cobblemon', () => {
  const t = { rate: 45, types: [], weightKg: 1, speed: 1 };
  const s = { hp: 100, status: 1, asleep: false, battle: true, dark: false, level: 50, turn: 1 };
  expect(catchChance(t, s, 1)).toBeCloseTo((15 / 255) ** 0.75 * 100, 5);
  expect(catchChance(t, { ...s, battle: false }, 1)).toBeLessThan(catchChance(t, s, 1));
  expect(catchChance({ ...t, rate: 255 }, { ...s, hp: 1, status: 2.5 }, 2)).toBe(100);
});

it.each([
  ['Monta um time com minha box', 'time'], ['build roubada do garchomp', 'build'], ['como ganho de dragonite', 'counter'], ['onde acho larvitar?', 'spawn'],
  ['dragonite ganha de salamence?', 'duelo'], ['como evolui o scyther', 'evolucao'], ['o que faz life orb', 'item'], ['quem dropa ender pearl', 'drop'], ['fraquezas do gengar', 'fraqueza'], ['asdf qwer', 'nao-entendi']
])('entende "%s"', async (q, intent) => { expect((await respond(q, ctx)).intent).toBe(intent); });

describe('leitura da tela', () => {
  const word = (text: string, x: number, y: number, line: number): OcrWord => ({ text, conf: 90, x, y, w: text.length * 0.008, h: 0.012, line });
  it('acha todo nome da Pokédex sem confundir um com outro', () => {
    const idx = buildNameIndex(dex);
    const wrong = dex.filter((p) => { const s = spotPokemon([word(p.name, 0.78, 0.05, 1), word('Nv.50', 0.9, 0.05, 1)], idx)[0]; return s?.id !== p.id || s.level !== 50 || s.side !== 'foe'; });
    expect(wrong.map((p) => p.name)).toEqual([]);
  });
  it.each([['s2', 'Garchomp 52', 'Dragonite 55'], ['s3', 'Tyranitar 60', 'Mr. Mime 31'], ['n3', 'Azumarill 50', 'Volcarona 88'], ['h2', 'Pikachu 25', 'Larvitar 12']])('lê a batalha simulada %s', async (f, ally, foe) => {
    const { data, info } = await sharp(`tests/fixtures/batalha-${f}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) { const t = data[i]; data[i] = data[i + 2]; data[i + 2] = t; }
    const s = spotPokemon(await ocr.read({ data, width: info.width, height: info.height }), buildNameIndex(dex));
    const get = (side: string) => { const x = s.find((y) => y.side === side); return x && `${x.name} ${x.level}`; };
    expect([get('ally'), get('foe')]).toEqual([ally, foe]);
  });
  it.each([['gba-1', 'Gardevoir 44', 'Blaziken 45'], ['gba-2', 'Alakazam 61', 'Metagross 58'], ['switch-1', 'Gallade 73', 'Kingambit 75'], ['switch-2', 'Hatterene 80', 'Dragapult 80']])('lê a tela simulada de outro jogo: %s', async (f, ally, foe) => {
    const { data, info } = await sharp(`tests/fixtures/${f}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) { const t = data[i]; data[i] = data[i + 2]; data[i + 2] = t; }
    const s = spotPokemon(await ocr.read({ data, width: info.width, height: info.height }, { generic: true }), buildNameIndex(dex), false);
    const get = (side: string) => { const x = s.find((y) => y.side === side); return x && `${x.name} ${x.level}`; };
    expect([get('ally'), get('foe')]).toEqual([ally, foe]);
  });
  afterAll(() => ocr.release());
});
