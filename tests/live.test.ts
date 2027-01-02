import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { emptyKnown, faceDiff, learnFace, learnNick, whoseFace } from '../src/brain/known';
import { buildNameIndex, spotPokemon, type OcrWord } from '../src/brain/screen';
import { menuMove, understand, type RawScene } from '../src/brain/reading';
import { adviseMove } from '../src/brain/advice';
import { memberFor } from '../src/brain/team';
import { Sage, itemUse } from '../src/brain/sage';
import { loadPokemonDetail } from '../src/data/dataStore';
import type { DexIndexItem, PokemonType } from '../src/types/pokemon';
import type { BrainDb } from '../src/brain/builds';

const need = createRequire(import.meta.url);
const plates = need('../desktop/plates.cjs'), ocr = need('../desktop/ocr.cjs'), { createParser } = need('../desktop/gamelog.cjs');
const DIR = path.join(__dirname, 'fixtures');
const json = (f: string) => JSON.parse(readFileSync(path.join(__dirname, '../public/data', f), 'utf8'));
const dex: DexIndexItem[] = json('dex-index.json');
const db = { moves: json('moves-db.json'), abilities: json('abilities-db.json'), sets: json('sets-db.json') } as unknown as BrainDb;
const idx = buildNameIndex(dex);
type Img = { data: Buffer; width: number; height: number; shrink: number };
async function img(name: string): Promise<Img> {
  const { data, info } = await sharp(path.join(DIR, name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) { const t = data[i]; data[i] = data[i + 2]; data[i + 2] = t; }
  return { data, width: info.width, height: info.height, shrink: 1 };
}
const BAT: [string, number, number][] = [['tela-real-bat.png', 2, 27], ['batalha-s2.png', 2, 0], ['batalha-n3.png', 3, 0]];
/** Pinta a barra de vida como o jogo faz: mesmo lugar, tamanho e cor. */
function life(i: Img, g: number, dy: number, foe: number | null, mine: number | null) {
  for (const [v, left, end] of [[foe, i.width - 147 * g, i.width - 50 * g], [mine, 50 * g, 147 * g]] as const) {
    if (v === null) continue;
    const [r, gr] = plates.tint(v), w = 97 * g * v, x0 = left < i.width / 2 ? left : end - w;
    for (let y = 32 * g + dy; y < 36 * g + dy; y++) for (let x = Math.round(x0); x < Math.round(x0 + w); x++) {
      const p = (y * i.width + x) * 4;
      if (Math.min(i.data[p], i.data[p + 1], i.data[p + 2]) > 185) continue; // o número fica por cima
      i.data[p] = 69; i.data[p + 1] = gr; i.data[p + 2] = r;
    }
  }
  return i;
}
beforeAll(() => { vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`public${url}`))); });
afterAll(() => ocr.release());

describe('vigia da batalha', () => {
  it('acha a batalha e lê a vida pela barra, sem texto', async () => {
    for (const [f, g, dy] of BAT) for (const [foe, mine] of [[1, 0.8], [0.5, 1], [0.21, 0.4], [0.08, 0.15]]) {
      const r = plates.find(life(await img(f), g, dy, foe, mine));
      expect(Math.abs(r.foe.hp - foe), `${f} ${foe}`).toBeLessThan(0.03);
      expect(Math.abs(r.ally.hp - mine), `${f} ${mine}`).toBeLessThan(0.03);
    }
    const down = plates.find(life(await img('tela-real-bat.png'), 2, 27, null, 0.6));
    expect(down.foe).toBeNull();
    expect(down.ally.hp).toBeCloseTo(0.6, 1);
  });
  it('não vê batalha em nenhuma tela que não é de batalha', async () => {
    for (const f of readdirSync(DIR).filter((x) => /^tela-(?!.*bat)/.test(x))) expect(plates.find(await img(f)), f).toBeNull();
  });
  it('percebe a troca e não relê quando só a vida muda', async () => {
    const a = life(await img('batalha-s2.png'), 2, 0, 1, 1), w = plates.createWatcher(), bars = plates.find(a);
    w.learn(a, [], bars);
    const hurt = life(await img('batalha-s2.png'), 2, 0, 0.3, 0.9);
    expect(w.same(hurt, plates.find(hurt))).toBe(true);
    const { data, width } = hurt;
    for (let y = 16 * 2; y < 26 * 2; y++) for (let x = 52 * 2; x < 110 * 2; x++) data.fill(x % 6 < 3 ? 255 : 90, (y * width + x) * 4, (y * width + x) * 4 + 3);
    expect(w.same(hurt, plates.find(hurt))).toBe(false);
  });
  it('lê nomes, vida e retrato a partir da barra', async () => {
    for (const [f, g, dy] of BAT) {
      const r = await ocr.readAll(life(await img(f), g, dy, 0.4, 1), { auto: true });
      expect(r.scene).toMatchObject({ kind: 'battle', hp: { foe: expect.closeTo(0.4, 1), mine: 1 } });
      expect(r.scene.foeFace.length).toBe(576);
      const out = await understand(r.scene, r.words, spotPokemon(r.words, idx), { dex, db, idx, load: loadPokemonDetail });
      expect(out.mons.map((m) => m.side), f).toEqual(['foe', 'mine']);
    }
  });
});

