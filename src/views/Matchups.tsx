import { useState } from 'react';
import { computeDefenseMatchups } from '../data/typesChart';
import { abilityName, useApp } from '../lib';
import type { PokemonType } from '../types/pokemon';
import { TypeChip } from '../ui';

const DEF = new Set('levitate eartheater flashfire wellbakedbody waterabsorb stormdrain dryskin voltabsorb lightningrod motordrive sapsipper thickfat heatproof waterbubble purifyingsalt fluffy wonderguard filter solidrock prismarmor'.split(' '));

/** Fraquezas agrupadas pelo multiplicador, com opção de simular habilidade defensiva. */
export function TypeMatchups({ types, abilities = [] }: { types: PokemonType[]; abilities?: string[] }) {
  const { db, settings } = useApp();
  const opts = [...new Set(abilities)].filter((a) => DEF.has(a));
  const [ab, setAb] = useState<string | undefined>(opts.length === 1 && abilities.length === 1 ? opts[0] : undefined);
  const m = computeDefenseMatchups(types, ab && opts.includes(ab) ? ab : undefined);
  const rows: [string, string, PokemonType[]][] = [
    ['4×', 'bad', m.quadWeak], ['2×', 'bad', m.weak], ['½', 'good', m.resist], ['¼', 'good', m.quadResist], ['0', 'zero', m.immune]
  ];
  return (
    <div className="mu">
      {rows.filter((r) => r[2].length).map(([label, cls, list]) => (
        <div key={label} className="mu-row"><span className={`mu-x ${cls}`}>{label}</span><span className="types">{list.map((t) => <TypeChip key={t} type={t} small mult={label === '2×' && m.multipliers[t] !== 2 ? `${m.multipliers[t]}×` : undefined} />)}</span></div>
      ))}
      {opts.length > 0 && <div className="mu-ab">{opts.map((a) => <button key={a} type="button" className="chip" aria-pressed={ab === a} onClick={() => setAb(ab === a ? undefined : a)}>com {abilityName(db, a, settings.lang)}</button>)}</div>}
    </div>
  );
}
