import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { Sage, emptyJournal, entry, type GameEvent, type Moment, type Talk } from '../src/brain/sage';
import type { DexIndexItem, PokemonDetail } from '../src/types/pokemon';

const log = createRequire(import.meta.url)('../desktop/gamelog.cjs') as {
  createParser(e: (x: GameEvent) => void): { line(l: string, now?: number): void; flush(now: number): void };
  candidates(home: string, roaming: string): string[];
  watch(e: (x: GameEvent) => void, o: { files: () => string[]; every: number }): () => void;
};
const dex = JSON.parse(fs.readFileSync('public/data/dex-index.json', 'utf8')) as DexIndexItem[];
const mon = (id: number) => dex.find((p) => p.id === id)!;
const detail = (id: number) => (Object.values(JSON.parse(fs.readFileSync(`public/data/chunks/gen-${mon(id).gen}.json`, 'utf8'))) as PokemonDetail[]).find((p) => p.id === id)!;
const chat = (t: string) => `[18:55:54] [Render thread/INFO]: [CHAT] ${t}`;
const parse = (lines: string[], step = 100) => {
  const out: GameEvent[] = [], p = log.createParser((e) => out.push(e));
  lines.forEach((l, i) => p.line(l, 1000 + i * step));
  p.flush(1000 + lines.length * step + 5000);
  return out;
};

describe('registro do jogo', () => {
  it('captura com nome, vinda do combo ou do PC', () => {
    expect(parse([chat('Combo perdido. Você parou em 1x Indeedee.'), chat('Combo de Sableye começou. Capture mais dessa espécie para ganhar bônus.'), chat('+ 50.0 XP (Captura)')])).toEqual([{ type: 'capture', name: 'Sableye', combo: 1 }]);
    expect(parse([chat('Combo 4x · Eevee'), chat('Your party was full! Eevee has been added to Your PC.'), chat('+ 75.0 XP (Captura)')])).toEqual([{ type: 'capture', name: 'Eevee', combo: 4 }]);
  });
  it('ida ao PC sem XP não vira captura', () => expect(parse([chat('Your party was full! Abra has been added to Your PC.')])).toEqual([{ type: 'stored', name: 'Abra' }]));
  it('nome antigo não gruda numa captura nova', () => {
    const r = parse([chat('Combo 2x · Eevee'), chat('+ 50.0 XP (Captura)'), chat('+ 50.0 XP (Captura)')]);
    expect(r.map((e) => 'name' in e && e.name)).toEqual(['Eevee', undefined]);
  });
  it('vitória, evolução e avisos, sabendo quando é com a pessoa', () => {
    const r = parse(['[10:00:00] [Render thread/INFO]: Setting user: Fulano', chat('+ 12.0 XP (Derrota)'), chat('+ 30.0 XP (Evolução)'), chat('\\nULTRA BEAST • Xurkitree\\nApareceu perto de Outro. Quem captura primeiro?\\n'), chat('\\nLENDÁRIO • Type: Null\\nApareceu perto de Fulano. Quem captura primeiro?\\n'), chat('\\n\\n★ O Chi-yu é seu! Só você e sua guilda podem chegar perto')]);
    expect(r).toEqual([{ type: 'defeat' }, { type: 'evolve' }, { type: 'alert', kind: 'ULTRA BEAST', name: 'Xurkitree', mine: false }, { type: 'alert', kind: 'LENDÁRIO', name: 'Type: Null', mine: true }, { type: 'alert', kind: '', name: 'Chi-yu', mine: true }]);
  });
  it('resultado do torneio só quando é com a pessoa', () => {
    const me = '[10:00:00] [Render thread/INFO]: Setting user: Fulano';
    expect(parse([me, chat('✔ Outro derrotou Alguem • vaga garantida: Rodada 2')])).toEqual([]);
    expect(parse([me, chat('✔ Fulano derrotou Alguem • vaga garantida: Rodada 2'), chat('✔ Outro derrotou Fulano • vaga garantida: Rodada 3')])).toEqual([{ type: 'match', won: true }, { type: 'match', won: false }]);
  });
  it('conversa de jogador nunca vira acontecimento', () => {
    expect(parse([chat('  NEXUS  Fulano: + 50.0 XP (Captura)'), chat('<Fulano> Combo de Mew começou.'), chat('Fulano: ★ O Mew é seu!'), chat('\\nGTS • Ralts Nv. 1\\nBeltrano listou por $ 500\\n')])).toEqual([]);
  });
  it('acompanha o arquivo, com linha pela metade e jogo reaberto', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sabio-')), f = path.join(dir, 'latest.log'), out: GameEvent[] = [];
    fs.writeFileSync(f, `${chat('+ 1.0 XP (Derrota)')}\n`);
    const stop = log.watch((e) => out.push(e), { files: () => [f], every: 20 });
    const until = async (n: number) => { for (let i = 0; i < 150 && out.filter((e) => e.type !== 'playing').length < n; i++) await new Promise((r) => setTimeout(r, 20)); return out.filter((e) => e.type !== 'playing'); };
    try {
      const l = Buffer.from(`${chat('Combo de Eevee começou.')}\r\n${chat('+ 50.0 XP (Captura)')}\r\n`), cut = l.indexOf(Buffer.from('ç')) + 1;
      fs.appendFileSync(f, l.subarray(0, cut));
      await new Promise((r) => setTimeout(r, 80));
      fs.appendFileSync(f, l.subarray(cut));
      expect(await until(1)).toEqual([{ type: 'capture', name: 'Eevee', combo: 1 }]);
      fs.writeFileSync(f, `${chat('+ 2.0 XP (Evolução)')}\n`);
      expect((await until(2))[1]).toEqual({ type: 'evolve' });
    } finally { stop(); fs.rmSync(dir, { recursive: true }); }
  });
});