const word = (text: string, x: number): OcrWord => ({ text, conf: 90, x, y: 0.05, w: 0.05, h: 0.01, line: x > 0.5 ? 2 : 1 });
const noisy = (seed: number, jitter = 0) => Buffer.from(Array.from({ length: 432 }, (_, i) => 128 + Math.round(90 * Math.sin(i * seed)) + (jitter ? (i % 5) - 2 : 0))).toString('base64');
describe('reconhecer sem depender do nome', () => {
  const ctx = (known = emptyKnown()) => ({ dex, db, idx, load: loadPokemonDetail, known });
  const scene = (foeFace: string | null, allyFace: string | null): RawScene => ({ kind: 'battle', foe: null, ally: null, foeFace, allyFace });
  const read = (s: RawScene, w: OcrWord[], c: ReturnType<typeof ctx>) => understand(s, w, spotPokemon(w, idx), c).then((r) => r.mons.map((m) => `${m.name} ${m.side} ${m.why || ''}`.trim()));
  it('aprende o retrato com o nome legível e depois reconhece sem ele', async () => {
    const c = ctx(), a = noisy(1.7), b = noisy(2.9);
    await read(scene(a, b), [word('Garchomp', 0.05), word('Nv.50', 0.12), word('Tyranitar', 0.85), word('Nv.60', 0.92)], c);
    // nomes trocados de lugar de propósito: cada retrato acompanha o seu lado
    expect(await read(scene(noisy(2.9, 1), noisy(1.7, 1)), [word('Rex', 0.05), word('Nv.50', 0.12), word('G@#', 0.85), word('Nv.60', 0.92)], c)).toEqual(['Garchomp foe pelo retrato', 'Tyranitar mine pelo retrato']);
    expect(await read(scene(noisy(5.3), null), [word('Xyz', 0.85), word('Nv.60', 0.92)], c)).toEqual([]);
  });
  it('apelido visto no PC vale na batalha, só do lado da pessoa', async () => {
    const c = ctx();
    learnNick('Rex', { id: 445, form: 'base' }, c.known);
    const w = [word('Rex', 0.05), word('Nv.50', 0.12), word('Rex', 0.85), word('Nv.60', 0.92)];
    expect(await read(scene(null, null), w, c)).toEqual(['Garchomp mine pelo apelido']);
  });
  it('na dúvida entre dois retratos parecidos, não chuta', () => {
    const k = emptyKnown();
    learnFace(noisy(1.7), { id: 1, form: 'base' }, k);
    k.faces['2|base'] = [noisy(1.7, 1)];
    expect(faceDiff(noisy(1.7), noisy(1.7))).toBe(0);
    expect(whoseFace(noisy(1.7), k)).toBeUndefined();
  });
});

