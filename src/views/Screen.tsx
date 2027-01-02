import { useEffect, useMemo, useRef, useState } from 'react';
import { buildNameIndex, spotPokemon } from '../brain/screen';
import { compareBuild, understand, type FormColors, type ReadMon, type Reading } from '../brain/reading';
import { variantOf } from '../brain/builds';
import { loadPokemonDetail } from '../data/dataStore';
import { slotFrom } from '../App';
import { PotentialCard } from './Potential';
import type { PokemonDetail } from '../types/pokemon';
import { findCounters, memberFor, prefilterVs, type Counter, type Pick } from '../brain/team';
import { duel, type Fighter } from '../brain/battle';
import { adviseMove, type MoveAdvice } from '../brain/advice';
import { fieldFighter } from './fighter';
import { computeDefenseMatchups } from '../data/typesChart';
import { isCobblemon } from '../data/game';
import { load, save, useApp, type ScanResult } from '../lib';
import { emptyKnown, type Known } from '../brain/known';
import { MoveTag, Sprite, TypeChip } from '../ui';
import { BALLS, catchChance } from './Catch';
import { CounterList } from './Blocks';

let palettes: Promise<FormColors> | null = null;
let known: Known | null = null;
/** Retratos e apelidos que este PC já viu. */
const getKnown = () => (known ??= { ...emptyKnown(), ...load<Partial<Known>>('known', {}) });
const loadPalettes = () => (palettes ??= fetch('/data/form-colors.json').then((r) => (r.ok ? (r.json() as Promise<FormColors>) : {})).catch(() => ({})));

/** Leitura da tela já entendida. null enquanto não há leitura; as formas escolhidas à mão valem até a próxima. */
export function useReading(scan: ScanResult | null) {
  const { dex, db, box, team } = useApp();
  const idx = useMemo(() => buildNameIndex(dex), [dex]);
  const mineRef = useRef<{ id: number; form: string }[]>([]);
  mineRef.current = [...team.slots.filter((s) => !!s).map((s) => ({ id: s!.pokemonId, form: s!.variantKey })), ...box.map((b) => ({ id: b.pokemonId, form: b.form }))];
  const [r, setR] = useState<Reading | null>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!scan) { setR(null); return; }
    let on = true;
    void (async () => {
      const out = await understand(scan.scene, scan.words, spotPokemon(scan.words, idx, isCobblemon), { dex, db, idx, load: loadPokemonDetail, palettes: isCobblemon ? await loadPalettes() : undefined, known: isCobblemon ? getKnown() : undefined, learned: () => save('known', known) });
      if (!on) return;
      // em dúvida sobre um Pokémon da pessoa, vale a forma que ela já guardou
      for (const m of out.mons) {
        const had = m.side === 'mine' && !m.sure && mineRef.current.find((x) => x.id === m.id && m.forms.some((f) => f.id === x.form));
        if (had) Object.assign(m, { form: had.form, sure: true, why: 'pela sua Box' });
      }
      // a mesma luta relida (menu de golpes) mantém a forma que a pessoa corrigiu
      setR((was) => { for (const m of out.mons) { const old = was?.kind === out.kind && !m.sure && was.mons.find((x) => x.id === m.id && x.side === m.side && x.sure); if (old) Object.assign(m, { form: old.form, sure: true, why: old.why }); } return out; });
      setAt(Math.max(0, out.mons.findIndex((m) => m.side === 'foe')));
    })();
    return () => { on = false; };
  }, [scan, idx, dex, db]);
  const mon = r?.mons[at] || null;
  const setForm = (form: string) => setR((x) => x && { ...x, mons: x.mons.map((m, i) => (i === at ? { ...m, form, sure: true, why: undefined } : m)) });
  /** passa por todas as formas do atual e depois vai para o próximo */
  const next = () => {
    if (!r || !mon) return;
    const k = mon.forms.findIndex((f) => f.id === mon.form) + 1;
    if (mon.forms.length > 1 && k < mon.forms.length) { setForm(mon.forms[k].id); return; }
    if (mon.forms.length > 1) setForm(mon.forms[0].id);
    setAt((at + 1) % r.mons.length);
  };
  return { reading: r, mon, at, setAt, setForm, next };
}