describe('falas', () => {
  const first = () => 0;
  it('batalha: fraqueza certa e quem usar', () => {
    const s = new Sage(() => 0.99).say({ t: 'battle', p: mon(445), name: 'Garchomp', types: ['dragon', 'ground'], level: 80, ally: { name: 'Mamoswine', move: 'Icicle Crash', min: 120, sure: true } })!;
    expect(s).toContain('Garchomp, nível 80');
    expect(s).toContain('Fraqueza crítica: Gelo.');
    expect(s).toContain('Imune a Elétrico.');
    expect(s).toContain('Recomendo Mamoswine, de preferência com Icicle Crash');
  });
  it('a piada acompanha o tipo da forma', () => {
    const s = new Sage(first).say({ t: 'battle', p: mon(38), name: 'Ninetales Alola', types: ['ice', 'fairy'], level: 60 })!;
    expect(s).toContain('Leve um casaco.');
  });
  it('comenta adversário novo e troca sua, sem repetir', () => {
    const s = new Sage(first);
    expect(s.field('445', '80')).toBe('new');
    expect(s.field('445', '80')).toBeNull();
    expect(s.field('445')).toBeNull(); // leitura que perdeu o seu nome
    expect(s.field('445', '80')).toBeNull();
    expect(s.field('445', '473')).toBe('swap');
    expect(s.field('38')).toBe('new');
    expect(s.field('38', '473')).toBe('late');
    s.battleOver();
    expect(s.field('38', '473')).toBe('new');
  });
  it('diz se o confronto é bom ou ruim, e por quê', () => {
    const say = (score: number, mine: string[], foe: string[], more = {}) => new Sage(() => 0.99).say({ t: 'battle', p: mon(38), name: 'Ninetales', types: foe as never, level: 60, mine: { name: 'Slowbro', types: mine as never, score, faster: false }, ...more })!;
    expect(say(80, ['water', 'psychic'], ['fire'])).toMatch(/Slowbro contra Ninetales\. Vantagem clara sua\. Seus golpes de Água são super efetivos\./);
    expect(say(20, ['grass'], ['fire'])).toMatch(/desvantagem\. Cuidado com os golpes de Fogo\./);
    const late = say(20, ['grass'], ['fire'], { news: 'late', mine: { name: 'Slowbro', types: ['grass'], score: 20, faster: null, level: 30 } });
    expect(late).toMatch(/^Slowbro contra/);
    expect(late).toContain('Ele está 30 níveis acima.');
    const swap = say(20, ['grass'], ['fire'], { news: 'swap', ally: { name: 'Garchomp', move: '', min: 0, sure: false } });
    expect(swap).toMatch(/^Troca detectada\. Slowbro contra/);
    expect(swap).toContain('Se ainda estiver de pé, Garchomp se sai melhor.');
  });
  it('primeira captura lê a Pokédex; as seguintes contam', () => {
    const s = new Sage(first), j = emptyJournal(), e: GameEvent = { type: 'capture', name: 'Eevee', combo: 1 };
    const say = (count: number) => s.say({ t: 'capture', p: mon(133), detail: detail(133), combo: 1, count, total: count })!;
    expect(s.note(e, j, mon(133))).toBe(1);
    expect(say(1)).toContain('composição genética instável');
    expect(s.note(e, j, mon(133))).toBe(2);
    expect(say(2)).toContain('2');
    expect(s.report(j)).toMatch(/2 capturas.*2 Eevee/);
  });
  it('fala pouco quando a pessoa pede', () => {
    const quiet: Moment[] = [{ t: 'defeat', streak: 1 }, { t: 'idle' }, { t: 'evolve' }, { t: 'stored', name: 'Abra' }, { t: 'alert', kind: 'LENDÁRIO', name: 'Silvally', mine: false }, { t: 'wild', p: mon(19), name: 'Rattata', level: 3, grade: 'D', owned: false, caught: 0 }];
    for (const m of quiet) expect(new Sage(first).say(m, 'pouco')).toBeNull();
    expect(new Sage(first).say({ t: 'wild', p: mon(147), name: 'Dratini', level: 9, grade: 'S', owned: false, caught: 0 }, 'pouco')).toContain('nota S');
  });
  it('respeita o silêncio entre falas', () => {
    let t = 0;
    const s = new Sage(first, () => t), d: Moment = { t: 'defeat', streak: 1 };
    expect(s.say(d)).toBeTruthy();
    t = 60_000; expect(s.say(d)).toBeNull();
    t = 130_000; expect(s.say(d)).toBeTruthy();
  });
  it('curiosidade não atropela uma captura', () => {
    let t = 0;
    const s = new Sage(first, () => t);
    expect(s.say({ t: 'capture', combo: 0, count: 0, total: 1 })).toBeTruthy();
    t = 1000; expect(s.say({ t: 'idle' })).toBeNull();
    t = 60_000; expect(s.say({ t: 'idle' })).toBeTruthy();
  });
  it('toda espécie tem fala completa, sem campo vazio e curta para ouvir', () => {
    for (const talk of ['normal', 'muito'] as Talk[]) for (const p of dex) {
      const s = new Sage(), a = s.say({ t: 'battle', p, name: p.name, types: p.types, level: 50 }, talk)!, b = s.say({ t: 'wild', p, name: p.name, level: 5, grade: 'B', owned: false, caught: 0 }, talk)!;
      for (const x of [a, b]) { expect(x).not.toMatch(/undefined|null|NaN| {2}|: \./); expect(x.length).toBeLessThan(330); }
    }
  });
  it('corta o texto da Pokédex numa frase inteira', () => { for (const id of [25, 79, 129, 302]) { const e = entry(detail(id)); expect(e).toMatch(/[.!?]$/); expect(e.length).toBeLessThan(260); } });
});

describe('pronúncia', () => {
  const { speller, sayName } = createRequire(import.meta.url)('../desktop/pronounce.cjs') as { speller(n: string[]): (t: string) => string; sayName(n: string): string };
  const say = speller(dex.map((p) => p.name));
  it('troca só os nomes', () => {
    expect(say('Novo registro: Sableye. Mewtwo apareceu perto de você.')).toBe('Novo registro: Seibolái. Miutchú apareceu perto de você.');
    for (const t of ['Análise concluída. Atenção. Você já tem um. Mais. Aí.', 'Fraqueza crítica: Gelo. Recomendo revisar os golpes dele.']) expect(say(t)).toBe(t);
  });
  it('todo nome continua legível', () => { for (const p of dex) expect(sayName(p.name)).toMatch(/\p{L}{2}/u); });
});