describe('reação ao que acontece', () => {
  const at = (t: string) => `[10:00:00] [Render thread/INFO]: [System] [CHAT] ${t}`;
  const parse = (l: string[]) => { const out: unknown[] = [], p = createParser((e: unknown) => out.push(e)); l.forEach((x) => p.line(x, 1000)); return out; };
  it('entende fuga, derrota, raid e itens do jogo, e ignora jogador falando', () => {
    expect(parse([at('The battle was fled.'), at('✕ Você foi derrotado. Treine e tente novamente em 5m 0s.'), at('✔ Vitória! A raid foi concluída e suas recompensas foram reservadas.'),
      at('\\nCAIXA ABERTA! • Recompensa\\nVocê ganhou: 12x Great Ball\\n'), at('✔ Você encontrou 2x Love Ball em uma Poké Bola.'), at('Compra realizada! Você comprou 1x TM - Swords Dance por $25.000.')]))
      .toEqual([{ type: 'fled' }, { type: 'lost' }, { type: 'raid' }, { type: 'item', how: 'won', n: 12, name: 'Great Ball' }, { type: 'item', how: 'found', n: 2, name: 'Love Ball' }, { type: 'item', how: 'bought', n: 1, name: 'TM - Swords Dance' }]);
    expect(parse([at('Fulano: The battle was fled.'), at('<Fulano> ✔ Você encontrou 2x Love Ball em uma Poké Bola.'), at('\\nCAIXA ABERTA! • Recompensa\\nVocê ganhou: R$ 22.000\\n')])).toEqual([]);
  });
  it('placa de quem acabou de cair não vira adversário novo', () => {
    let t = 0;
    const s = new Sage(() => 0, () => t);
    expect(s.field('25')).toBe('new');
    s.battleOver(false); t = 2000;
    expect(s.field('25')).toBeNull();
    expect(s.field('133')).toBe('new');
    s.battleOver(false); t = 3000; s.battleOver(true);
    expect(s.field('133')).toBe('new');
  });
  it('avisa vida no vermelho uma vez por Pokémon', () => {
    const s = new Sage();
    expect(s.hp(0.1, 1)).toBeNull();
    s.field('25', '445');
    expect([s.hp(0.6, 1), s.hp(0.2, 1), s.hp(0.1, 1), s.hp(0.1, 0.2), s.hp(0.1, 0.1)]).toEqual([null, 'foe', null, 'mine', null]);
  });
  it('luta encerrada no meio da fala sempre tem resposta curta', () => {
    const s = new Sage(() => 0, () => 5000);
    s.say({ t: 'defeat', streak: 1 });
    expect(s.say({ t: 'defeat', streak: 2 })).toBeNull();
    const cut = s.say({ t: 'defeat', streak: 3, cut: true })!;
    expect(cut.length).toBeLessThan(50);
  });
  it('item: o que é e para que serve', () => {
    const s = new Sage(() => 0, () => 0);
    expect(s.say({ t: 'item', how: 'found', n: 2, name: 'Love Ball', info: itemUse('Love Ball') })).toMatch(/^Item encontrado: 2 Love Ball\. Rende mais/);
    expect(new Sage().say({ t: 'item', how: 'bought', n: 1, name: 'Qualquer' })).toBeNull();
  });
});