interface Advice { foe: Fighter; list: Counter[]; from: 'field' | 'team' | 'box' | 'dex' }
/** Quem usar contra o alvo: primeiro o time, depois a Box, e sem nenhum dos dois a Pokédex toda. */
export function useAdvice(id: number | undefined, level: number | null, form = 'base', mine?: { id: number; form: string }): Advice | null {
  const meId = mine?.id, meForm = mine?.form;
  const { team, box, db, dex, levelCap } = useApp();
  const [a, setA] = useState<Advice | null>(null);
  useEffect(() => {
    let on = true;
    if (!id) { setA(null); return; }
    void (async () => {
      const m = await memberFor({ pokemonId: id, form }, db, level || 50);
      if (!m || !on) return;
      const inTeam: Pick[] = team.slots.filter((s) => !!s).map((s) => ({ pokemonId: s!.pokemonId, form: s!.variantKey }));
      const inBox: Pick[] = box.map((b) => ({ pokemonId: b.pokemonId, form: b.form }));
      // time sorteado: quem está em campo não é do time salvo, então o time salvo não serve de conselho
      const from = meId && !inTeam.some((x) => x.pokemonId === meId) ? 'field' : inTeam.length ? 'team' : inBox.length ? 'box' : 'dex';
      const pool = from === 'field' ? [{ pokemonId: meId!, form: meForm! }] : from === 'team' ? inTeam : from === 'box' ? inBox : prefilterVs(m.fighter.types, dex, db, 40);
      const list = await findCounters(m.fighter, pool, db, { limit: 3, level: level || 50, levelCap });
      if (on) setA({ foe: m.fighter, list, from });
    })();
    return () => { on = false; };
  }, [id, level, form, meId, meForm, team, box, db, dex, levelCap]);
  return id ? a : null;
}

export function FoePanel({ s, compact, mine }: { s: Pick2; compact?: boolean; mine?: { id: number; form: string; usable?: string[] } }) {
  const { byId } = useApp();
  const p = byId.get(s.id);
  const adv = useAdvice(s.id, s.level, s.form, mine);
  const v = useDetail(s.id);
  if (!p) return null;
  const types = v ? variantOf(v, s.form).types : p.types;
  const m = computeDefenseMatchups(types);
  return (
    <div className="foe">
      <div className="foe-h"><Sprite id={p.id} slug={v ? variantOf(v, s.form).showdownSlug : undefined} size={compact ? 52 : 72} mode="art" /><div><b>{p.name}</b>{s.level && <small>Nv. {s.level}</small>}<span className="types">{types.map((t) => <TypeChip key={t} type={t} small />)}</span></div></div>
      <div className="foe-w"><small>Bata com</small><span className="types">{m.quadWeak.map((t) => <TypeChip key={t} type={t} small mult="4×" />)}{m.weak.slice(0, compact ? 5 : 9).map((t) => <TypeChip key={t} type={t} small />)}</span></div>
      {m.immune.length > 0 && <div className="foe-w"><small>Não faz efeito</small><span className="types">{m.immune.map((t) => <TypeChip key={t} type={t} small />)}</span></div>}
      {/* com os golpes de verdade já listados, o palpite sobre quem está em campo só confundiria */}
      {adv?.from === 'field' && mine?.usable?.length ? null : adv ? <><small className="foe-t">{adv.from === 'field' ? 'Quem você tem em campo' : adv.from === 'team' ? 'Do seu time' : adv.from === 'box' ? 'Da sua Box' : 'Boas respostas'}</small><CounterList list={adv.list} compact={compact} /></> : <small className="muted">Calculando…</small>}
    </div>
  );
}
type Pick2 = { id: number; level: number | null; form?: string };

function useDetail(id: number): PokemonDetail | null {
  const [p, setP] = useState<PokemonDetail | null>(null);
  useEffect(() => { let on = true; setP(null); void loadPokemonDetail(id).then((d) => on && setP(d)); return () => { on = false; }; }, [id]);
  return p;
}

/** Os golpes que estão no menu da batalha, do melhor para o pior contra quem está na frente. */
function MyMoves({ foe, me, hp }: { foe: ReadMon; me: ReadMon; hp?: number | null }) {
  const { db, team } = useApp();
  const [a, setA] = useState<MoveAdvice | null>(null), moves = me.usable!.join();
  useEffect(() => {
    let on = true;
    void (async () => {
      const level = foe.level || 50, [f, m] = await Promise.all([memberFor({ pokemonId: foe.id, form: foe.form }, db, level), fieldFighter(me, moves.split(','), team.slots, db, level)]);
      if (on && f && m) setA(adviseMove(m, f.fighter, m.moves, db, { hpPct: hp ? Math.round(hp * 100) : undefined, faster: duel(m, f.fighter, db).faster }));
    })();
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foe.id, foe.form, foe.level, me.id, me.form, me.level, moves, hp, db, team]);
  if (!a) return null;
  const rows = [...a.rows].sort((x, y) => Number(y === a.best) - Number(x === a.best) || (y.max || 0) - (x.max || 0));
  return (
    <div className="foe-w"><small>Seus golpes agora</small>
      <ul className="mymoves">{rows.map((r) => <li key={r.move} className={r === a.best && !a.weak ? 'best' : ''}><MoveTag id={r.move} /><small className={r.none ? 'bad' : ''}>{r.status ? 'status' : r.none ? 'não faz efeito' : r.ko || 'dano variável'}</small></li>)}</ul></div>
  );
}

