import { useEffect, useState } from 'react';
import { memberFor } from '../brain/team';
import { potentialOf, teamFit, type Potential } from '../brain/potential';
import { abilityName, useApp } from '../lib';
import { getTypeLabel } from '../data/typesChart';
import type { PokemonDetail } from '../types/pokemon';

const some = (l: string[], n: number) => (l.length > n ? `${l.slice(0, n).join(', ')} e mais ${l.length - n}` : l.join(', '));

export function usePotential(p: PokemonDetail, form: string) {
  const { dex, db, team, levelCap } = useApp();
  const [r, setR] = useState<{ pot: Potential | null; fit: string[]; size: number } | null>(null);
  useEffect(() => {
    let on = true;
    setR(null);
    void (async () => {
      const pot = await potentialOf(p, form, dex, db, levelCap);
      const mates = (await Promise.all(team.slots.filter((s) => !!s).map((s) => memberFor({ pokemonId: s!.pokemonId, form: s!.variantKey }, db, 50, levelCap)))).filter((m) => !!m).map((m) => m!.fighter);
      const fit = pot ? await teamFit(pot, mates, dex, db) : [];
      if (on) setR({ pot, fit, size: mates.length });
    })();
    return () => { on = false; };
  }, [p, form, dex, db, team, levelCap]);
  return r;
}

/** Nota competitiva, com o porquê. */
export function PotentialCard({ p, form, compact }: { p: PokemonDetail; form: string; compact?: boolean }) {
  const { db, team } = useApp();
  const r = usePotential(p, form);
  if (!r) return <small className="muted">Calculando o potencial…</small>;
  const pot = r.pot;
  if (!pot) return <p className="muted small">Não há build para avaliar esse Pokémon.</p>;
  const off = team.mono && !pot.fighter.types.includes(team.mono);
  return (
    <div className={`pot${compact ? ' compact' : ''}`}>
      <div className="pot-h"><span className={`grade g${pot.grade}`} title={`${pot.score} de 100`}>{pot.grade}</span><p>{pot.verdict}</p></div>
      <dl>
        {pot.final.steps.length > 0 && <div><dt>Evolui para</dt><dd>{pot.final.steps.join(', depois ')}</dd></div>}
        <div><dt>Papel</dt><dd>{pot.build.title}</dd></div>
        <div><dt>Vence</dt><dd>{pot.wins.length ? <>{pot.wins.length} de {pot.total} ameaças comuns: {some(pot.wins, compact ? 3 : 8)}</> : `Nenhuma das ${pot.total} ameaças comuns no mano a mano`}</dd></div>
        {(off || r.size > 0) && <div><dt>No seu time</dt><dd>{off ? `Não entra: seu time é monotype ${getTypeLabel(team.mono!)}` : r.fit.length ? <span className="good">Cobre {some(r.fit, compact ? 3 : 8)}</span> : 'Não cobre nada que o time já não cubra'}</dd></div>}
        <div><dt>{compact ? 'Confira ao pegar' : 'O que procurar'}</dt><dd>{pot.want.nature}, {abilityName(db, pot.want.ability)}{pot.want.hidden ? ' (oculta)' : ''}, {pot.want.ivs}</dd></div>
      </dl>
    </div>
  );
}
