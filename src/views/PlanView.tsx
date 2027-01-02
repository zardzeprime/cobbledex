import { useEffect, useState } from 'react';
import { analyzePlan, type GamePlan } from '../brain/plan';
import { threatPanel } from '../brain/team';
import type { Rule } from '../brain/formats';
import type { Fighter } from '../brain/battle';
import { useApp } from '../lib';
import { Sprite } from '../ui';

/** Calcula o plano fora da renderização: são centenas de contas de dano. */
export function usePlan(team: Fighter[], carry?: number, rule?: Rule): GamePlan | null {
  const { dex, db } = useApp();
  const [g, setG] = useState<GamePlan | null>(null);
  useEffect(() => {
    let on = true;
    setG(null);
    if (!team.length) return;
    void threatPanel(dex, db, rule).then((foes) => setTimeout(() => { if (on) setG(analyzePlan(team, foes, db, carry)); }, 0));
    return () => { on = false; };
  }, [team, carry, dex, db, rule]);
  return g;
}

export function PlanView({ team, g, short }: { team: Fighter[]; g: GamePlan | null; short?: boolean }) {
  if (!g || !team[g.carry]) return <p className="muted">Calculando dano contra as ameaças…</p>;
  const c = team[g.carry], n = g.total, end = g.stages[g.stages.length - 1], start = g.stages[0];
  const pic = (f: Fighter, size: number) => <Sprite id={f.id} slug={f.slug} size={size} name={f.name} mode="art" />;
  return (
    <div className="readteam plan">
      <div className="plan-h">{pic(c, 72)}<div><h3>{c.name} carrega o time</h3>
        <p>{g.stages.length > 1 ? `Sozinho, vence ${start.wins} de ${n} ameaças no mano a mano. Com tudo pronto, ${end.wins}.` : `Vence ${start.wins} de ${n} ameaças no mano a mano. O time não tem golpe ou habilidade que aumente o poder dele.`}{g.turns > 0 ? ` Preparar custa ${g.turns} ${g.turns > 1 ? 'turnos' : 'turno'}, fora as trocas.` : ''}</p></div></div>
      {g.stages.length > 1 && <div className="table-wrap"><table className="stages"><thead><tr><th>O que ajuda</th><th>Derruba em 1 golpe</th><th>Vence o duelo</th></tr></thead>
        <tbody>{g.stages.map((s, i) => { const d = (a: number, b: number) => (i && a !== b ? <em className={a > b ? 'good' : 'bad'}>{a > b ? '+' : '−'}{Math.abs(a - b)}</em> : null); return (
          <tr key={s.label}><td>{i ? '+ ' : ''}{s.label}{i > 0 && <small className="muted">{s.by}</small>}</td><td><b>{s.ohko}</b> de {n} {d(s.ohko, g.stages[i - 1]?.ohko)}</td><td><b>{s.wins}</b> de {n} {d(s.wins, g.stages[i - 1]?.wins)}</td></tr>); })}</tbody></table></div>}
      <div><h3>Passo a passo</h3><ol className="steps">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol></div>
      {!short && g.calcs.length > 0 && <div><h3>Onde o plano muda a conta</h3><ul className="calcs">{g.calcs.map((x) => <li key={x.foe.slug}>{pic(x.foe, 40)}<div><b>{x.foe.name}: de {x.before} para {x.after}</b><p className="muted small">{x.text}</p></div></li>)}</ul></div>}
      {g.stops.length > 0 && <div><h3>{g.screens ? `Quem para ${c.name} sem as barreiras` : `Quem ainda para ${c.name}`}</h3><ul className="calcs">{g.stops.map((x) => <li key={x.foe.slug}>{pic(x.foe, 40)}<div><b>{x.foe.name}</b> <span className="muted">{x.why}.</span><p className={x.answer ? '' : 'bad'}>{x.answer ? `${x.answer}.` : 'Ninguém do time resolve no mano a mano.'}</p></div></li>)}</ul></div>}
      {!short && <div><h3>O time inteiro</h3><ul className="facts">
        <li><b>{g.coverage.ohko} de {n}</b> ameaças caem em 1 golpe de alguém, e <b>{g.coverage.twoHko}</b> em até 2.</li>
        {g.coverage.walls.length > 0 && <li className="bad">Ninguém derruba em 2 golpes: {g.coverage.walls.join(', ')}.</li>}
        {team.length > 2 && <li>{g.coverage.unsafe.length ? <>Sem troca segura contra {g.coverage.unsafe.join(', ')}: o golpe mais forte deles tira mais da metade de qualquer um do time.</> : 'Sempre há alguém que entra levando no máximo metade do HP.'}</li>}
        <li>Speed no nível 50: {g.speed.map((s, i) => <span key={s.f.slug}>{i ? ', ' : ''}{s.f.name} {s.value} <span className="muted">(passa {s.beats})</span></span>)}.</li></ul></div>}
      <p className="muted small">Contas com IV 31, usando o menor dano de quem ataca e o maior de quem defende, contra {n} ameaças com sets comuns. Efeitos aleatórios, críticos e trocas do rival não entram.</p>
    </div>
  );
}
