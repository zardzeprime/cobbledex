import type { Block } from '../brain/assistant';
import { FORMATS } from '../brain/formats';
import type { Counter } from '../brain/team';
import type { Fighter } from '../brain/battle';
import type { TeamRead } from '../brain/synergy';
import { variantOf } from '../brain/builds';
import { abilityName, moveName, useApp, emptyTeam, type Slot } from '../lib';
import { loadPokemonDetail } from '../data/dataStore';
import { slotFrom } from '../App';
import { getTypeLabel } from '../data/typesChart';
import { ItemTag, MoveTag, Sprite, TypeChip } from '../ui';
import { BuildCard, EvoTree, SpawnList } from './PokemonView';
import { PlanView } from './PlanView';
import { OpinionView } from './Debate';
import { TypeMatchups } from './Matchups';

export function CounterList({ list, compact }: { list: Counter[]; compact?: boolean }) {
  const { db, settings, go, byId } = useApp();
  return (
    <ul className={`counters${compact ? ' compact' : ''}`}>{list.map((c) => (
      <li key={`${c.pick.pokemonId}${c.pick.form}`}>
        <button type="button" onClick={() => { sessionStorage.setItem('form', c.pick.form); go(`/pokemon/${byId.get(c.pick.pokemonId)?.slug}/build`); }}>
          <Sprite id={c.pick.pokemonId} slug={c.slug} isBase={c.pick.form === 'base'} size={compact ? 44 : 56} mode="art" />
          <span className="c-body"><b>{c.name}</b>
            <small>{c.move ? <>{moveName(db, c.move, settings.lang)}: {Math.round(c.min)}–{Math.round(c.max)}%, {c.ko}</> : 'sem golpe de dano útil'}</small>
            {!compact && <small>{c.faster ? 'age primeiro' : c.faster === false ? 'age depois' : 'mesma Speed'} · leva até {Math.round(c.takes)}% do golpe mais forte dele</small>}</span>
          <em className={c.score >= 55 ? 'good' : c.score >= 40 ? '' : 'bad'}>{c.score >= 75 ? 'Ótimo' : c.score >= 55 ? 'Bom' : c.score >= 40 ? 'Parelho' : 'Arriscado'}</em>
        </button>
      </li>
    ))}</ul>
  );
}

