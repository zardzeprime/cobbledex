import type { DexIndexItem, PokemonDetail, PokemonType } from '../types/pokemon';
import { computeDefenseMatchups, getAttackMultiplier, getTypeLabel } from '../data/typesChart';
import type { Grade } from './potential';

/*
 * O Sábio: comenta em voz alta o que acontece no jogo. Não é IA. São falas prontas
 * preenchidas com os dados do app, então toda dica vem de um cálculo e nada é inventado.
 */
export type Talk = 'pouco' | 'normal' | 'muito';

/** O que o registro do jogo conta (desktop/gamelog.cjs). */
export type GameEvent =
  | { type: 'capture'; name?: string; combo?: number }
  | { type: 'stored'; name: string }
  | { type: 'defeat' } | { type: 'evolve' } | { type: 'playing' } | { type: 'battle-end' } | { type: 'fled' } | { type: 'lost' } | { type: 'raid' } | { type: 'down' }
  | { type: 'hp'; foe: number; mine: number | null }
  | { type: 'item'; how: 'won' | 'found' | 'bought'; n: number; name: string }
  | { type: 'match'; won: boolean }
  | { type: 'alert'; kind: string; name: string; mine: boolean };

/** Quem da pessoa está em campo, e a nota do duelo contra o adversário (0 a 100). */
export interface Mine { name: string; types: PokemonType[]; score: number; faster: boolean | null; level?: number | null; /** melhor golpe entre os que ele tem, lidos da tela */ best?: BestMove }
/** `hits`: quantos golpes para derrubar; 1.5 = pode cair em um. */
export interface BestMove { name: string; hits: number; weak: boolean; /** golpes que não fazem efeito */ none: string[] }
/** Alguém do banco que se sai melhor. `sure`: é do time salvo; senão, só foi visto nesta luta. */
export interface Ally { name: string; move: string; min: number; sure: boolean }
export type Moment =
  | { t: 'hello' }
  | { t: 'battle'; p: DexIndexItem; name: string; types: PokemonType[]; level: number | null; mine?: Mine; ally?: Ally; /** o adversário já foi apresentado: fala só do confronto. 'late': o seu só foi lido agora */ news?: 'swap' | 'late'; /** já foi analisado há pouco: fala curta */ again?: boolean }
  | { t: 'move'; best: BestMove; foe: string; ally?: Ally }
  | { t: 'wild'; p: DexIndexItem; name: string; types?: PokemonType[]; level: number | null; grade?: Grade; becomes?: string; owned: boolean; caught: number }
  | { t: 'capture'; p?: DexIndexItem; detail?: PokemonDetail | null; grade?: Grade; combo: number; count: number; total: number }
  | { t: 'stored'; name: string }
  | { t: 'defeat'; streak: number; /** acabou no meio da fala */ cut?: boolean }
  | { t: 'fled' } | { t: 'lost' } | { t: 'raid' } | { t: 'low'; who: 'foe' | 'mine' }
  | { t: 'item'; how: 'won' | 'found' | 'bought'; n: number; name: string; info?: string }
  | { t: 'evolve' }
  | { t: 'match'; won: boolean }
  | { t: 'alert'; kind: string; name: string; p?: DexIndexItem; mine: boolean }
  | { t: 'idle'; p?: DexIndexItem; detail?: PokemonDetail | null };

/** Quanto maior, mais importante. Abaixo do corte, o nível de conversa escolhido não fala. */
const WEIGHT: Record<Moment['t'], number> = { hello: 3, battle: 3, move: 3, match: 3, alert: 3, capture: 3, lost: 3, raid: 3, evolve: 2, wild: 2, low: 2, item: 2, fled: 1, stored: 1, defeat: 1, idle: 1 };
const CUT: Record<Talk, number> = { pouco: 3, normal: 1, muito: 1 };
/** Silêncio mínimo entre falas do mesmo tipo, em segundos. */
const REST: Record<Talk, Partial<Record<Moment['t'], number>>> = {
  pouco: {}, normal: { defeat: 120, fled: 60, item: 15, idle: 600, wild: 12, stored: 30 }, muito: { defeat: 30, item: 6, idle: 200, wild: 5, stored: 5 }
};

const pt = (t: PokemonType) => getTypeLabel(t, 'pt');
const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);