describe('golpes do menu da batalha', () => {
  const read = async (f: string, g: number, dy: number) => {
    const i = life(await img(f), g, dy, 0.6, 1), t = plates.findMoves(i, plates.find(i));
    return { i, t, moves: (await ocr.readAll(i, { tiles: t })).moves as { text: string; type: PokemonType; out: boolean }[] };
  };
  it('lê os quatro, em janela ou tela cheia, com mouse em cima e sem PP', async () => {
    const a = await read('golpes-janela.png', 2, 27);
    expect(a.moves.map((m) => [menuMove(m, [], db), m.out])).toEqual([['scald', false], ['psyshock', false], ['slackoff', false], ['flamethrower', true]]);
    expect((await read('golpes-kanto.png', 2, 0)).moves.map((m) => menuMove(m, [], db))).toEqual(['earthquake', 'dragonclaw', 'stoneedge', 'bodyslam']);
  });
  it('golpe bloqueado fica de fora, e em português também lê', async () => {
    expect((await read('golpes-pt.png', 3, 0)).moves.map((m) => menuMove(m, [], db))).toEqual(['thunderbolt', 'darkpulse', 'moonblast']);
  });
  it('não vê menu onde não há, e percebe que os golpes mudaram', async () => {
    for (const [f, g, dy] of BAT) { const i = life(await img(f), g, dy, 1, 1); expect(plates.findMoves(i, plates.find(i)), f).toBeNull(); }
    const { i, t } = await read('golpes-kanto.png', 2, 0), ink = plates.moveInk(i, t);
    expect(plates.sameMoves(ink, plates.moveInk(i, t))).toBe(true);
    const o = await read('golpes-janela.png', 2, 27);
    expect(plates.sameMoves(ink, plates.moveInk(o.i, o.t))).toBe(false);
    expect(plates.sameMoves(undefined, ink)).toBe(false);
  });
  it('entrega os golpes ao Pokémon da pessoa; menu incompleto não vira build', async () => {
    const see = async (f: string, g: number, dy: number, keep = 4) => { const i = life(await img(f), g, dy, 0.6, 1), r = await ocr.readAll(i); r.scene.moves = r.scene.moves.slice(0, keep); return (await understand(r.scene, r.words, spotPokemon(r.words, idx), { dex, db, idx, load: loadPokemonDetail })); };
    const r = await see('golpes-kanto.png', 2, 0), me = r.mons.find((m) => m.side === 'mine')!;
    expect(r.hp?.foe).toBeCloseTo(0.6, 1);
    expect(me.moves).toEqual(['earthquake', 'dragonclaw', 'stoneedge', 'bodyslam']);
    expect(r.mons.find((m) => m.side === 'foe')!.usable).toBeUndefined();
    const part = (await see('golpes-kanto.png', 2, 0, 3)).mons.find((m) => m.side === 'mine')!;
    expect([part.usable!.length, part.moves]).toEqual([3, []]);
    expect((await see('golpes-janela.png', 2, 27)).mons.find((m) => m.side === 'mine')!.usable).toEqual(['scald', 'psyshock', 'slackoff']);
  });
  it('escolhe o golpe certo e sabe o que não faz efeito', async () => {
    const who = async (id: number) => ({ ...(await memberFor({ pokemonId: id, form: 'base' }, db))!.fighter, item: '' });
    const chomp = await who(445), nine = await who(38), zard = await who(6), moves = ['earthquake', 'dragonclaw', 'stoneedge', 'swordsdance'];
    expect(adviseMove(chomp, nine, moves, db).best!.move).toBe('earthquake');
    const z = adviseMove(chomp, zard, moves, db);
    expect(z.best!.move).toBe('stoneedge');
    expect(z.rows.filter((r) => r.none).map((r) => r.move)).toEqual(['earthquake']);
    expect(z.rows.find((r) => r.move === 'swordsdance')!.status).toBe(true);
    // quase caído: o golpe que sempre acerta ganha do mais forte que pode errar
    expect(adviseMove(chomp, zard, moves, db, { hpPct: 8 }).best!.move).toBe('dragonclaw');
    expect(adviseMove(chomp, nine, ['swordsdance'], db)).toMatchObject({ best: null, weak: true });
  });
  it('a fala diz o golpe', () => {
    const s = new Sage(() => 0, () => 0);
    expect(s.say({ t: 'move', foe: 'Charizard', best: { name: 'Stone Edge', hits: 1, weak: false, none: ['Earthquake'] } })).toBe('Use Stone Edge. Deve derrubar. Earthquake não faz efeito.');
    const p = dex.find((x) => x.id === 6)!, again = s.say({ t: 'battle', p, name: 'Charizard', types: p.types, level: 50, again: true, mine: { name: 'Garchomp', types: ['dragon', 'ground'], score: 80, faster: true, best: { name: 'Stone Edge', hits: 1, weak: false, none: [] } } });
    expect(again).toMatch(/de novo\..*Stone Edge/);
    expect(s.say({ t: 'move', foe: 'X', best: { name: '', hits: 99, weak: true, none: [] }, ally: { name: 'Slowbro', move: '', min: 0, sure: true } })).toBe('Nenhum golpe seu causa dano de verdade nele. Considere trocar por Slowbro.');
  });
});
