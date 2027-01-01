import fs from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadAbilitiesDb, loadDexIndex, loadMovesDb, loadPokemonDetail, loadSetsDb } from '../src/data/dataStore';
import { buildNameIndex, spotPokemon, type OcrWord } from '../src/brain/screen';
import { closest, compareBuild, pickForm, understand, type RawScene, type Reading } from '../src/brain/reading';
import type { BrainDb } from '../src/brain/builds';
import type { DexIndexItem } from '../src/types/pokemon';

const ocr = createRequire(import.meta.url)('../desktop/ocr.cjs') as { readAll(img: object, o?: object): Promise<{ words: OcrWord[]; scene: RawScene | null }>; release(): Promise<void> };
const palettes = JSON.parse(fs.readFileSync('public/data/form-colors.json', 'utf8'));
let dex: DexIndexItem[], db: BrainDb;
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(fs.readFileSync(`public${url}`)));
  const [d, moves, abilities, sets] = await Promise.all([loadDexIndex(), loadMovesDb(), loadAbilitiesDb(), loadSetsDb()]);
  dex = d; db = { moves, abilities, sets };
});
afterAll(() => ocr.release());

async function read(f: string, to?: [number, number], shrink = 1): Promise<Reading> {
  const src = sharp(`tests/fixtures/${f}.png`);
  const { data, info } = await (to ? src.resize(to[0], to[1], { fit: 'fill', kernel: 'linear' }) : src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) { const t = data[i]; data[i] = data[i + 2]; data[i + 2] = t; }
  const r = await ocr.readAll({ data, width: info.width, height: info.height, shrink }), idx = buildNameIndex(dex);
  return understand(r.scene, r.words, spotPokemon(r.words, idx), { dex, db, idx, load: loadPokemonDetail, palettes });
}