/** Piadas de quem merece. Chave: número na Pokédex. */
const JOKES: Record<number, string[]> = {
  25: ['Recomendação: não tente colocar na Pokébola. Há um precedente famoso.'],
  39: ['Aviso. Se ele começar a cantar, guarde as canetas.'],
  52: ['Verifique seus bolsos. Apenas por precaução.'],
  54: ['Ele está com dor de cabeça. Depois desta batalha, talvez você também.'],
  63: ['Se ele sumir, não é defeito meu. É Teleport.'],
  79: ['Ele ainda está processando que você chegou.'],
  81: ['Mantenha longe do seu HD.'],
  92: ['É composto quase todo de gás. Vou evitar a piada.'],
  104: ['Não pergunte sobre o crânio. É uma história triste.'],
  113: ['Calculei sua sorte de hoje. O resultado foi: ovo.'],
  122: ['Ele construiu uma parede invisível. Ou está fingindo. Não consegui determinar.'],
  129: ['Probabilidade de ele usar Splash: muito alta. Probabilidade de funcionar: nenhuma.', 'Hoje ele se debate. Amanhã ele é Gyarados e lembra do seu rosto.'],
  132: ['Ele parece com você. Dê um tempo, ele ainda está carregando.'],
  133: ['Oito evoluções possíveis e nenhuma certeza. Eu me identifico.'],
  143: ['Ele ocupa o caminho, dorme e come. Invejável.'],
  185: ['Parece uma árvore. Não é uma árvore. Por favor, não use o machado.'],
  202: ['Não ataque primeiro. Aliás, não sei como você vai vencer sem atacar.'],
  213: ['Defesa altíssima, pressa nenhuma.'],
  235: ['Ele copia golpes dos outros. Um artista contemporâneo.'],
  289: ['Forte como um lendário, com a disposição de uma segunda-feira.'],
  302: ['Ele come pedras preciosas. Esconda os seus diamantes.'],
  303: ['Aquilo atrás não é cabelo. Afaste a mão.'],
  327: ['Ele está tonto. A estratégia dele também.'],
  349: ['Feio hoje, Milotic amanhã. Tenha fé.'],
  399: ['Perigo para a sua construção de madeira.'],
  442: ['São cento e oito espíritos contra um de você. Achei justo.'],
  445: ['Terror dos times desde 2006.'],
  568: ['É literalmente lixo. Digo isso com respeito.'],
  570: ['Desconfie de tudo. Inclusive do que eu acabei de dizer.'],
  778: ['Ele só queria ser amado. E tem garras.'],
  938: ['É um sapo. Ele gira a barriga e dá choque. Não fui eu que projetei.'],
  999: ['Mil moedas para evoluir. Organize suas finanças.']
};
const TYPE_JOKES: Partial<Record<PokemonType, string[]>> = {
  fire: ['Recomendação: afaste-se da sua casa de madeira.'], water: ['Pelo menos hoje alguém toma banho.'], grass: ['Não é decoração de jardim.'],
  electric: ['Não leia este aviso com as mãos molhadas.'], ice: ['Leve um casaco.'], ghost: ['Tecnicamente, ele já perdeu uma vez.'], dragon: ['Ego detectado. Nível: dragão.'],
  steel: ['Ferrugem não está nos meus cálculos.'], poison: ['Não lamba.'], rock: ['Não, a picareta não conta como golpe.'], bug: ['Uma bota resolveria, mas temos regras.'],
  psychic: ['Ele já sabia que você viria.'], dark: ['Ele não joga limpo. Sugiro o mesmo.'], fairy: ['Parece fofo. Os dragões discordam.'], fighting: ['Ele não pula o dia de perna.'],
  ground: ['Cuidado com a sua mina.'], flying: ['Olhe para cima. Mais. Aí.'], normal: ['Absolutamente normal. Suspeito.']
};
const IDLE = [
  'Observação: você já salvou o seu time na Box? Eu lembraria, mas a memória é sua.',
  'Dica. Ultra Ball não resolve tudo. Dormir e paralisar o alvo ajuda bastante na captura.',
  'Dica. Golpe do mesmo tipo do Pokémon bate cinquenta por cento mais forte.',
  'Dica. Quick Ball no primeiro turno costuma ser a melhor aposta de uma batalha.',
  'Dica. À noite, a Dusk Ball trabalha melhor do que muita gente.',
  'Estado atual: tudo calmo. Isso geralmente não dura.',
  'Calculei a chance de você parar para organizar o PC hoje. Prefiro não dizer.',
  'Curiosidade: eu não durmo. Você deveria.',
  'Lembrete: beba água. Pokémon de água não contam.',
  'Dica. Um time em que todos têm a mesma fraqueza é um plano, só que do adversário.'
];

