import type { DexIndexItem, EvolutionNode, PokemonDetail } from '../types/pokemon';
import { loadPokemonDetail } from '../data/dataStore';
import { TIER_SCORE, getBuilds, tierOf, variantOf, type BrainDb, type Build, type Six } from './builds';
import { duel, makeFighter, type Fighter } from './battle';
import { threatPanel } from './team';

/*
 * Vale a pena pegar? Nota competitiva de um Pokémon pela melhor forma que ele alcança evoluindo:
 * uso real no Pokémon Showdown mais o resultado calculado contra as ameaças comuns do app.
 * IV, natureza e habilidade de um selvagem não são enviados pelo servidor, então a nota é da espécie.
 */
export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';
export interface Potential {
  grade: Grade;
  score: number;
  verdict: string;
  /** em quem ele vira no melhor caminho; steps vazio quando já é a forma final */
  final: { id: number; name: string; form: string; slug: string; steps: string[] };
  tier: string;
  build: Build;
  fighter: Fighter;
  wins: string[];
  total: number;
  /** o que conferir depois de capturar */
  want: { nature: string; ability: string; hidden: boolean; ivs: string };
  vs: number[];
}

const HINT: Record<string, string> = { alolan: 'alola', galarian: 'galar', hisuian: 'hisui', paldean: 'paldea' };
const REGIONAL = /^(alola|galar|hisui|paldea)/;
const regionOf = (s?: string) => { const t = (s || '').toLowerCase(); return HINT[t] || REGIONAL.exec(t)?.[0]; };

interface End { id: number; form: string; steps: string[] }
/** Últimos estágios alcançáveis a partir deste Pokémon, com o que é preciso em cada passo. */
export function endsOf(p: PokemonDetail, form: string): End[] {
  const find = (ns: EvolutionNode[]): EvolutionNode | null => { for (const n of ns) { if (n.id === p.id && (!n.formHint || regionOf(n.formHint) === regionOf(form))) return n; const r = find(n.children); if (r) return r; } return null; };
  const at = find(p.evolutions) || ((): EvolutionNode | null => { const any = (ns: EvolutionNode[]): EvolutionNode | null => { for (const n of ns) { if (n.id === p.id) return n; const r = any(n.children); if (r) return r; } return null; }; return any(p.evolutions); })();
  const out: End[] = [];
  const walk = (n: EvolutionNode, f: string, steps: string[]) => {
    const next = n.children.filter((c) => (c.fromForm ? regionOf(c.fromForm) === regionOf(f) : !REGIONAL.test(f) || !n.children.some((x) => x.fromForm && regionOf(x.fromForm) === regionOf(f))));
    if (!next.length) { out.push({ id: n.id, form: f, steps }); return; }
    for (const c of next) walk(c, regionOf(c.formHint) || (REGIONAL.test(f) ? f : 'base'), [...steps, `${c.name}${c.condition ? ` (${c.condition})` : ''}`]);
  };
  if (at) walk(at, form, []); else out.push({ id: p.id, form, steps: [] });
  return out;
}

const STAT = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Speed'];
function ivText(evs: Six, moves: string[]): string {
  const top = evs.map((e, i) => [e, i]).filter(([e]) => e >= 100).sort((a, b) => b[0] - a[0]).map(([, i]) => STAT[i]);
  return `IV alto em ${top.join(' e ') || 'HP'}${moves.includes('trickroom') || moves.includes('gyroball') ? ', e Speed baixa' : ''}`;
}

export const gradeOf = (score: number): Grade => (score >= 78 ? 'S' : score >= 64 ? 'A' : score >= 48 ? 'B' : score >= 36 ? 'C' : 'D');
const VERDICT: Record<Grade, string> = {
  S: 'Pegue. Está entre os melhores do competitivo.', A: 'Vale muito a pena para um time sério.', B: 'Bom com a build certa, num time que ajude.',
  C: 'Serve em time temático ou monotype, mas há opções melhores.', D: 'Fraco no competitivo. Pegue pela coleção.'
};

async function rate(e: End, db: BrainDb, foes: Fighter[], levelCap?: number): Promise<Potential | null> {
  const p = await loadPokemonDetail(e.id);
  if (!p) return null;
  const v = variantOf(p, e.form), build = getBuilds(p, v, db, { levelCap })[0];
  if (!build) return null;
  const fighter = makeFighter(p, v, build, 50);
  const vs = foes.map((f) => (f.id === p.id ? 50 : duel(fighter, f, db).score));
  const wins = foes.filter((_, i) => vs[i] >= 58).map((f) => f.name);
  const tier = tierOf(v.showdownSlug, db);
  const use = TIER_SCORE[tier] ?? Math.max(15, Math.min(80, (v.bst - 300) / 4));
  const score = Math.round(Math.min(100, use * 0.65 + Math.min(100, (wins.length / Math.max(1, foes.length)) * 150) * 0.35));
  const grade = gradeOf(score);
  return {
    grade, score, verdict: VERDICT[grade], final: { id: p.id, name: p.name, form: v.key, slug: v.showdownSlug, steps: e.steps }, tier, build, fighter, wins, total: foes.length, vs,
    want: { nature: build.nature, ability: build.ability, hidden: !!v.abilities.length && v.abilities.filter((a) => a.id === build.ability).every((a) => a.hidden) && v.abilities.some((a) => a.id === build.ability), ivs: ivText(build.evs, build.moves) }
  };
}

/** O que ele acrescenta ao time: ameaças que hoje ninguém do time vence. */
export async function teamFit(pot: Potential, team: Fighter[], dex: DexIndexItem[], db: BrainDb): Promise<string[]> {
  if (!team.length) return [];
  const foes = await threatPanel(dex, db);
  return foes.filter((f, i) => pot.vs[i] >= 55 && !team.some((t) => t.id !== f.id && duel(t, f, db).score >= 55)).map((f) => f.name);
}

const memo = new Map<string, Promise<Potential | null>>();
export function potentialOf(p: PokemonDetail, form: string, dex: DexIndexItem[], db: BrainDb, levelCap?: number): Promise<Potential | null> {
  const k = `${p.id}:${form}:${levelCap || ''}`;
  let r = memo.get(k);
  if (!r) {
    r = (async () => {
      const foes = await threatPanel(dex, db);
      const all: Potential[] = [];
      for (const e of endsOf(p, form)) { const x = await rate(e, db, foes, levelCap); if (x) all.push(x); }
      return all.sort((a, b) => b.score - a.score)[0] || null;
    })();
    r.catch(() => memo.delete(k));
    memo.set(k, r);
  }
  return r;
}