// telas simuladas: texturas do próprio Cobblemon nas posições do código do mod
describe('reconhece a tela aberta', () => {
  it.each([
    ['tela-pc-g3', 'Ninetales', 72, 'alola', 'Timid', 'snowwarning', ['auroraveil', 'blizzard', 'dazzlinggleam', 'encore']],
    ['tela-pc-g2', 'Slowbro', 55, 'galar', 'Modest', 'regenerator', ['shellsidearm', 'psychic', 'flamethrower', 'slackoff']],
    ['tela-pc-g4', 'Garchomp', 100, 'base', 'Jolly', 'roughskin', ['earthquake', 'dragonclaw', 'swordsdance', 'stoneedge']],
    ['tela-pc-jan', 'Exeggutor', 36, 'alola', 'Adamant', 'harvest', ['woodhammer', 'earthquake']]
  ])('PC: %s', async (f, name, level, form, nature, ability, moves) => {
    const r = await read(f);
    expect(r.kind).toBe('box');
    expect(r.mons).toHaveLength(1);
    expect(r.mons[0]).toMatchObject({ name, level, form, sure: true, nature, ability, side: 'mine' });
    expect(r.mons[0].moves).toEqual(moves);
  });
  // Mundo Cobblemon: janela maximizada em 1920×1080, interface 2, em inglês
  it('configuração real de quem usa o app', async () => {
    const [pc, info, party, bat, aim] = [await read('tela-real-pc'), await read('tela-real-info'), await read('tela-real-party'), await read('tela-real-bat'), await read('tela-real-mira')];
    expect(pc).toMatchObject({ kind: 'box', mons: [{ name: 'Ninetales', level: 72, form: 'alola', nature: 'Timid', ability: 'snowwarning', moves: ['auroraveil', 'blizzard', 'dazzlinggleam', 'encore'] }] });
    expect(info).toMatchObject({ kind: 'box', mons: [{ name: 'Ninetales', nature: 'Timid', ability: 'snowwarning' }] });
    expect(party.kind).toBe('party');
    expect(party.mons.map((m) => m.level)).toEqual([50, 48, 51, 62, 100, 9]);
    expect(bat.kind).toBe('battle');
    expect(bat.mons.find((m) => m.side === 'foe')).toMatchObject({ name: 'Ninetales', level: 60, form: 'alola' });
    expect(aim).toMatchObject({ kind: 'wild', mons: [{ name: 'Gible', level: 24 }] });
    expect(bat.mons.map((m) => `${m.name} ${m.side}`).sort()).toEqual(['Ninetales foe', 'Slowbro mine']);
  });
  it('batalha: esquerda é seu e direita é do adversário, mesmo sem nível legível', async () => {
    const w = (text: string, x: number, line: number): OcrWord => ({ text, conf: 90, x, y: 0.05, w: 0.05, h: 0.01, line }), words = [w('Slowbro', 0.05, 1), w('Ninetales', 0.85, 2), w('Garchomp', 0.47, 3)], idx = buildNameIndex(dex);
    const r = await understand({ kind: 'battle', foe: null, ally: null }, words, spotPokemon(words, idx), { dex, db, idx, load: loadPokemonDetail, palettes });
    expect(r.mons.map((m) => `${m.name} ${m.side}`).sort()).toEqual(['Ninetales foe', 'Slowbro mine']);
  });
  it('captura reescalada, com as letras borradas', async () => {
    const a = await read('tela-pc-g3', [1919, 1079]), b = await read('tela-pc-g4', [1920, 1080], 0.75), c = await read('tela-party-g3', [1919, 1079]);
    expect(a.mons[0]).toMatchObject({ name: 'Ninetales', level: 72, form: 'alola', ability: 'snowwarning' });
    // a fonte do teste desenha o "í" incompleto: pode faltar, nunca sair outra
    expect([undefined, 'Timid']).toContain(a.mons[0].nature);
    expect(a.mons[0].moves.length).toBeGreaterThanOrEqual(3);
    expect(b.mons[0]).toMatchObject({ name: 'Garchomp', level: 100, nature: 'Jolly', ability: 'roughskin', moves: ['earthquake', 'dragonclaw', 'swordsdance', 'stoneedge'] });
    expect(c.mons.map((m) => m.name)).toEqual(['Armarouge', 'Hatterene', 'Orbeetle', 'Gallade', 'Metagross', 'Indeedee']);
  });
  it('resumo: informações e golpes', async () => {
    const a = await read('tela-sum-g3'), b = await read('tela-sum-g4');
    expect(a.mons[0]).toMatchObject({ name: 'Ninetales', level: 72, form: 'alola', nature: 'Timid', ability: 'snowwarning', moves: [] });
    expect(b.mons[0]).toMatchObject({ name: 'Garchomp', level: 100, moves: ['earthquake', 'dragonclaw', 'swordsdance', 'stoneedge'] });
  });
  it.each(['tela-party-g2', 'tela-party-g3'])('time na lateral: %s', async (f) => {
    const r = await read(f);
    expect(r.kind).toBe('party');
    expect(r.mons.map((m) => `${m.name} ${m.level}`)).toEqual(['Armarouge 50', 'Hatterene 48', 'Orbeetle 51', 'Gallade 62', 'Metagross 100', 'Indeedee 9']);
  });
  it.each([['tela-bat-alola', 'Ninetales', 60, 'alola', 'Slowbro', 55], ['tela-bat-kanto', 'Ninetales', 58, 'base', 'Garchomp', 61]])('batalha com a forma pela cor: %s', async (f, foe, fl, form, ally, al) => {
    const r = await read(f);
    expect(r.kind).toBe('battle');
    expect(r.mons.find((m) => m.side === 'foe')).toMatchObject({ name: foe, level: fl, form, sure: true });
    expect(r.mons.find((m) => m.side === 'mine')).toMatchObject({ name: ally, level: al });
  });
  it('não inventa tela nem Pokémon no mundo vazio', async () => { expect((await read('tela-nada')).mons).toEqual([]); });
});

