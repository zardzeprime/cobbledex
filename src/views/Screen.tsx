import { useEffect, useMemo, useState } from 'react';
import { buildNameIndex, spotPokemon, type Spotted } from '../brain/screen';
import { findCounters, memberFor, prefilterVs, type Counter, type Pick } from '../brain/team';
import type { Fighter } from '../brain/battle';
import { computeDefenseMatchups } from '../data/typesChart';
import { isCobblemon } from '../data/game';
import { useApp, type ScanResult } from '../lib';
import { Sprite, TypeChip } from '../ui';
import { CounterList } from './Blocks';

export function useSpotted(scan: ScanResult | null): Spotted[] {
  const { dex } = useApp();
  const idx = useMemo(() => buildNameIndex(dex), [dex]);
  return useMemo(() => (scan ? spotPokemon(scan.words, idx, isCobblemon) : []), [scan, idx]);
}

interface Advice { foe: Fighter; list: Counter[]; from: 'team' | 'box' | 'dex' }
/** Quem usar contra o alvo: primeiro o time, depois a Box, e sem nenhum dos dois a Pokédex toda. */
export function useAdvice(id: number | undefined, level: number | null): Advice | null {
  const { team, box, db, dex, levelCap } = useApp();
  const [a, setA] = useState<Advice | null>(null);
  useEffect(() => {
    let on = true;
    if (!id) { setA(null); return; }
    void (async () => {
      const m = await memberFor({ pokemonId: id, form: 'base' }, db, level || 50);
      if (!m || !on) return;
      const inTeam: Pick[] = team.slots.filter((s) => !!s).map((s) => ({ pokemonId: s!.pokemonId, form: s!.variantKey }));
      const inBox: Pick[] = box.map((b) => ({ pokemonId: b.pokemonId, form: b.form }));
      const from = inTeam.length ? 'team' : inBox.length ? 'box' : 'dex';
      const pool = from === 'team' ? inTeam : from === 'box' ? inBox : prefilterVs(m.fighter.types, dex, db, 40);
      const list = await findCounters(m.fighter, pool, db, { limit: 3, level: level || 50, levelCap });
      if (on) setA({ foe: m.fighter, list, from });
    })();
    return () => { on = false; };
  }, [id, level, team, box, db, dex, levelCap]);
  return id ? a : null;
}

export function FoePanel({ s, compact }: { s: Pick2; compact?: boolean }) {
  const { byId } = useApp();
  const p = byId.get(s.id);
  const adv = useAdvice(s.id, s.level);
  if (!p) return null;
  const m = computeDefenseMatchups(p.types);
  return (
    <div className="foe">
      <div className="foe-h"><Sprite id={p.id} size={compact ? 52 : 72} mode="art" /><div><b>{p.name}</b>{s.level && <small>Nv. {s.level}</small>}<span className="types">{p.types.map((t) => <TypeChip key={t} type={t} small />)}</span></div></div>
      <div className="foe-w"><small>Bata com</small><span className="types">{m.quadWeak.map((t) => <TypeChip key={t} type={t} small mult="4×" />)}{m.weak.slice(0, compact ? 5 : 9).map((t) => <TypeChip key={t} type={t} small />)}</span></div>
      {m.immune.length > 0 && <div className="foe-w"><small>Não faz efeito</small><span className="types">{m.immune.map((t) => <TypeChip key={t} type={t} small />)}</span></div>}
      {adv ? <><small className="foe-t">{adv.from === 'team' ? 'Do seu time' : adv.from === 'box' ? 'Da sua Box' : 'Boas respostas'}</small><CounterList list={adv.list} compact={compact} /></> : <small className="muted">Calculando…</small>}
    </div>
  );
}
type Pick2 = { id: number; level: number | null };
