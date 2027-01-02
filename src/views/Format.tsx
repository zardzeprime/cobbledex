import { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { FORMATS, GROUPS, checkTeam, ruleFor, type FormatKey, type Issue, type Rule } from '../brain/formats';
import { resolveHeldItem } from '../data/itemsCatalog';
import { abilityName, moveName, useApp, type Slot } from '../lib';

/** Regra do formato escolhido. null enquanto carrega ou sem formato. */
export function useRule(key?: FormatKey): Rule | null {
  const [r, setR] = useState<Rule | null>(null);
  useEffect(() => { let on = true; if (key) void ruleFor(key).then((x) => on && setR(x), (e) => console.error(e)); return () => { on = false; }; }, [key]);
  return r && r.key === key ? r : null;
}

export function FormatPick({ value, onChange }: { value?: FormatKey; onChange: (k?: FormatKey) => void }) {
  return (
    <label className="monopick"><span>Formato</span>
      <select aria-label="Formato do time" value={value || ''} onChange={(e) => onChange((e.target.value || undefined) as FormatKey | undefined)}>
        <option value="">Livre</option>
        {GROUPS.map(([g, ks]) => <optgroup key={g} label={g}>{ks.map((k) => <option key={k} value={k}>{FORMATS[k].label}</option>)}</optgroup>)}
      </select></label>
  );
}

export function useIssues(slots: (Slot | null)[], rule: Rule | null): Issue[] {
  const { db, byId } = useApp();
  return useMemo(() => (rule ? checkTeam(slots, rule, { move: (m) => moveName(db, m), item: (i) => resolveHeldItem(i).enName, ability: (a) => abilityName(db, a) }, (i) => byId.get(slots[i]!.pokemonId)?.types) : []), [slots, rule, db, byId]);
}

/** Conferência: o time pode entrar na liga deste jeito? */
export function FormatCheck({ rule, issues, filled, onDrop, onFix }: { rule: Rule; issues: Issue[]; filled: number; onDrop: () => void; onFix: () => void }) {
  const bad = new Set(issues.filter((x) => x.kind === 'mon' && x.i >= 0).map((x) => x.i)), sets = issues.some((x) => x.kind === 'set');
  return (
    <section className="legal" aria-live="polite">
      <p className="muted small">{rule.def.about}</p>
      {filled > 0 && (issues.length ? (
        <><b className="bad">Este time ainda não entra em {rule.label}</b>
          <ul>{issues.map((x) => <li key={x.i + x.text}><X size={15} className="bad" aria-hidden />{x.text}</li>)}</ul>
          <div className="row wrap">{bad.size > 0 && <button type="button" className="btn" onClick={onDrop}>Tirar quem não pode</button>}{sets && <button type="button" className="btn" onClick={onFix}>Corrigir golpes e itens</button>}</div></>
      ) : <p className="good legal-ok"><Check size={16} aria-hidden />{filled < 6 ? `Até aqui, tudo permitido em ${rule.label}. ${filled === 5 ? 'Falta 1' : `Faltam ${6 - filled}`}.` : `Time permitido em ${rule.label}.`}</p>)}
    </section>
  );
}