const OPEN = {
  battle: ['Análise concluída.', 'Aviso. Combate iniciado.', 'Adversário identificado.', 'Iniciando análise de combate.'],
  wild: ['Presença detectada.', 'Pokémon à vista.', 'Atenção.', 'Registro encontrado.'],
  defeat: ['Vitória confirmada.', 'Adversário derrotado. Experiência recebida.', 'Resultado dentro do calculado.', 'Vitória. Eu já sabia, mas não quis estragar a surpresa.'],
  cut: ['Esse já foi.', 'Alvo eliminado. Eu ainda estava na análise.', 'Rápido. Nem terminei de falar.', 'Certo. Não precisou de mim.'],
  fled: ['Fuga registrada. Ninguém viu. Só eu.', 'Retirada estratégica confirmada.', 'Batalha encerrada. Escolha prudente.'],
  lost: ['Derrota registrada. Revise as fraquezas do time antes de voltar.', 'Não foi desta vez. Os dados ficam para a próxima.'],
  raid: ['Raid concluída. As recompensas estão esperando por você.', 'Vitória na raid. Trabalho em equipe confirmado.'],
  foeLow: ['Vida dele no vermelho. Se for selvagem, é hora da Pokébola.', 'Ele está quase caindo.'],
  mineLow: ['Atenção. Sua vida está no vermelho.', 'Seu Pokémon não aguenta muito mais. Considere trocar.'],
  evolve: ['Evolução concluída. Os dados antigos foram descartados com carinho.', 'Evolução confirmada. Eles crescem rápido.', 'Evolução concluída. Recomendo revisar os golpes dele.']
};
/** O confronto em uma frase, do melhor para o pior. */
const VERSUS: [number, string[]][] = [
  [75, ['Confronto muito favorável.', 'Vantagem clara sua.']], [55, ['Você leva vantagem.', 'Confronto favorável.']],
  [40, ['Disputa equilibrada.', 'Confronto parelho.']], [0, ['Confronto desfavorável.', 'Alerta. Você está em desvantagem.']]
];
const GRADE: Record<Grade, string[]> = {
  S: ['Avaliação: nota S. Recomendo capturar imediatamente.', 'Nota S. Largue o que estiver fazendo.'],
  A: ['Avaliação: nota A. Vale a Pokébola.', 'Nota A. Forte candidato ao time.'],
  B: ['Avaliação: nota B. Bom com a build certa.'],
  C: ['Avaliação: nota C. Há opções melhores, mas eu não julgo.'],
  D: ['Avaliação: nota D. Capture pelo carinho.', 'Nota D. Força não é tudo. Neste caso, é pouco.']
};

/** Primeiras frases do texto da Pokédex, curtas o bastante para ouvir jogando. */
export function entry(detail?: PokemonDetail | null, max = 170): string {
  let out = '';
  for (const s of (detail?.pokedexDesc || '').match(/[^.!?]+[.!?]+/g) || []) { if (out && out.length + s.length > max) break; out += s; }
  return out.trim();
}
const feature = (p: DexIndexItem) =>
  p.isMythical ? 'Classificação: mítico.' : p.isLegendary || p.isSubLegendary ? 'Classificação: lendário.' : p.isUltraBeast ? 'Classificação: Ultra Beast.' : p.isParadox ? 'Classificação: paradoxo.' : p.isPseudoLegendary ? 'Linhagem pseudo-lendária.' : '';