/** Por que cada um está no time e quem combina com quem. */
export function TeamReadView({ team, read, short }: { team: Fighter[]; read: TeamRead; short?: boolean }) {
  if (read.members.length !== team.length) return null;
  const pic = (f: Fighter, size: number) => <Sprite id={f.id} slug={f.slug} size={size} name={f.name} mode="art" />;
  return (
    <div className="readteam">
      {!short && <ul className="why">{team.map((f, i) => <li key={f.slug}>{pic(f, 48)}<div><b>{f.name}</b><small>{read.members[i].role}</small>{read.members[i].why.map((w) => <p key={w}>{w}</p>)}</div></li>)}</ul>}
      {read.combos.length > 0 && <div><h3>Combinações</h3><ul className="combos">{read.combos.map((c) => <li key={`${c.a}${c.b}${c.title}`}><span className="pair">{pic(team[c.a], 40)}{pic(team[c.b], 40)}</span><div><b>{c.title}</b><p>{c.text}</p></div></li>)}</ul></div>}
      {read.weak.length > 0 && <div><h3>Cuidado com</h3><ul className="weaks">{read.weak.map((w) => <li key={w.type}><TypeChip type={w.type} small /><div><b>{w.weak} de {team.length} são fracos</b><p>{w.text}</p></div></li>)}</ul></div>}
      {!short && read.missing.length > 0 && <div><h3>O que falta</h3><ul className="notes">{read.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}
    </div>
  );
}

export function BlockView({ b }: { b: Block }) {
  const { db, settings, go, team, teams, setTeams, patchTeam, toast, sendToCalc } = useApp();
  switch (b.t) {
    case 'text': return <p className="say">{b.text}</p>;
    case 'build': {
      const v = variantOf(b.pokemon, b.form);
      return <div className="stack">{b.builds.slice(0, 2).map((x, i) => <BuildCard key={i} b={x} p={b.pokemon} v={v} idx={i} main={i === 0} />)}<button type="button" className="link" onClick={() => { sessionStorage.setItem('form', b.form); go(`/pokemon/${b.pokemon.slug}/build`); }}>Abrir a ficha de {b.pokemon.name}</button></div>;
    }
    case 'counters': return <div className="block"><div className="block-h"><Sprite id={b.id} size={40} mode="art" /><h3>Contra {b.target}</h3><small className="muted">{b.from === 'box' ? 'da sua Box' : 'de toda a Pokédex'}</small></div><CounterList list={b.list} /></div>;
    case 'team': {
      const use = async () => {
        const slots: (Slot | null)[] = [];
        for (const m of b.plan.members) { const p = await loadPokemonDetail(m.pick.pokemonId); if (p) slots.push(slotFrom(p, m.pick.form, m.build)); }
        while (slots.length < 6) slots.push(null);
        const lead = b.carry ? { style: 'carry' as const, carry: b.carry } : {};
        if (team.slots.some(Boolean)) { const t = { ...emptyTeam(b.format ? `Time ${FORMATS[b.format].label}` : b.mono ? `Monotype ${getTypeLabel(b.mono)}` : b.from === 'box' ? 'Time da minha Box' : 'Time sugerido'), slots, mono: b.mono, format: b.format, ...lead }; setTeams([...teams, t], t.id); } else patchTeam((t) => ({ ...t, slots, mono: b.mono, format: b.format, ...lead }));
        toast('Time salvo');
        go('/time');
      };
      return (
        <div className="block"><div className="block-h"><h3>{b.from === 'box' ? 'Time com a sua Box' : 'Time sugerido'}{b.format ? ` em ${FORMATS[b.format].label}` : ''}</h3><small className="muted">responde a {b.plan.covered} de {b.plan.total} ameaças comuns</small><span className="spacer" /><button type="button" className="btn primary small" onClick={() => void use()}>Usar este time</button></div>
          <ul className="planlist">{b.plan.members.map((m, i) => <li key={m.fighter.slug}><Sprite id={m.pick.pokemonId} slug={m.fighter.slug} isBase={m.pick.form === 'base'} size={56} /><div><b>{m.fighter.name}</b><small>{m.build.title}</small>{b.plan.read.members[i].why[0] && <p className="small why1">{b.plan.read.members[i].why[0]}</p>}<div className="row wrap"><ItemTag name={m.build.item} why={m.build.itemWhy} /><span className="muted small">{abilityName(db, m.build.ability, settings.lang)} · {m.build.nature}</span></div><p className="small">{m.build.moves.map((x) => moveName(db, x, settings.lang)).join(', ')}</p></div></li>)}</ul>
          {b.game && <PlanView short team={b.plan.members.map((m) => m.fighter)} g={b.game} />}
          <TeamReadView short team={b.plan.members.map((m) => m.fighter)} read={b.plan.read} />
          {b.plan.notes.length > 0 && <ul className="notes">{b.plan.notes.map((n) => <li key={n}>{n}</li>)}</ul>}</div>
      );
    }
    case 'partners': return <div className="block"><h3>Combinam com {b.target}</h3><ul className="planlist">{b.list.map((m) => <li key={m.fighter.slug}><Sprite id={m.pick.pokemonId} slug={m.fighter.slug} size={56} mode="art" /><div><b>{m.fighter.name}</b><small>{m.build.item} · {abilityName(db, m.build.ability, settings.lang)}</small>{m.why.map((w) => <p key={w} className="small">{w}</p>)}</div></li>)}</ul></div>;
    case 'spawn': return <div className="block"><h3>Onde achar {b.pokemon.name}</h3><SpawnList p={b.pokemon} limit={6} /><button type="button" className="link" onClick={() => go(`/pokemon/${b.pokemon.slug}/onde`)}>Ver tudo: drops, captura e montaria</button></div>;
    case 'evo': return <div className="block"><h3>Evolução de {b.pokemon.name}</h3><EvoTree p={b.pokemon} /></div>;
    case 'weak': return <div className="block"><div className="block-h">{b.id > 0 && <Sprite id={b.id} size={48} mode="art" />}<h3>{b.name}</h3><span className="types">{b.types.map((t) => <TypeChip key={t} type={t} small />)}</span></div><TypeMatchups types={b.types} abilities={b.ability ? [b.ability] : []} /></div>;
    case 'debate':
      return (
        <div className="debate"><div className="block-h"><Sprite id={b.id} slug={b.slug} size={56} name={b.name} mode="art" /><h3>{b.name}</h3></div>
          <div className="row wrap">{b.out.map((m) => <span key={m} className="row"><span className="muted small">Sai</span><MoveTag id={m} /></span>)}{b.into.map((m) => <span key={m} className="row"><span className="muted small">Entra</span><MoveTag id={m} /></span>)}</div>
          <OpinionView op={b.op} /></div>
      );
    case 'duel': {
      const { a, b: z, r } = b;
      return <div className="block"><div className="versus"><Sprite id={a.id} slug={a.slug} size={72} mode="art" /><div><h3>{r.score >= 55 ? `${a.name} ganha` : r.score >= 45 ? 'Briga parelha' : `${z.name} ganha`}</h3><small className="muted">{r.faster === null ? 'mesma Speed' : `${r.faster ? a.name : z.name} age primeiro`}</small></div><Sprite id={z.id} slug={z.slug} size={72} mode="art" /></div>
        <ul className="hits">{([[a, r.mine], [z, r.theirs]] as const).map(([f, h]) => h && <li key={f.slug}><span className="small"><b>{f.name}</b></span><MoveTag id={h.move} extra={<span />} /><b>{Math.round(h.min)}–{Math.round(h.max)}%</b><small>{h.ko}</small></li>)}</ul>
        <button type="button" className="link" onClick={() => { sendToCalc(a, 'a'); sendToCalc(z, 'b'); }}>Ajustar na calculadora</button></div>;
    }
    case 'list': return <div className="block"><h3>{b.title}</h3><ul className="plist">{b.list.map(({ p, note }) => <li key={p.id}><button type="button" onClick={() => go(`/pokemon/${p.slug}`)}><Sprite id={p.id} size={48} mode="art" /><span><b>{p.name}</b><small>{note}</small></span></button></li>)}</ul></div>;
    case 'info': return <div className="block info"><div className="block-h">{b.itemSlug && <img src={`/sprites/items/${b.itemSlug}.png`} alt="" width={32} height={32} onError={(e) => { e.currentTarget.style.display = 'none'; }} />}<h3>{b.title}</h3>{b.type && <TypeChip type={b.type} small />}<small className="muted">{b.tag}</small></div><p>{b.text}</p></div>;
  }
}