/** Nome da forma, com botões para corrigir. Pergunta quando a tela não deixa certeza. */
function FormPicker({ m, onPick }: { m: ReadMon; onPick: (f: string) => void }) {
  if (m.forms.length < 2) return null;
  return (
    <div className="foe-w"><small>{m.sure ? `Forma${m.why ? ` (reconhecida ${m.why})` : ''}` : 'Qual é a forma dele?'}</small>
      <span className="row wrap">{m.forms.map((f) => <button key={f.id} type="button" className="chip" aria-pressed={m.sure && m.form === f.id} onClick={() => onPick(f.id)}>{f.label}</button>)}</span></div>
  );
}

/** Onde ele está guardado no app. */
function useOwned() {
  const { box, team } = useApp();
  return (m: ReadMon) => ({ team: team.slots.some((s) => s?.pokemonId === m.id && s.variantKey === m.form), box: box.some((b) => b.pokemonId === m.id && b.form === m.form) });
}
const ownSet = (m: ReadMon) => (m.nature || m.ability || m.moves.length ? { nature: m.nature, ability: m.ability, moves: m.moves.length ? m.moves : undefined } : undefined);

/** Guarda na Box os Pokémon que são da pessoa. Devolve a frase para mostrar. */
export function useSave() {
  const { addToBox } = useApp();
  return (mons: ReadMon[]) => {
    const all = mons.filter((m) => m.side === 'mine'), mine = all.filter((m) => m.sure);
    if (!all.length) return 'Nenhum Pokémon seu nesta leitura';
    const ask = all.filter((m) => !m.sure).map((m) => m.name).join(', ');
    if (!mine.length) return `Escolha antes a forma de ${ask}`;
    const rest = ask ? `. Falta escolher a forma de ${ask}` : '';
    const n = mine.filter((m) => addToBox(m.id, m.form, m.level || undefined, ownSet(m))).length;
    return (n ? (mine.length === 1 ? `${mine[0].name} guardado na Box` : `${n} ${n > 1 ? 'guardados' : 'guardado'} na Box`) : mine.length === 1 ? `${mine[0].name} já estava na Box, atualizei` : 'Todos já estavam na Box, atualizei') + rest;
  };
}

function MinePanel({ m, say }: { m: ReadMon; say: (t: string) => void }) {
  const { db, team, patchTeam, levelCap } = useApp();
  const owned = useOwned()(m), save = useSave(), p = useDetail(m.id);
  if (!p) return <small className="muted">Carregando…</small>;
  const v = variantOf(p, m.form), cmp = compareBuild(p, m, db, levelCap);
  const join = () => {
    if (!m.sure) { say(`Escolha antes a forma de ${p.name}`); return; }
    const i = team.slots.indexOf(null);
    if (i < 0) { say('O time já tem 6'); return; }
    // entra com o que ele tem de verdade; o que a tela não mostra vem da build sugerida
    const s = slotFrom(p, m.form, cmp ? { ...cmp.build, nature: m.nature || cmp.build.nature, ability: m.ability || cmp.build.ability, moves: m.moves.length ? m.moves : cmp.build.moves } : undefined, m.level || undefined);
    patchTeam((t) => ({ ...t, slots: t.slots.map((x, k) => (k === i ? s : x)) }));
    say(`${p.name} entrou no time`);
  };
  return (
    <div className="foe">
      <div className="foe-h"><Sprite id={p.id} slug={v.showdownSlug} isBase={m.form === 'base'} size={52} mode="art" /><div><b>{p.name}</b>{m.level && <small>Nv. {m.level}</small>}<span className="types">{v.types.map((t) => <TypeChip key={t} type={t} small />)}</span></div></div>
      <small className={owned.team || owned.box ? 'good' : 'muted'}>{owned.team ? 'Está no seu time' : owned.box ? 'Está na sua Box, fora do time' : 'Ainda não está na sua Box'}</small>
      {(m.nature || m.ability || m.moves.length > 0) && <p className="small">{[m.nature, m.ability && (db.abilities[m.ability]?.[3] || m.ability)].filter(Boolean).join(' · ')}{m.moves.length > 0 && <><br />{m.moves.map((x) => db.moves[x]?.[8] || x).join(', ')}</>}</p>}
      {cmp && <div className="foe-w"><small>Build sugerida: {cmp.build.title}</small>{cmp.changes.length ? <ul className="notes small">{cmp.changes.map((c) => <li key={c}>{c}</li>)}</ul> : (m.nature || m.moves.length > 0) ? <span className="good small">Já está pronto para essa build</span> : <span className="small">{cmp.build.moves.map((x) => db.moves[x]?.[8] || x).join(', ')}</span>}</div>}
      <div className="row wrap"><button type="button" className="btn small" onClick={() => say(save([m]))}>{owned.box ? 'Atualizar na Box' : 'Guardar na Box'}</button>{!owned.team && <button type="button" className="btn small" onClick={join}>Pôr no time</button>}</div>
    </div>
  );
}