/** Frases que mais se repetem: a voz Alex deixa estas prontas, para começar a falar na hora. */
export const COMMON = [
  ...VERSUS.flatMap(([, l]) => l), 'Troca detectada.', 'Você deve atacar primeiro.', 'Ele deve atacar primeiro.', 'Deve derrubar.', 'Um golpe deve bastar.', 'Pode derrubar em um golpe.', 'Derruba em uns 2.', 'Derruba em uns 3.', 'Nenhum golpe seu causa dano de verdade nele.', ...OPEN.battle, ...OPEN.wild, ...OPEN.defeat, ...OPEN.evolve, ...OPEN.cut, ...OPEN.fled, ...OPEN.foeLow, ...OPEN.mineLow, ...Object.values(GRADE).flat(), 'Captura confirmada.', 'Ainda não está na sua Box.', 'Você já tem um.', 'Relatório da sessão.',
  ...(Object.keys(TYPE_JOKES) as PokemonType[]).flatMap((t) => [`Fraqueza crítica: ${getTypeLabel(t, 'pt')}.`, `Imune a ${getTypeLabel(t, 'pt')}.`])
];

/** Para que serve o que não fica na mão do Pokémon. */
const USE: [RegExp, string][] = [
  [/^master ball$/i, 'Captura garantida. Guarde para um lendário.'], [/^ultra ball$/i, 'Bom reforço para capturas difíceis.'], [/^quick ball$/i, 'Use logo no primeiro turno.'],
  [/^dusk ball$/i, 'Rende mais à noite e em cavernas.'], [/^timer ball$/i, 'Fica melhor a cada turno que passa.'], [/^net ball$/i, 'Rende mais contra Água e Inseto.'], [/^fast ball$/i, 'Rende mais contra Pokémon velozes.'],
  [/^love ball$/i, 'Rende mais contra a mesma espécie do gênero oposto.'], [/^luxury ball$/i, 'O capturado ganha amizade mais rápido.'], [/^rare candy$/i, 'Sobe um nível na hora. Guarde para os níveis altos.'],
  [/^exp\.? candy/i, 'Experiência pronta. Use em quem ficou para trás.'], [/^(fire|water|thunder|leaf|moon|sun|shiny|dusk|dawn|ice) stone$/i, 'Pedra de evolução.'], [/ plate$/i, 'Fortalece os golpes de um tipo.'],
  [/^(hp up|protein|iron|calcium|zinc|carbos)$/i, 'Aumenta os EVs. Confira a build antes de usar.'], [/ mint$/i, 'Muda o efeito da nature.'], [/^ability (capsule|patch)$/i, 'Troca a habilidade do Pokémon.']
];
export const itemUse = (name: string): string | undefined => USE.find(([re]) => re.test(name.trim()))?.[1];

export interface Journal { total: number; defeats: number; since: string; by: Record<string, number> }
export const emptyJournal = (since = ''): Journal => ({ total: 0, defeats: 0, since, by: {} });

export class Sage {
  private recent: string[] = [];
  private last = new Map<string, number>();
  private spoke = -Infinity;
  private foe = { key: '', me: '', at: 0, over: 0 };
  private low = new Set<string>();
  private met = new Map<string, number>();
  private seen = new Map<string, number>();
  streak = 0;
  session = { captures: 0, defeats: 0, evolutions: 0, items: 0, by: {} as Record<string, number>, bestCombo: 0 };

  constructor(private rng: () => number = Math.random, private now: () => number = Date.now) {}

  /** Sorteia sem repetir o que foi dito há pouco. */
  private pick(list: string[]): string {
    const fresh = list.filter((x) => !this.recent.includes(x)), from = fresh.length ? fresh : list;
    const x = from[Math.floor(this.rng() * from.length)];
    this.recent = [...this.recent, x].slice(-40);
    return x;
  }
  private joke(p: DexIndexItem | undefined, chance: number, types = p?.types): string {
    if (!p || this.rng() >= chance) return '';
    const own = (JOKES[p.id] || []).filter((x) => !this.recent.includes(x));
    if (own.length) return this.pick(own);
    const any = (types || []).flatMap((t) => TYPE_JOKES[t] || []).filter((x) => !this.recent.includes(x));
    return any.length ? this.pick(any) : '';
  }