describe('Pokédex de campo', () => {
  it.each([['dia', 'Gible', 24], ['neve', 'Vulpix', 31], ['noite', 'Dratini', 9], ['mata', 'Larvitar', 47], ['perto', 'Slowpoke', 100]])('lê quem está na mira: %s', async (f, name, level) => {
    const r = await read(`tela-mira-${f}`);
    expect(r.kind).toBe('wild');
    expect(r.mons).toHaveLength(1);
    expect(r.mons[0]).toMatchObject({ name, level, side: 'wild' });
    expect(r.mons[0].forms.some((x) => /mega/.test(x.id))).toBe(false);
  });
  it('captura reescalada, com a etiqueta borrada', async () => {
    const a = await read('tela-mira-mata', [1919, 1079]), b = await read('tela-mira-perto', [1920, 1080]);
    expect(a.mons[0]).toMatchObject({ name: 'Larvitar', level: 47 });
    expect(b.mons[0]).toMatchObject({ name: 'Slowpoke', level: 100 });
  });
  it('avisa quando o jogo esconde o nome', async () => { expect(await read('tela-mira-oculto')).toMatchObject({ kind: 'wild', mons: [], hidden: true }); });
});

describe('forma', () => {
  it('pergunta quando não há pista', async () => {
    const p = (await loadPokemonDetail(38))!;
    expect(pickForm(p, {}, db, palettes)).toMatchObject({ form: 'base', sure: false });
    expect(pickForm(p, { types: ['ice', 'fairy'] }, db)).toMatchObject({ form: 'alola', sure: true });
    expect(pickForm(p, { ability: 'Snow Warning' }, db)).toMatchObject({ form: 'alola', sure: true });
    const g = (await loadPokemonDetail(94))!;
    expect(pickForm(g, {}, db)).toMatchObject({ form: 'base', sure: true });
    expect(pickForm(g, {}, db).forms.map((f) => f.id)).toContain('mega');
    expect(pickForm(g, { form: 'mega' }, db)).toMatchObject({ form: 'mega', sure: true });
  });
  it('texto ruim não vira informação', () => {
    const list: [string, string[]][] = [['a', ['Thunderbolt']], ['b', ['Thunder Punch']]];
    expect(closest('Thundrbolt', list)).toBe('a');
    expect(closest('xxqqzz', list)).toBeUndefined();
  });
  it('apelido: acha pela habilidade e pelos tipos', async () => {
    const idx = buildNameIndex(dex);
    const scene: RawScene = { kind: 'pc', name: 'Zezinho', species: '', level: 50, nature: 'Modesta', ability: 'Weak Armor', moves: ['Armor Cannon', 'Psychic'], types: ['fire', 'psychic'], colors: null };
    const r = await understand(scene, [], [], { dex, db, idx, load: loadPokemonDetail });
    expect(r.mons.map((m) => m.name)).toEqual(['Armarouge']);
  });
  it('resumo de outro jogo, por texto', async () => {
    const idx = buildNameIndex(dex), w = (text: string, x: number, y: number, line: number): OcrWord => ({ text, conf: 90, x, y, w: text.length * 0.008, h: 0.012, line });
    const words = [w('Summary', 0.1, 0.05, 1), w('Ninetales', 0.1, 0.1, 2), w('Lv.50', 0.2, 0.1, 2), w('Ice', 0.1, 0.2, 3), w('Fairy', 0.15, 0.2, 3), w('Nature', 0.1, 0.3, 4), w('Timid', 0.2, 0.3, 4), w('Ability', 0.1, 0.4, 5), w('Snow', 0.2, 0.4, 5), w('Warning', 0.245, 0.4, 5)];
    const r = await understand(null, words, spotPokemon(words, idx, false), { dex, db, idx, load: loadPokemonDetail });
    expect(r).toMatchObject({ kind: 'box', mons: [{ name: 'Ninetales', form: 'alola', nature: 'Timid', ability: 'snowwarning', side: 'mine' }] });
  });
  it('compara com a build sugerida', async () => {
    const p = (await loadPokemonDetail(445))!;
    const c = compareBuild(p, { id: 445, name: 'Garchomp', level: 50, form: 'base', sure: true, forms: [], nature: 'Modest', moves: ['earthquake'], side: 'mine' }, db)!;
    expect(c.changes.some((x) => x.startsWith('Nature Modest'))).toBe(true);
    expect(c.changes.some((x) => x.startsWith('Ensinar'))).toBe(true);
  });
});
