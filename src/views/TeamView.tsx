import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ClipboardPaste, Copy, Plus, Swords, Trash2, Wand2, X } from 'lucide-react';
import { loadPokemonDetail } from '../data/dataStore';
import { ALL_TYPES, computeDefenseMatchups, getTypeLabel } from '../data/typesChart';
import { resolveHeldItem } from '../data/itemsCatalog';
import { duel, type Fighter } from '../brain/battle';
import { buildTeam, dexPool, monoPool, threatPanel, type Pick } from '../brain/team';
import { buildCarryTeam, type CarryChoice } from '../brain/plan';
import { PlanView, usePlan } from './PlanView';
import { readTeam } from '../brain/synergy';
import type { PokemonType } from '../types/pokemon';
import { getBuilds, variantOf } from '../brain/builds';
import { emptyTeam, useApp, type Slot } from '../lib';
import { slotFrom } from '../App';
import { fighterOf } from './fighter';
import { isCobblemon } from '../data/game';
import { DebatePanel, useDebate } from './Debate';
import { FormatCheck, FormatPick, useIssues, useRule } from './Format';
import { FORMATS, ruleFor, type Rule } from '../brain/formats';
import { Empty, ItemTag, Modal, MoveTag, NumberField, PokemonPicker, Seg, Sprite, TypeChip } from '../ui';
import { TeamReadView } from './Blocks';
import { SetEditor, ZERO, useDetail } from './SlotEditor';
import { exportTeam, importTeam } from './team-io';

export { fighterOf };