  /** O que mudou em campo? A tela é relida várias vezes por batalha; sem novidade, null. */
  field(foe: string, me = ''): 'new' | 'swap' | 'late' | null {
    const now = this.now(), had = this.foe, same = had.key === foe && now - had.at < 600_000;
    // a placa de quem acabou de cair ainda fica um instante na tela
    if (same && had.over && now - had.over < 6000) return null;
    const fresh = !same || !!had.over;
    if (fresh) this.low.clear();
    // uma leitura que perdeu o nome do seu não conta como troca
    this.foe = { key: foe, me: me || (same ? had.me : ''), at: now, over: 0 };
    return fresh ? 'new' : me && me !== had.me ? (had.me ? 'swap' : 'late') : null;
  }
  newWild(key: string): boolean {
    const now = this.now(), at = this.seen.get(key);
    this.seen.set(key, now);
    if (this.seen.size > 60) this.seen.delete(this.seen.keys().next().value!);
    return at === undefined || now - at > 300_000;
  }
  /** `gone`: as placas já saíram da tela. */
  battleOver(gone = true) { this.foe = gone ? { key: '', me: '', at: 0, over: 0 } : { ...this.foe, over: this.now() }; }
  /** Este confronto já foi analisado há pouco? Caçando o mesmo Pokémon, a fala longa só atrasa. */
  again(foe: string, me: string): boolean {
    const k = `${foe}|${me}`, now = this.now(), at = this.met.get(k);
    this.met.set(k, now);
    return at !== undefined && now - at < 600_000;
  }
  /** Alguém entrou no vermelho? Avisa uma vez por Pokémon. */
  hp(foe: number, mine: number | null): 'foe' | 'mine' | null {
    if (!this.foe.key || this.foe.over) return null;
    const once = (k: string, v: number | null) => { if (v === null || v <= 0 || v > 0.25 || this.low.has(k)) return false; this.low.add(k); return true; };
    return once('foe', foe) ? 'foe' : once(`mine${this.foe.me}`, mine) ? 'mine' : null;
  }

  /** A fala para o momento, ou null quando é melhor ficar quieto. */
  say(m: Moment, talk: Talk = 'normal'): string | null {
    const rare = m.t === 'wild' && (m.grade === 'S' || !!feature(m.p));
    if (WEIGHT[m.t] + (rare ? 1 : 0) < CUT[talk]) return null;
    const cut = m.t === 'defeat' && !!m.cut;
    const now = this.now(), rest = cut ? 0 : (REST[talk][m.t] || 0) * 1000, at = this.last.get(m.t);
    if (!rare && rest && at !== undefined && now - at < rest) return null;
    // o que importa menos nunca atropela a fala anterior
    const hush = cut ? 0 : m.t === 'idle' ? 45_000 : WEIGHT[m.t] < 2 ? 8000 : 0;
    if (now - this.spoke < hush) return null;
    const text = this.line(m, talk);
    if (text) { this.last.set(m.t, now); this.spoke = now; }
    return text || null;
  }

  private verdict(score: number): string { return this.pick(VERSUS.find(([n]) => score >= n)![1]); }
  /** O golpe da hora, entre os que estão no menu. */
  private move(b: BestMove): string {
    const no = b.none.length ? `${and(b.none)} não ${b.none.length > 1 ? 'fazem' : 'faz'} efeito.` : '';
    if (b.weak) return ['Nenhum golpe seu causa dano de verdade nele.', no].filter(Boolean).join(' ');
    const ko = b.hits <= 1 ? this.pick(['Deve derrubar.', 'Um golpe deve bastar.']) : b.hits < 2 ? 'Pode derrubar em um golpe.' : `Derruba em uns ${b.hits}.`;
    return [`${this.pick(['Use', 'Vá de', 'Recomendo'])} ${b.name}.`, ko, no].filter(Boolean).join(' ');
  }
  /** Seu Pokémon contra o dele: quem leva vantagem e por quê. */
  private versus(me: Mine, foe: { name: string; types: PokemonType[]; level: number | null }): string {
    const gap = me.level && foe.level ? me.level - foe.level : 0;
    const top = (from: PokemonType[], to: PokemonType[]) => from.map((t) => ({ t, x: getAttackMultiplier(t, to) })).sort((a, b) => b.x - a.x)[0];
    const hit = top(me.types, foe.types), hurt = top(foe.types, me.types);
    const why = [
      // com os golpes dele na tela, vale o golpe certo e não o tipo
      me.best ? this.move(me.best) : hit.x > 1 ? `Seus golpes de ${pt(hit.t)} são super efetivos.` : hit.x === 0 ? `Golpes de ${pt(hit.t)} não fazem efeito nele.` : '',
      hurt.x > 1 ? `Cuidado com os golpes de ${pt(hurt.t)}.` : '',
      gap >= 15 ? `Você está ${gap} níveis acima.` : gap <= -15 ? `Ele está ${-gap} níveis acima.` : '',
      // sem diferença de tipo, a velocidade é o que decide
      hit.x <= 1 && hurt.x <= 1 && me.faster !== null ? (me.faster ? 'Você deve atacar primeiro.' : 'Ele deve atacar primeiro.') : ''
    ];
    return [`${me.name} contra ${foe.name}.`, this.verdict(me.score), ...why].filter(Boolean).join(' ');
  }