/** Pokémon selvagem na mira: vale a pena pegar? */
function WildPanel({ m }: { m: ReadMon }) {
  const { box } = useApp();
  const p = useDetail(m.id);
  if (!p) return <small className="muted">Carregando…</small>;
  const v = variantOf(p, m.form), have = box.filter((b) => b.pokemonId === m.id).length;
  const balls = BALLS.map(([n, slug, f]) => { const t = { rate: p.catchRate, types: v.types, weightKg: v.weightKg, speed: v.stats[5] }, s = { hp: 20, status: 1, asleep: false, battle: true, dark: false, level: m.level || 30, turn: 3 }; return { n, slug, c: catchChance(t, s, f(t, s)) }; }).sort((a, b) => b.c - a.c);
  const cheap = balls.find((b) => b.n === 'Ultra Ball')!, best = balls[0].c > cheap.c + 1 ? balls[0] : cheap;
  return (
    <div className="foe">
      <div className="foe-h"><Sprite id={p.id} slug={v.showdownSlug} isBase={m.form === 'base'} size={52} mode="art" /><div><b>{p.name}</b>{m.level && <small>Nv. {m.level}</small>}<span className="types">{v.types.map((t) => <TypeChip key={t} type={t} small />)}</span></div></div>
      <PotentialCard p={p} form={m.form} compact />
      <small className="muted">{best.n} tem {Math.round(best.c)}% de chance com 20% de HP, em batalha.{have > 0 ? ' Você já tem na Box.' : ''}</small>
    </div>
  );
}

const TITLE: Record<Reading['kind'], string> = { battle: 'Em batalha', box: 'Box ou resumo aberto', wild: 'Na sua mira', party: 'Seu time na tela', other: 'Na tela' };

/** Resultado da leitura, no painel do jogo e no assistente. */
export function ReadingPanel({ state, say, saveKey, nextKey }: { state: ReturnType<typeof useReading>; say: (t: string) => void; saveKey?: string; nextKey?: string }) {
  const { reading: r, mon, at, setAt, setForm } = state;
  const owned = useOwned(), save = useSave();
  if (!r || !mon) return null;
  const many = r.mons.length > 1, mine = r.mons.filter((m) => m.side === 'mine');
  return (
    <>
      <small className="muted">{TITLE[r.kind]}</small>
      {many && <div className="row wrap">{r.mons.map((m, i) => <button key={i} type="button" className="chip" aria-pressed={i === at} onClick={() => setAt(i)}>{m.name}{m.side === 'mine' && r.kind !== 'box' && owned(m).team ? ' ✓' : ''}</button>)}</div>}
      <FormPicker m={mon} onPick={setForm} />
      {mon.side === 'wild' ? <WildPanel m={mon} /> : mon.side === 'foe' ? <>{mine[0]?.usable?.length ? <MyMoves foe={mon} me={mine[0]} hp={r.hp?.foe} /> : null}<FoePanel s={mon} compact mine={r.kind === 'battle' ? mine[0] : undefined} /></> : <MinePanel m={mon} say={say} />}
      {r.kind === 'party' && mine.length > 1 && <button type="button" className="btn small" onClick={() => say(save(mine))}>Guardar os {mine.length} na Box</button>}
      {saveKey && nextKey && (mine.length > 0 || r.kind === 'wild' || many || mon.forms.length > 1) && <small className="muted">{[mine.length > 0 && `${saveKey} guarda na Box`, r.kind === 'wild' && `${saveKey} favorita`, (many || mon.forms.length > 1) && `${nextKey} troca`].filter(Boolean).join(', ')}</small>}
    </>
  );
}
