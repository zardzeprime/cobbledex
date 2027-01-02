import { useEffect, useRef, useState } from 'react';
import { Check, Minus, Undo2, Volume2, X } from 'lucide-react';
import { helperFor, opine, spoken, type Helper, type Opinion } from '../brain/debate';
import { ruleFor } from '../brain/formats';
import { dexPool, threatPanel } from '../brain/team';
import { desktop, useApp, type DesktopConfig, type Slot } from '../lib';
import { fighterOf } from './fighter';
import { hush, speak } from './Sage';

const same = (a: Slot | null, b: Slot | null) => JSON.stringify(a) === JSON.stringify(b);

/** Os dois lados da discussão. */
export function OpinionView({ op, onMoves }: { op: Opinion; onMoves?: (moves: string[]) => void }) {
  return (
    <div className="op">
      <b className={`op-t ${op.tone}`}>{op.title}</b>
      {op.pros.length > 0 && <><span className="muted small">A favor</span><ul>{op.pros.map((t) => <li key={t}><Check size={15} className="good" aria-hidden />{t}</li>)}</ul></>}
      {op.cons.length > 0 && <><span className="muted small">Contra</span><ul>{op.cons.map((t) => <li key={t}><X size={15} className="bad" aria-hidden />{t}</li>)}</ul></>}
      {!op.pros.length && !op.cons.length && <ul><li><Minus size={15} aria-hidden />Contra as 30 ameaças mais comuns, o resultado é praticamente o mesmo.</li></ul>}
      {op.tips.map((t) => <p key={t.text} className="op-tip">{t.text} {t.moves && onMoves && <button type="button" className="link" onClick={() => onMoves(t.moves!)}>Trocar assim</button>}</p>)}
    </div>
  );
}

export interface Debate { i: number; op: Opinion; helper: Helper | null; keep(): void; undo(): void }
/** Compara o time com o de antes da mudança e guarda o que o Sábio acha. */
export function useDebate(): Debate | null {
  const { team, box, patchTeam, db, dex, levelCap } = useApp();
  const base = useRef({ id: team.id, slots: team.slots }), prev = useRef(team.slots), at = useRef(-1), said = useRef('');
  const [d, setD] = useState<Omit<Debate, 'keep' | 'undo'> | null>(null), [, again] = useState(0);
  const cfg = useRef<DesktopConfig | null>(null);
  useEffect(() => { void desktop?.getConfig().then((c) => { cfg.current = c; }); const off = desktop?.onConfig((c) => { cfg.current = c; }); return () => { off?.(); if (said.current) hush(); }; }, []);
  useEffect(() => {
    const settle = () => { base.current = { id: team.id, slots: team.slots }; at.current = -1; setD(null); };
    const moved = team.slots.findIndex((s, i) => !same(s, prev.current[i]));
    prev.current = team.slots;
    if (base.current.id !== team.id) { settle(); return; }
    const old = base.current.slots, diff = team.slots.flatMap((s, i) => (same(s, old[i]) ? [] : [i]));
    // montar, importar ou completar o time não é uma ideia a discutir
    if (diff.filter((i) => team.slots[i]?.pokemonId !== old[i]?.pokemonId).length > 1) { settle(); return; }
    if (!diff.length) { at.current = -1; setD(null); return; }
    if (moved >= 0) at.current = moved;
    const i = diff.includes(at.current) ? at.current : diff[diff.length - 1];
    let on = true;
    const wait = setTimeout(() => void (async () => {
      const fit = (s: Slot | null) => (s ? fighterOf({ ...s, level: 50 }) : null);
      const law = team.format ? await ruleFor(team.format) : undefined;
      const [foes, after, was] = await Promise.all([threatPanel(dex, db, law), Promise.all(team.slots.map(fit)), fit(old[i])]);
      if (!on) return;
      const op = opine(after.map((f, k) => (k === i ? was : f)), after, i, foes, db);
      setD(op && { i, op, helper: null });
      if (!op) return;
      const c = cfg.current, a = team.slots[i], b = old[i], big = a?.pokemonId !== b?.pokemonId || a?.moves.join() !== b?.moves.join();
      const line = spoken(op);
      if (c?.sage && big && line !== said.current) { said.current = line; speak(line, c); }
      const mine = box.map((x) => ({ pokemonId: x.pokemonId, form: x.form })), pool = law ? [...mine.filter((k) => law.allows(law.slugOf(k.pokemonId, k.form))), ...law.pool(dex, { limit: 60 }).filter((k) => !mine.some((m) => m.pokemonId === k.pokemonId))] : [...mine, ...dexPool(dex, db, { legendaries: false, limit: 60 }).filter((k) => !mine.some((m) => m.pokemonId === k.pokemonId))];
      const helper = await helperFor(after, i, pool, foes, db, { levelCap, rule: law, cancelled: () => !on });
      if (on && helper) setD({ i, op, helper });
    })().catch((e) => console.error(e)), 450);
    return () => { on = false; clearTimeout(wait); };
  }, [team.id, team.slots, team.format, box, db, dex, levelCap]);
  if (!d) return null;
  return {
    ...d,
    keep: () => { base.current = { id: team.id, slots: team.slots }; at.current = -1; hush(); setD(null); again((n) => n + 1); },
    undo: () => { const s = base.current.slots; hush(); patchTeam((t) => ({ ...t, slots: t.slots.map((x, k) => (k === d.i ? s[k] : x)) })); }
  };
}

export function DebatePanel({ d, slots, onSlot }: { d: Debate; slots: (Slot | null)[]; onSlot: (i: number, s: Slot) => void }) {
  const { box, go } = useApp();
  const s = slots[d.i], [cfg, setCfg] = useState<DesktopConfig | null>(null), h = d.helper;
  useEffect(() => { void desktop?.getConfig().then(setCfg); return desktop?.onConfig(setCfg); }, []);
  return (
    <section className="debate" aria-live="polite">
      <div className="block-h"><h3>Opinião do Sábio</h3><span className="muted small">{s ? `sobre ${s.name}` : 'sobre a vaga aberta'}</span><span className="spacer" />
        {cfg?.sageVoice && <button type="button" className="icon-btn" aria-label="Ouvir a opinião" title="Ouvir a opinião" onClick={() => speak(spoken(d.op), cfg)}><Volume2 size={16} /></button>}</div>
      <OpinionView op={d.op} onMoves={s ? (moves) => onSlot(d.i, { ...s, moves }) : undefined} />
      {h && <div className="op-help"><b>Quem ajudaria {s?.name} e {h.mate} ao mesmo tempo: {h.name}{box.some((b) => b.pokemonId === h.pick.pokemonId) ? ' (você tem)' : ''}</b>
        <ul>{h.text.map((t) => <li key={t}>{t}</li>)}{h.out && <li>Com o time cheio, eu tiraria {h.out}. {h.cost ? `O custo: ${h.cost}` : 'Quase nada se perde.'}</li>}</ul></div>}
      <div className="row wrap">
        <button type="button" className="btn" onClick={d.keep}>Manter a mudança</button>
        <button type="button" className="btn quiet" onClick={d.undo}><Undo2 size={16} />Voltar como era</button>
        {s && <button type="button" className="link" onClick={() => { sessionStorage.setItem('ask', `Por que não outro golpe no ${s.name}?`); go('/assistente'); }}>Discutir mais</button>}
      </div>
    </section>
  );
}