  private line(m: Moment, talk: Talk): string {
    const fun = talk === 'muito' ? 0.75 : talk === 'normal' ? 0.45 : 0.15;
    const join = (...s: (string | false | undefined)[]) => s.filter(Boolean).join(' ');
    switch (m.t) {
      case 'hello': return this.pick(['Sábio ativado. Observando a sua jornada.', 'Sistema pronto. Prometo comentar só o necessário. Talvez.', 'Bem-vindo de volta. Iniciando análise do mundo.']);
      case 'battle': {
        const d = computeDefenseMatchups(m.types), best = d.quadWeak.length ? d.quadWeak : d.weak;
        const named = `${m.name}${m.level ? `, nível ${m.level}` : ''}.`;
        // quem luta rápido precisa da conclusão primeiro; o tipo só entra quando não há confronto para dizer
        const who = m.mine ? named : `${named} Tipo ${and(m.types.map(pt))}.`;
        const weak = best.length ? `${d.quadWeak.length ? 'Fraqueza crítica' : 'Fraquezas'}: ${and(best.slice(0, 3).map(pt))}.` : '';
        const no = d.immune.length ? `Imune a ${and(d.immune.map(pt))}.` : '';
        const a = m.ally, use = !a ? '' : a.sure ? `Recomendo ${a.name}${a.move ? `, de preferência com ${a.move}` : ''}.${a.move && a.min >= 100 ? ' Um golpe deve bastar.' : ''}` : `Se ainda estiver de pé, ${a.name} se sai melhor.`;
        const versus = m.mine ? this.versus(m.mine, m) : '';
        if (m.news && m.mine) return join(m.news === 'swap' && 'Troca detectada.', versus, use);
        if (m.again) return join(`${m.name} de novo.`, weak, m.mine && this.verdict(m.mine.score), m.mine?.best && this.move(m.mine.best), use);
        const open = this.pick(OPEN.battle);
        return m.mine ? join(open, who, weak, versus, use, feature(m.p), this.joke(m.p, fun * 0.4, m.types)) : join(open, who, feature(m.p), weak, no, use, this.joke(m.p, fun, m.types));
      }
      case 'move': return join(this.move(m.best), m.ally && (m.ally.sure ? `Considere trocar por ${m.ally.name}.` : `Se ainda estiver de pé, ${m.ally.name} se sai melhor.`));
      case 'wild': {
        const who = `${m.name}${m.level ? `, nível ${m.level}` : ''}.`;
        const had = m.caught > 2 ? `Você já capturou ${m.caught}. Percebo um padrão.` : m.owned || m.caught ? 'Você já tem um.' : 'Ainda não está na sua Box.';
        return join(this.pick(OPEN.wild), who, feature(m.p), m.grade && this.pick(GRADE[m.grade]), m.becomes && `Evolui até ${m.becomes}.`, had, this.joke(m.p, fun * 0.8, m.types));
      }
      case 'capture': {
        if (!m.p) return this.pick(['Captura confirmada.', 'Captura confirmada. Bom trabalho.']);
        const first = m.count <= 1, n = m.p.name;
        const open = first ? this.pick([`Captura confirmada. ${n} registrado pela primeira vez.`, `Novo registro: ${n}.`]) : this.pick([`Mais um ${n}. Já são ${m.count}.`, `Captura confirmada. ${n} número ${m.count}.`]);
        const combo = m.combo >= 3 ? `Combo de ${m.combo}.` : '';
        const mile = m.total > 0 && m.total % 50 === 0 ? `Marco alcançado: ${m.total} capturas comigo observando.` : '';
        return join(open, feature(m.p), combo, mile, first && entry(m.detail), !first && m.count % 10 === 0 ? 'Devo alertar o sindicato deles?' : this.joke(m.p, fun));
      }
      case 'stored': return `${m.name} foi para o PC. O time está cheio.`;
      case 'defeat':
        if (m.cut) return this.pick(OPEN.cut);
        if (m.streak > 0 && m.streak % 10 === 0) return `${m.streak} vitórias seguidas. ${this.pick(['O ecossistema local pede clemência.', 'Desempenho acima do previsto.'])}`;
        return this.pick(OPEN.defeat);
      case 'fled': return this.pick(OPEN.fled);
      case 'lost': return this.pick(OPEN.lost);
      case 'raid': return this.pick(OPEN.raid);
      case 'low': return this.pick(m.who === 'foe' ? OPEN.foeLow : OPEN.mineLow);
      case 'item': {
        const what = `${m.n > 1 ? `${m.n} ` : ''}${m.name}`;
        // comprou: já sabe o que é, só vale falar se houver algo útil a dizer
        if (m.how === 'bought') return m.info ? join(`${m.name}.`, m.info) : '';
        return join(m.how === 'found' ? `Item encontrado: ${what}.` : `Você ganhou ${what}.`, m.info);
      }
      case 'evolve': return this.pick(OPEN.evolve);
      case 'match': return m.won ? this.pick(['Vitória no torneio. Você avança.', 'Oponente eliminado. Próxima rodada.']) : this.pick(['Derrota registrada. Os dados serão úteis na próxima.', 'Fim de torneio. Você foi bem. Eu anotei tudo.']);
      case 'alert': {
        const kind = m.kind ? `${m.kind.charAt(0)}${m.kind.slice(1).toLowerCase()}` : 'Raro';
        const weak = m.p ? computeDefenseMatchups(m.p.types) : null, w = weak && (weak.quadWeak.length ? weak.quadWeak : weak.weak).slice(0, 2).map(pt);
        if (m.mine) return join(`Alerta máximo. ${m.name} apareceu perto de você.`, !!w?.length && `Fraqueza: ${and(w)}.`, 'Não desperdice esta chance.');
        return talk === 'pouco' ? '' : `Aviso. ${kind} no servidor: ${m.name}.`;
      }
      case 'idle': {
        const e = m.p && entry(m.detail);
        return e && this.rng() < 0.55 ? `Você sabia? ${e}` : this.pick(IDLE);
      }
    }
  }

