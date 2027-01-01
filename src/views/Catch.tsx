import { useState } from 'react';
import type { PokemonType } from '../types/pokemon';
import { NumberField, Seg } from '../ui';

export interface Target { rate: number; types: PokemonType[]; weightKg: number; speed: number }
export interface Situation { hp: number; status: number; asleep: boolean; battle: boolean; dark: boolean; level: number; turn: number }

/**
 * Bônus de cada bola e fórmula copiados do código do Cobblemon
 * (CobblemonCaptureCalculator, CatchRateModifiers e PokeBalls).
 */
export const BALLS: [string, string, (t: Target, s: Situation) => number, string][] = [
  ['Poké Ball', 'poke-ball', () => 1, 'sem bônus'],
  ['Great Ball', 'great-ball', () => 1.5, '1,5× sempre'],
  ['Ultra Ball', 'ultra-ball', () => 2, '2× sempre'],
  ['Quick Ball', 'quick-ball', (_, s) => (s.battle && s.turn === 1 ? 5 : 1), '5× no 1º turno'],
  ['Dusk Ball', 'dusk-ball', (_, s) => (s.dark ? 3 : 1), '3× no escuro'],
  ['Timer Ball', 'timer-ball', (_, s) => (s.battle ? Math.min(4, 1 + s.turn * (1229 / 4096)) : 1), 'cresce até 4× no turno 10'],
  ['Net Ball', 'net-ball', (t) => (t.types.includes('water') || t.types.includes('bug') ? 3 : 1), '3× em Water e Bug'],
  ['Nest Ball', 'nest-ball', (_, s) => (s.level < 30 ? (41 - s.level) / 10 : 1), 'até 4× em nível baixo'],
  ['Heavy Ball', 'heavy-ball', (t) => (t.weightKg >= 300 ? 4 : t.weightKg >= 200 ? 2.5 : t.weightKg >= 100 ? 1.5 : 1), 'até 4× nos pesados'],
  ['Fast Ball', 'fast-ball', (t) => (t.speed >= 100 ? 4 : 1), '4× com Speed base 100+'],
  ['Dream Ball', 'dream-ball', (_, s) => (s.asleep ? 4 : 1), '4× dormindo'],
  ['Safari Ball', 'safari-ball', (_, s) => (s.battle ? 1 : 1.5), '1,5× fora de batalha']
];

export function catchChance(t: Target, s: Situation, ball: number): number {
  const lowLevel = s.level < 13 ? Math.max(Math.floor((36 - 2 * s.level) / 10), 1) : 1;
  const a = ((300 - 2 * s.hp) / 300) * t.rate * (s.battle ? 1 : 0.5) * ball * s.status * lowLevel;
  return Math.min(1, Math.pow(a / 255, 0.1875)) ** 4 * 100;
}

const n1 = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 });

export function CatchCalc({ target }: { target: Target }) {
  const [hp, setHp] = useState(20);
  const [st, setSt] = useState<'none' | 'par' | 'slp' | 'frz'>('none');
  const [battle, setBattle] = useState(true);
  const [dark, setDark] = useState(false);
  const [level, setLevel] = useState(30);
  const [turn, setTurn] = useState(3);
  const s: Situation = { hp, status: st === 'none' ? 1 : st === 'par' ? 1.5 : 2.5, asleep: st === 'slp', battle, dark, level, turn };
  const rows = BALLS.map(([n, slug, f, note]) => ({ n, slug, note, mult: f(target, s), c: catchChance(target, s, f(target, s)) })).sort((a, b) => b.c - a.c);
  return (
    <div className="catch">
      <div className="catch-in">
        <label className="field range"><span>HP do alvo <b>{hp}%</b></span><input type="range" min={1} max={100} value={hp} onChange={(e) => setHp(Number(e.target.value))} /></label>
        <NumberField label="Nível do alvo" value={level} min={1} max={100} onChange={setLevel} />
        {battle && <NumberField label="Turno" value={turn} min={1} max={50} onChange={setTurn} />}
        <Seg label="Status do alvo" value={st} onChange={setSt} options={[['none', 'Saudável'], ['par', 'Paralisado, queimado ou envenenado'], ['slp', 'Dormindo'], ['frz', 'Congelado']]} />
        <label className="check"><input type="checkbox" checked={battle} onChange={(e) => setBattle(e.target.checked)} />Em batalha</label>
        <label className="check"><input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} />Lugar escuro</label>
      </div>
      <ul className="balls">{rows.map(({ n, slug, note, mult, c }, i) => (
        <li key={n} className={i === 0 ? 'top' : ''}><img src={`/sprites/items/${slug}.png`} alt="" width={28} height={28} loading="lazy" />
          <span><b>{n}</b><small>{note}</small></span>
          <em className={mult > 1 ? 'boost' : ''}><b>{c > 99.9 ? 100 : n1(c)}%</b><small>{c > 99.9 ? '1 bola' : `leve ${Math.max(1, Math.ceil(Math.log(0.1) / Math.log(1 - c / 100)))}`}</small></em></li>
      ))}</ul>
      <p className="muted small">Fórmula do próprio Cobblemon, taxa base {target.rate} de 255. Jogar a bola fora de batalha corta a chance pela metade. “Leve N” é a quantidade para ter 90% de chance. Seu servidor pode usar outra configuração.</p>
    </div>
  );
}