export default function TeamView() {
  const { box, setBox, addToBox, addToTeam, team, teams, setTeams, patchTeam, db, dex, levelCap, go, toast, sendToCalc } = useApp();
  const [picking, setPicking] = useState<'box' | 'carry' | number | null>(null);
  const [others, setOthers] = useState<{ team: string; from: 'box' | 'dex'; list: CarryChoice[] } | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const [io, setIo] = useState<'in' | 'out' | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const [del, setDel] = useState(false);
  const debate = useDebate();
  const rule = useRule(team.format), issues = useIssues(team.slots, rule);
  const cancel = useRef(false);
  useEffect(() => () => { cancel.current = true; }, []);

  const setSlot = (i: number, s: Slot | null) => patchTeam((t) => ({ ...t, slots: t.slots.map((x, k) => (k === i ? s : x)) }));
  const put = async (i: number, id: number, form: string) => {
    const p = await loadPokemonDetail(id);
    if (p) setSlot(i, slotFrom(p, form, getBuilds(p, variantOf(p, form), db, { levelCap, rule: rule?.allows(rule.slugOf(id, form)) ? rule : undefined })[0], team.format === 'lc' ? 5 : box.find((b) => b.pokemonId === id && b.form === form)?.level));
  };
  /** refaz só o que a regra proíbe no set de cada um */
  const fixSets = async () => {
    if (!rule) return;
    const wrong = new Set(issues.filter((x) => x.kind === 'set').map((x) => x.i)), next = [...team.slots];
    for (const i of wrong) {
      const s = next[i], p = s && (await loadPokemonDetail(s.pokemonId)), b = p && getBuilds(p, variantOf(p, s!.variantKey), db, { levelCap, rule })[0], k = s ? rule.slugOf(s.pokemonId, s.variantKey) : '';
      if (!s || !b) continue;
      const keep = s.moves.filter((m) => m && !rule.moveOut(k, m)), more = [...b.moves, ...b.altMoves].filter((m) => !keep.includes(m)), item = resolveHeldItem(s.itemId).enName, must = rule.db.need[k];
      next[i] = { ...s, moves: [...keep, ...more].slice(0, 4), itemId: !s.itemId || rule.itemOut(item) || (must && !must.includes(item)) ? b.item : s.itemId, abilityId: rule.abilityOut(s.abilityId) ? b.ability : s.abilityId };
    }
    patchTeam((t) => ({ ...t, slots: next }));
  };
  const build = async (from: 'box' | 'dex', complete = false, around?: { pokemonId: number; form: string }) => {
    cancel.current = false;
    setNotes([]);
    setOthers(null);
    if (team.format === 'monotype' && !team.mono) { toast('Neste formato o time divide um tipo. Escolha qual em "Tipo".'); return; }
    const byHand = around || team.carry;
    setBusy('Simulando duelos…');
    try {
      const mono = team.mono, format = team.format, law: Rule | undefined = format ? await ruleFor(format) : undefined;
      const level = (id: number, form: string) => (format === 'lc' ? 5 : box.find((b) => b.pokemonId === id && b.form === form)?.level);
      const pool = from === 'box' ? box.map((b) => ({ pokemonId: b.pokemonId, form: b.form })).filter((b) => !law || law.allows(law.slugOf(b.pokemonId, b.form))) : law ? law.pool(dex, { type: mono, limit: mono ? 120 : 70 }) : mono ? await monoPool(mono, dex, db, { legendaries: false }) : dexPool(dex, db, { legendaries: false });
      if (team.style === 'carry' && !complete) {
        // suporte bom costuma ter tier baixo, então aqui entra todo mundo
        const wide = from === 'box' ? pool : law ? law.pool(dex, { type: mono, limit: 999 }) : mono ? await monoPool(mono, dex, db, { legendaries: false, limit: 999 }) : dexPool(dex, db, { legendaries: false, limit: 999 });
        const r = await buildCarryTeam(wide, dex, db, { carry: byHand, mono, rule: law, levelCap, onProgress: setBusy, cancelled: () => cancel.current });
        if (!r) { if (!cancel.current) toast(from === 'box' ? 'Sua Box não tem ninguém que carregue o time nessa regra' : 'Não achei um carregador para essa regra'); return; }
        const slots: (Slot | null)[] = [];
        for (const m of r.plan.members) { const p = await loadPokemonDetail(m.pick.pokemonId); if (p) slots.push(slotFrom(p, m.pick.form, m.build, level(p.id, m.pick.form))); }
        while (slots.length < 6) slots.push(null);
        const extra = { slots, mono, format, style: 'carry' as const, carry: r.carry.pick };
        const t = { ...emptyTeam(`${r.carry.name} carrega`), ...extra };
        // trocar de carregador atualiza o time que acabou de ser sugerido, sem encher a lista
        const fresh = !team.slots.some(Boolean) || !!around;
        if (fresh) patchTeam((x) => ({ ...x, ...extra, name: around || x.name === 'Time principal' ? t.name : x.name })); else setTeams([...teams, t], t.id);
        setOthers({ team: fresh ? team.id : t.id, from, list: r.others });
        toast(`Time montado em volta de ${r.carry.name}`);
        return;
      }
      // completar: quem já está no time fica exatamente como a pessoa montou
      const kept = complete ? team.slots.filter((s): s is Slot => !!s) : [];
      const locked: Pick[] = kept.map((s) => ({ pokemonId: s.pokemonId, form: s.variantKey, set: { title: '', source: 'auto', ability: s.abilityId, item: s.itemId ? resolveHeldItem(s.itemId).enName : '', itemAlt: [], itemWhy: '', nature: s.nature || 'Hardy', evs: s.evs || ZERO, tera: s.tera || null, moves: s.moves.filter(Boolean), altMoves: [], plan: '' } }));
      const plan = await buildTeam(pool, locked, dex, db, { levelCap, mono, rule: law, onProgress: (n) => setBusy(`Simulando duelos contra ameaças comuns… ${n}%`), cancelled: () => cancel.current });
      const slots: (Slot | null)[] = [];
      for (const m of plan.members) { if (m.pick.set) continue; const p = await loadPokemonDetail(m.pick.pokemonId); if (p) slots.push(slotFrom(p, m.pick.form, m.build, level(p.id, m.pick.form))); }
      if (!slots.length) { toast(law && from === 'box' ? `Ninguém da sua Box pode jogar ${law.label}` : mono ? `Não achei ${from === 'box' ? 'na sua Box ' : ''}mais ninguém do tipo ${getTypeLabel(mono)}` : 'Não achei mais ninguém para o time'); return; }
      if (complete) {
        patchTeam((t) => ({ ...t, slots: t.slots.map((s) => s || slots.shift() || null) }));
        setNotes(plan.notes.filter((n) => !plan.read.missing.includes(n)));
        toast('Time completo');
        return;
      }
      while (slots.length < 6) slots.push(null);
      // nunca apaga um time montado: se já existe algo, cria outro
      if (team.slots.some(Boolean)) { const t = { ...emptyTeam([law && `Time ${law.label}`, mono && `Monotype ${getTypeLabel(mono)}`].filter(Boolean).join(' ') || (from === 'box' ? 'Time da minha Box' : 'Time sugerido')), slots, mono, format }; setTeams([...teams, t], t.id); }
      else patchTeam((t) => ({ ...t, slots }));
      setNotes(plan.notes.filter((n) => !plan.read.missing.includes(n)));
      toast('Time montado');
    } finally { setBusy(''); }
  };
  const openOut = async () => { setText(await exportTeam(team.slots, db)); setIo('out'); };
  const doImport = async () => {
    const r = await importTeam(text, dex, db);
    if (!r.slots.length) { toast('Não achei nenhum Pokémon nesse texto'); return; }
    const slots = [...r.slots, null, null, null, null, null, null].slice(0, 6);
    if (team.slots.some(Boolean)) { const t = { ...emptyTeam('Time importado'), slots, format: team.format }; setTeams([...teams, t], t.id); } else patchTeam((t) => ({ ...t, slots }));
    setIo(null);
    toast(r.unknown.length ? `Importado. Não reconheci: ${r.unknown.slice(0, 3).join(', ')}` : 'Time importado');
  };
  const filled = team.slots.filter(Boolean).length;
  const editing = edit !== null ? team.slots[edit] : null;

  return (
    <section className="page">
      <div className="block">
        <div className="block-h"><h1>Minha Box</h1><span className="muted">{box.length ? `${box.length} Pokémon` : ''}</span><span className="spacer" />
          <button type="button" className="btn" onClick={() => setPicking('box')}><Plus size={16} />Adicionar</button>
          <button type="button" className="btn primary" disabled={!box.length || !!busy} onClick={() => void build('box')}><Wand2 size={16} />Montar time com a Box</button></div>
        {box.length ? (
          <ul className="boxgrid">{box.map((b) => <BoxCell key={b.uid} id={b.pokemonId} form={b.form} level={b.level} inTeam={team.slots.some((s) => s?.pokemonId === b.pokemonId)}
            onAdd={() => void addToTeam(b.pokemonId, b.form)} onRemove={() => setBox((l) => l.filter((x) => x.uid !== b.uid))} />)}</ul>
        ) : (
          <Empty title="Coloque aqui os Pokémon que você tem">Com a Box preenchida, o app monta o time mais forte possível só com os seus. <button type="button" className="link" disabled={!!busy} onClick={() => void build('dex')}>Ou ver um time com qualquer Pokémon</button></Empty>
        )}
        {busy && <p className="busy" role="status">{busy}</p>}
      </div>

      <div className="block">
        <div className="block-h teambar">
          {teams.length > 1
            ? <select aria-label="Time ativo" value={team.id} onChange={(e) => { setTeams(teams, e.target.value); setNotes([]); }}>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select> : null}
          <input className="teamname" aria-label="Nome do time" value={team.name} maxLength={40} onChange={(e) => patchTeam((t) => ({ ...t, name: e.target.value }))} />
          {isCobblemon && <FormatPick value={team.format} onChange={(format) => patchTeam((t) => ({ ...t, format }))} />}
          <label className="monopick"><span>Tipo</span><select aria-label="Tipo do time" value={team.mono || ''} onChange={(e) => patchTeam((t) => ({ ...t, mono: (e.target.value || undefined) as PokemonType | undefined }))}><option value="">Livre</option>{ALL_TYPES.map((t) => <option key={t} value={t}>Monotype {getTypeLabel(t)}</option>)}</select></label>
          <label className="monopick"><span>Estilo</span><select aria-label="Estilo do time" value={team.style || ''} onChange={(e) => patchTeam((t) => ({ ...t, style: e.target.value === 'carry' ? 'carry' : undefined, carry: undefined }))}><option value="">Equilibrado</option><option value="carry">Hypercarry</option></select></label>
          {team.style === 'carry' && <span className="carrypick"><button type="button" className="btn" onClick={() => setPicking('carry')}>Carregador: {team.carry ? dex.find((p) => p.id === team.carry!.pokemonId)?.name : 'o melhor'}</button>{team.carry && <button type="button" className="icon-btn" aria-label="Escolher o melhor automaticamente" title="Escolher o melhor automaticamente" onClick={() => patchTeam((t) => ({ ...t, carry: undefined }))}><X size={16} /></button>}</span>}
          <span className="spacer" />
          <button type="button" className="btn quiet" onClick={() => { const t = emptyTeam(`Time ${teams.length + 1}`); setTeams([...teams, t], t.id); setNotes([]); }}><Plus size={16} />Novo</button>
          <button type="button" className="btn quiet" onClick={() => { setText(''); setIo('in'); }}><ClipboardPaste size={16} />Importar</button>
          <button type="button" className="btn quiet" disabled={!team.slots.some(Boolean)} onClick={() => void openOut()}><Copy size={16} />Exportar</button>
          <button type="button" className="btn quiet" aria-label="Apagar time" title="Apagar time" onClick={() => setDel(true)}><Trash2 size={16} /></button>
        </div>
        {rule && <FormatCheck rule={rule} issues={issues} filled={filled} onDrop={() => patchTeam((t) => ({ ...t, slots: t.slots.map((s, i) => (issues.some((x) => x.kind === 'mon' && x.i === i) ? null : s)) }))} onFix={() => void fixSets()} />}
        <div className="slots">
          {team.slots.map((s, i) => s ? (
            <article key={s.uid} className={`slot${issues.some((x) => x.i === i) ? ' barred' : ''}`} style={{ ['--t' as string]: `var(--t-${dex.find((p) => p.id === s.pokemonId)?.types[0]})` }}>
              <button type="button" className="slot-main" onClick={() => setEdit(i)} aria-label={`Editar ${s.name}`}>
                <SlotSprite s={s} size={84} /><b>{s.name}</b>{(s.level || rule || s.variantKey !== 'base') && <small>{[dex.find((p) => p.id === s.pokemonId)?.formList?.find(([k]) => k === s.variantKey)?.[1], s.level && `Nv. ${s.level}`, rule?.tier(rule.slugOf(s.pokemonId, s.variantKey))].filter(Boolean).join(' · ')}</small>}
              </button>
              <div className="slot-item">{s.itemId ? <ItemTag name={s.itemId} /> : <span className="ghost">Sem item</span>}</div>
              <div className="slot-moves">{s.moves.map((m, k) => (m ? <MoveTag key={k} id={m} /> : null))}</div>
              <div className="slot-act">
                <button type="button" className="icon-btn" title="Abrir na calculadora" aria-label={`${s.name} na calculadora`} onClick={() => void fighterOf(s).then((f) => f && sendToCalc(f, 'a'))}><Swords size={16} /></button>
                <button type="button" className="icon-btn" title="Tirar do time" aria-label={`Tirar ${s.name}`} onClick={() => setSlot(i, null)}><X size={16} /></button>
              </div>
            </article>
          ) : <button key={i} type="button" className="slot add" onClick={() => setPicking(i)}><Plus size={22} /><span>Adicionar</span></button>)}
        </div>
        {debate && edit === null && <DebatePanel d={debate} slots={team.slots} onSlot={setSlot} />}
        <div className="row wrap teamgo">
          {filled > 0 && filled < 6 && box.length > 0 && <button type="button" className="btn" disabled={!!busy} onClick={() => void build('box', true)}><Wand2 size={16} />Completar com a Box</button>}
          {filled > 0 && filled < 6 && <button type="button" className="btn" disabled={!!busy} onClick={() => void build('dex', true)}><Wand2 size={16} />Completar com qualquer um</button>}
          {(!filled || team.style === 'carry' || team.format) && <button type="button" className="btn" disabled={!!busy} onClick={() => void build('dex')}><Wand2 size={16} />{team.style === 'carry' ? 'Montar com qualquer Pokémon' : team.format ? `Sugerir time de ${FORMATS[team.format].label}${team.mono ? ` ${getTypeLabel(team.mono)}` : ''}` : team.mono ? `Sugerir monotype ${getTypeLabel(team.mono)}` : 'Sugerir um time'}</button>}
        </div>
        {others?.team === team.id && others.list.length > 0 && <div className="row wrap teamgo"><span className="muted small">Também carregam bem:</span>{others.list.map((c) => <button key={c.slug} type="button" className="chip" disabled={!!busy} title={`Vence ${c.wins} ameaças com a preparação dele`} onClick={() => void build(others.from, false, c.pick)}>{c.name}</button>)}</div>}
        {notes.length > 0 && <ul className="notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      </div>
      {filled > 0 && <Analysis slots={team.slots} mono={team.mono} rule={rule} carry={team.carry?.pokemonId} />}

      {picking === 'box' && <PokemonPicker title="Quais Pokémon você tem?" keepOpen chosen={new Set(box.map((b) => b.pokemonId))} onClose={() => setPicking(null)} onPick={(id, form) => { const n = dex.find((p) => p.id === id)?.name; toast(addToBox(id, form) ? `${n} foi para a Box` : `${n} já está na Box`); }} />}
      {picking === 'carry' && <PokemonPicker title="Quem vai carregar o time?" rule={rule} only={team.mono} chosen={new Set(box.map((b) => b.pokemonId))} onClose={() => setPicking(null)} onPick={(pokemonId, form) => patchTeam((t) => ({ ...t, carry: { pokemonId, form } }))} />}
      {typeof picking === 'number' && <PokemonPicker title={team.mono ? `Adicionar ao monotype ${getTypeLabel(team.mono)}` : rule ? `Adicionar ao time de ${rule.label}` : 'Adicionar ao time'} rule={rule} only={team.mono} chosen={new Set(box.map((b) => b.pokemonId))} onClose={() => setPicking(null)} onPick={(id, form) => void put(picking, id, form)} />}
      {editing && edit !== null && (
        <Modal title="Editar" wide onClose={() => setEdit(null)}>
          <SlotForm s={editing} onChange={(s) => setSlot(edit, s)} note={debate?.i === edit && <DebatePanel d={debate} slots={team.slots} onSlot={setSlot} />} />
          <div className="row end"><button type="button" className="btn quiet" onClick={() => go(`/pokemon/${editing.slug}`)}>Ver ficha</button><button type="button" className="btn primary" onClick={() => setEdit(null)}>Pronto</button></div>
        </Modal>
      )}
      {io && (
        <Modal title={io === 'in' ? 'Importar do Pokémon Showdown' : 'Exportar para o Pokémon Showdown'} onClose={() => setIo(null)}>
          <textarea className="io" rows={14} value={text} readOnly={io === 'out'} spellCheck={false} aria-label="Time em texto" placeholder={'Garchomp @ Life Orb\nAbility: Rough Skin\n…'} onChange={(e) => setText(e.target.value)} onFocus={(e) => io === 'out' && e.target.select()} />
          <div className="row end">{io === 'in' ? <button type="button" className="btn primary" disabled={!text.trim()} onClick={() => void doImport()}>Importar</button> : <button type="button" className="btn primary" onClick={() => void navigator.clipboard.writeText(text).then(() => toast('Time copiado'), () => toast('Selecione e copie com Ctrl+C'))}>Copiar</button>}</div>
        </Modal>
      )}
      {del && (
        <Modal title={`Apagar “${team.name}”?`} onClose={() => setDel(false)}>
          <p>Isso não mexe na sua Box. O time não pode ser recuperado depois.</p>
          <div className="row end"><button type="button" className="btn quiet" onClick={() => setDel(false)}>Cancelar</button><button type="button" className="btn danger" onClick={() => { const rest = teams.filter((t) => t.id !== team.id); const next = rest.length ? rest : [emptyTeam()]; setTeams(next, next[0].id); setDel(false); }}>Apagar time</button></div>
        </Modal>
      )}
    </section>
  );
}

function SlotSprite({ s, size }: { s: Slot; size: number }) {
  const p = useDetail(s.pokemonId);
  const v = p && variantOf(p, s.variantKey);
  return <Sprite id={s.pokemonId} slug={v?.showdownSlug} isBase={s.variantKey === 'base'} shiny={s.shiny} size={size} name={s.name} />;
}

function BoxCell({ id, form, level, inTeam, onAdd, onRemove }: { id: number; form: string; level?: number; inTeam: boolean; onAdd: () => void; onRemove: () => void }) {
  const { byId, go, setBox } = useApp();
  const [lv, setLv] = useState(false);
  const p = byId.get(id);
  const label = form === 'base' ? '' : p?.formList?.find(([i]) => i === form)?.[1];
  const d = useDetail(form === 'base' ? undefined : id);
  if (!p) return null;
  return (
    <li className={`boxcell${inTeam ? ' in' : ''}`}>
      <button type="button" className="boxcell-main" title={inTeam ? 'Já está no time' : 'Pôr no time'} onClick={onAdd}>
        <Sprite id={id} slug={d ? variantOf(d, form).showdownSlug : undefined} isBase={form === 'base'} size={60} /><b>{p.name}</b><small>{[label, level && `Nv. ${level}`].filter(Boolean).join(' · ') || ' '}</small>
      </button>
      <div className="boxcell-act">
        <button type="button" className="link" onClick={() => setLv(true)}>nível</button>
        <button type="button" className="link" onClick={() => go(`/pokemon/${p.slug}`)}>ficha</button>
        <button type="button" className="icon-btn" aria-label={`Tirar ${p.name} da Box`} title="Tirar da Box" onClick={onRemove}><X size={14} /></button>
      </div>
      {lv && <Modal title={`Nível do seu ${p.name}`} onClose={() => setLv(false)}><NumberField label="Nível" value={level || 50} min={1} max={100} onChange={(n) => setBox((l) => l.map((b) => (b.pokemonId === id && b.form === form ? { ...b, level: n } : b)))} /></Modal>}
    </li>
  );
}

function SlotForm({ s, onChange, note }: { s: Slot; onChange: (s: Slot) => void; note?: ReactNode }) {
  const p = useDetail(s.pokemonId);
  if (!p) return <div className="boot small">Carregando…</div>;
  return (
    <>
      <label className="check"><input type="checkbox" checked={!!s.shiny} onChange={(e) => onChange({ ...s, shiny: e.target.checked })} />Shiny</label>
      <SetEditor note={note} p={p} set={{ variantKey: s.variantKey, abilityId: s.abilityId, itemId: s.itemId, nature: s.nature || 'Hardy', evs: s.evs || ZERO, tera: s.tera || null, moves: s.moves, level: s.level || 50 }}
        onChange={(x) => onChange({ ...s, ...x })} />
    </>
  );
}

function Analysis({ slots, mono, rule, carry }: { slots: (Slot | null)[]; mono?: PokemonType; rule: Rule | null; carry?: number }) {
  const { dex, db, sendToCalc } = useApp();
  const [f, setF] = useState<Fighter[]>([]);
  const [foes, setFoes] = useState<Fighter[]>([]);
  const [tab, setTab] = useState<'game' | 'plan' | 'types' | 'threats'>('game');
  const lead = f.findIndex((x) => x.id === carry);
  const gp = usePlan(f, lead < 0 ? undefined : lead, rule || undefined);
  const read = useMemo(() => readTeam(f, db), [f, db]);
  const out = mono ? f.filter((x) => !x.types.includes(mono)) : [];
  useEffect(() => { let on = true; Promise.all(slots.filter(Boolean).map((s) => fighterOf({ ...(s as Slot), level: 50 }))).then((x) => on && setF(x.filter(Boolean) as Fighter[])); return () => { on = false; }; }, [slots]);
  useEffect(() => { if (tab === 'threats') threatPanel(dex, db, rule || undefined).then(setFoes); }, [tab, dex, db, rule]);
  const mults = useMemo(() => f.map((x) => computeDefenseMatchups(x.types, x.ability).multipliers), [f]);
  const rows = useMemo(() => ALL_TYPES.map((t) => { const x = mults.map((m) => m[t]); return { t, x, weak: x.filter((n) => n > 1).length, res: x.filter((n) => n < 1).length }; }).sort((a, b) => b.weak - b.res - (a.weak - a.res)), [mults]);
  const vs = useMemo(() => (foes.length ? foes.map((foe) => { const r = f.map((m) => ({ m, d: duel(m, foe, db) })).sort((a, b) => b.d.score - a.d.score)[0]; return { foe, r }; }).sort((a, b) => (a.r?.d.score || 0) - (b.r?.d.score || 0)) : []), [foes, f, db]);
  const fmt = (n: number) => (n === 0 ? '0' : n === 0.5 ? '½' : n === 0.25 ? '¼' : n === 1 ? '' : `${n}×`);
  return (
    <div className="block">
      <div className="block-h"><h2>Análise</h2><span className="spacer" /><Seg label="Análise" value={tab} onChange={setTab} options={[['game', 'Plano de jogo'], ['plan', 'Papel de cada um'], ['types', 'Defesa por tipo'], ['threats', 'Contra ameaças']]} /></div>
      {out.length > 0 && <p className="bad small">{out.map((x) => x.name).join(', ')} {out.length > 1 ? 'não são' : 'não é'} do tipo {getTypeLabel(mono!)}.</p>}
      {tab === 'game' ? <PlanView team={f} g={gp} /> : tab === 'plan' ? <TeamReadView team={f} read={read} /> : tab === 'types' ? (
        <div className="table-wrap"><table className="cover">
          <thead><tr><th>Ataque</th>{f.map((m, i) => <th key={i}><Sprite id={m.id} slug={m.slug} isBase={m.slug === dex.find((p) => p.id === m.id)?.slug} size={32} name={m.name} mode="art" /></th>)}<th>Resumo</th></tr></thead>
          <tbody>{rows.map(({ t, x, weak, res }) => (
            <tr key={t}><td><TypeChip type={t} small /></td>{x.map((n, i) => <td key={i} className={n > 1 ? 'bad' : n < 1 ? 'good' : ''}>{fmt(n)}</td>)}
              <td className={weak > res ? 'bad' : 'muted'}>{weak > res ? `${weak} fracos, ${res} resistem` : weak ? 'equilibrado' : 'tranquilo'}</td></tr>
          ))}</tbody></table></div>
      ) : (
        <><p className="muted small">Seu melhor nome contra cada {rule ? `um dos mais usados em ${rule.label}` : 'ameaça comum'}, no mano a mano, nível 50.</p>
          <ul className="threats">{vs.map(({ foe, r }) => r && (
            <li key={foe.slug}><button type="button" onClick={() => { sendToCalc(r.m, 'a'); sendToCalc(foe, 'b'); }} title="Abrir esse duelo na calculadora">
              <Sprite id={foe.id} size={40} mode="art" /><span><b>{foe.name}</b><small>{r.d.score >= 50 ? `use ${r.m.name}` : `o menos pior é ${r.m.name}`}</small></span><em className={r.d.score >= 55 ? 'good' : r.d.score >= 40 ? '' : 'bad'}>{r.d.verdict}</em></button></li>
          ))}</ul></>
      )}
    </div>
  );
}