  /** Conta o que aconteceu. Devolve quantas vezes essa espécie já foi capturada. */
  note(e: GameEvent, j: Journal, species?: DexIndexItem): number {
    if (e.type === 'defeat') { this.session.defeats++; this.streak++; j.defeats++; }
    if (e.type === 'lost') this.streak = 0;
    if (e.type === 'item' && e.how !== 'bought') this.session.items++;
    if (e.type === 'evolve') this.session.evolutions++;
    if (e.type !== 'capture') return 0;
    this.session.captures++;
    this.session.bestCombo = Math.max(this.session.bestCombo, e.combo || 0);
    j.total++;
    if (!species) return 0;
    this.session.by[species.name] = (this.session.by[species.name] || 0) + 1;
    return (j.by[species.id] = (j.by[species.id] || 0) + 1);
  }

  report(j: Journal): string {
    const s = this.session, n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
    if (!s.captures && !s.defeats && !s.evolutions) return `Relatório. Nada registrado nesta sessão ainda.${j.total ? ` No total, acompanhei ${n(j.total, 'captura', 'capturas')}.` : ''}`;
    const top = Object.entries(s.by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => (v > 1 ? `${v} ${k}` : k));
    return [`Relatório da sessão. ${n(s.captures, 'captura', 'capturas')}, ${n(s.defeats, 'vitória', 'vitórias')}${s.evolutions ? ` e ${n(s.evolutions, 'evolução', 'evoluções')}` : ''}.`,
      top.length && `Destaques: ${and(top)}.`, s.bestCombo >= 3 && `Maior combo: ${s.bestCombo}.`, s.items > 0 && `${n(s.items, 'item recebido', 'itens recebidos')}.`, `No total, acompanhei ${n(j.total, 'captura', 'capturas')}.`,
      s.captures >= 10 ? 'Ritmo impressionante.' : s.captures === 0 ? 'Muita luta, pouca Pokébola.' : ''].filter(Boolean).join(' ');
  }
}
