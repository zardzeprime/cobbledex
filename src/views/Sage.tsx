import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { duel } from '../brain/battle';
import { HELD_ITEMS_CATALOG } from '../data/itemsCatalog';
import { COMMON, Sage, emptyJournal, itemUse, type Ally, type BestMove, type Mine, type GameEvent, type Journal, type Moment } from '../brain/sage';
import { potentialOf } from '../brain/potential';
import { findCounters, memberFor, type Pick } from '../brain/team';
import { adviseMove } from '../brain/advice';
import { fieldFighter } from './fighter';
import { learnset, toId, variantOf } from '../brain/builds';
import type { Reading } from '../brain/reading';
import { loadPokemonDetail } from '../data/dataStore';
import { desktop, load, moveName, save, useApp, type DesktopConfig, type VoiceStatus } from '../lib';

/** Vozes em português instaladas no Windows. A lista chega um pouco depois de abrir. */
export function useVoices(): SpeechSynthesisVoice[] {
  const [v, setV] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const s = window.speechSynthesis;
    if (!s) return;
    const get = () => setV(s.getVoices().filter((x) => /^pt/i.test(x.lang)));
    get();
    s.addEventListener('voiceschanged', get);
    return () => s.removeEventListener('voiceschanged', get);
  }, []);
  return v;
}

/** Nome guardado quando a pessoa escolhe a voz Alex. */
export const ALEX = 'alex';
export function useAlex(): VoiceStatus | null {
  const [s, setS] = useState<VoiceStatus | null>(null);
  useEffect(() => { void desktop?.voiceStatus().then(setS); return desktop?.onVoiceStatus(setS); }, []);
  return s;
}

/* Toca as frases da voz Alex na ordem em que ficam prontas. */
const audio = typeof Audio === 'undefined' ? null : new Audio();
let turn = Math.floor(Math.random() * 1e9), parts: string[] = [], playing = false, open = false, plan: { text: string; c: Pick2 } | null = null;
function play() {
  const url = parts.shift();
  if (!audio || !url) { playing = false; return; }
  playing = true;
  audio.src = url;
  audio.play().catch(() => { playing = false; });
}
if (audio) { audio.onended = play; audio.onerror = play; }
desktop?.onVoice?.((p) => {
  if (p.id !== turn) return;
  if (p.end || p.fail) open = false;
  // sem a voz Alex por qualquer motivo, a do Windows assume
  if (p.fail && plan) { windowsVoice(plan.text, plan.c, true); return; }
  if (p.url) { parts.push(p.url); if (!playing) play(); }
});
/** Ainda está falando (ou preparando a fala)? */
const talking = () => playing || open || !!window.speechSynthesis?.speaking || !!window.speechSynthesis?.pending;
export function hush() {
  turn++;
  parts = [];
  open = playing = false;
  audio?.pause();
  if (plan) desktop?.voiceQuiet();
  plan = null;
  window.speechSynthesis?.cancel();
}

/** Fala em voz alta. Uma fala nova e importante corta a anterior; as outras esperam a vez. */
export function speak(text: string, c: Pick2, now = true) {
  if (!c.sageVoice) return;
  if (c.sageVoiceName !== ALEX || !desktop || !audio) { if (now && plan) hush(); windowsVoice(text, c, now); return; }
  if (!now && (playing || open)) return;
  hush();
  plan = { text, c };
  open = true;
  audio.volume = c.sageVolume / 100;
  desktop.voiceSay(turn, text);
}
function windowsVoice(text: string, c: Pick2, now: boolean) {
  const s = window.speechSynthesis;
  if (!s || !c.sageVoice) return;
  const voices = s.getVoices().filter((x) => /^pt/i.test(x.lang));
  const voice = voices.find((x) => x.name === c.sageVoiceName) || voices.find((x) => /daniel/i.test(x.name)) || voices[0];
  if (!voice) return; // sem voz em português, fica só a legenda
  if (now) s.cancel(); else if (s.pending) return; // não acumula fila
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.volume = c.sageVolume / 100;
  u.rate = 1.1;
  u.pitch = 0.9;
  s.speak(u);
}
type Pick2 = { sageVoice: boolean; sageVoiceName: string; sageVolume: number };

/** Para que serve o item, e para quem do time. */
async function aboutItem(name: string, a: ReturnType<typeof useApp>): Promise<string | undefined> {
  const tm = name.match(/^TM - (.+)$/), id = toId(tm ? tm[1] : name);
  if (tm) {
    if (!a.db.moves[id]) return undefined;
    const can: string[] = [];
    for (const s of a.team.slots) { const p = s && (await loadPokemonDetail(s.pokemonId)); if (p && learnset(variantOf(p, s.variantKey)).has(id)) can.push(p.name); }
    return can.length ? `Do seu time, ${can.length > 1 ? `${can.slice(0, -1).join(', ')} e ${can[can.length - 1]} podem` : `${can[0]} pode`} aprender.` : 'Ninguém do time salvo aprende esse golpe.';
  }
  const held = HELD_ITEMS_CATALOG.find((i) => i.id === id || toId(i.enName) === id);
  return itemUse(name) || held?.effectPt.match(/^.*?[a-zà-ú)%×][.!](?=\s|$)/i)?.[0] || held?.effectPt;
}

/** O Sábio, dentro do painel. Devolve a legenda da última fala. */
export function useSage(reading: Reading | null, cfg: DesktopConfig | null): string {
  const app = useApp();
  const sage = useMemo(() => new Sage(), []);
  const [text, setText] = useState('');
  const now = useRef({ app, cfg });
  now.current = { app, cfg };
  const byName = useMemo(() => new Map(app.dex.map((p) => [toId(p.name), p])), [app.dex]);
  const on = !!cfg?.sage;
  /** seus Pokémon que já apareceram nesta luta */
  const seen = useRef(new Map<number, Pick>());
  /** golpes que o menu já mostrou, por Pokémon; e o último conselho dado */
  const kit = useRef(new Map<string, string[]>()), told = useRef(''), chain = useRef(Promise.resolve());

  /** assunto da última fala, e a luta a que ela pertence: o que ficou para trás não é dito */
  const topic = useRef(''), round = useRef(0);
  /** A luta mudou: cala o que já não serve. Devolve true se cortou uma fala no meio. */
  const stale = useCallback(() => {
    round.current++;
    const mid = topic.current === 'battle' && talking();
    if (mid) hush();
    topic.current = '';
    return mid;
  }, []);

  const tell = useCallback((m: Moment) => {
    const c = now.current.cfg;
    if (!c?.sage) return;
    const line = sage.say(m, c.sageTalk);
    if (!line) return;
    setText(line);
    const now2 = !['idle', 'defeat', 'stored', 'item', 'fled'].includes(m.t);
    if (now2 || !talking()) topic.current = m.t === 'low' || m.t === 'move' ? 'battle' : m.t;
    speak(line, c, now2);
  }, [sage]);

  useEffect(() => {
    if (on) tell({ t: 'hello' });
    else { hush(); setText(''); }
  }, [on, tell]);
  const alex = useAlex()?.state === 'ready' && on && !!cfg?.sageVoice && cfg.sageVoiceName === ALEX;
  useEffect(() => { if (alex) desktop?.voiceWarm(COMMON); }, [alex]);

  // o que aparece na tela
  useEffect(() => {
    const m = reading && (reading.kind === 'battle' ? reading.mons.find((x) => x.side === 'foe') : reading.kind === 'wild' ? reading.mons[0] : undefined);
    if (!on || !reading || !m) return;
    const { app: a } = now.current, p = a.byId.get(m.id);
    if (!p) return;
    const battle = reading.kind === 'battle', me = battle ? reading.mons.find((x) => x.side === 'mine') : undefined;
    if (me) seen.current.set(me.id, { pokemonId: me.id, form: me.form });
    const kitKey = me ? `${me.id}|${me.form}|${me.level}` : '';
    if (me?.usable?.length) kit.current.set(kitKey, me.usable);
    const moves = me && kit.current.get(kitKey), hpPct = battle && reading.hp?.foe ? Math.round(reading.hp.foe * 100) : undefined;
    const news = battle ? sage.field(String(m.id), me ? String(me.id) : '') : sage.newWild(`${m.id}:${m.level || ''}`) ? 'new' : null;
    if (!news && !(battle && me?.usable?.length)) return;
    const mine0 = round.current, again = battle && news === 'new' && sage.again(String(m.id), me ? String(me.id) : '');
    // uma de cada vez: o conselho do golpe nunca é atropelado pela apresentação da luta
    chain.current = chain.current.then(async () => {
      if (battle && round.current !== mine0) return;
      const detail = await loadPokemonDetail(m.id);
      if (!detail) return;
      const v = variantOf(detail, m.form), name = m.sure && m.form !== 'base' ? `${m.name} ${v.label}` : m.name;
      if (battle) {
        const level = m.level || 50, foe = await memberFor({ pokemonId: m.id, form: m.form }, a.db, level);
        const real = me && moves ? await fieldFighter(me, moves, a.team.slots, a.db, level) : null;
        const own = real ? { fighter: real } : me && (await memberFor({ pokemonId: me.id, form: me.form }, a.db, me.level || level, a.levelCap));
        let best: BestMove | undefined;
        let mine: Mine | undefined, ally: Ally | undefined;
        if (foe && own) {
          const d = duel(own.fighter, foe.fighter, a.db);
          if (real) {
            const adv = adviseMove(real, foe.fighter, moves!, a.db, { hpPct, faster: d.faster }), say = (x: string) => moveName(a.db, x, a.settings.lang);
            best = { name: adv.best ? say(adv.best.move) : '', hits: adv.best?.hits ?? 99, weak: adv.weak, none: adv.rows.filter((r) => r.none).map((r) => say(r.move)) };
          }
          mine = { name: own.fighter.name, types: own.fighter.types, score: d.score, faster: d.faster, level: me!.level, best };
          // o time salvo só vale se quem está em campo é dele; em luta com time sorteado, só quem já apareceu
          const team: Pick[] = a.team.slots.filter((x) => !!x).map((x) => ({ pokemonId: x!.pokemonId, form: x!.variantKey })), sure = team.some((x) => x.pokemonId === me!.id);
          const bench = (sure ? team : [...seen.current.values()]).filter((x) => x.pokemonId !== me!.id);
          const c = d.score < 55 && bench.length ? (await findCounters(foe.fighter, bench, a.db, { limit: 1, level, levelCap: a.levelCap }))[0] : undefined;
          if (c && c.score >= Math.max(55, d.score + 12)) ally = { name: c.name, move: c.move && moveName(a.db, c.move, a.settings.lang), min: c.min, sure };
        }
        if (round.current !== mine0) return; // acabou enquanto eu pensava
        // o menu reabre a cada turno: só fala de novo se o conselho mudou
        const key = best ? `${m.id}|${me!.id}|${best.weak ? '-' : best.name}|${best.hits <= 1}` : '', had = told.current;
        if (best) told.current = key;
        if (!news) { if (best && key !== had) tell({ t: 'move', best, foe: name, ally: best.weak ? ally : undefined }); return; }
        tell({ t: 'battle', again, p, name, types: v.types, level: m.level, mine, ally, news: news === 'new' ? undefined : news });
        return;
      }
      const pot = await potentialOf(detail, m.form, a.dex, a.db, a.levelCap);
      tell({
        t: 'wild', p, name, types: v.types, level: m.level, grade: pot?.grade, becomes: pot && pot.final.id !== m.id ? pot.final.name : undefined,
        owned: a.box.some((b) => b.pokemonId === m.id), caught: load<Journal>('sage', emptyJournal()).by?.[m.id] || 0
      });
    }).catch((e) => console.error(e));
  }, [reading, on, sage, tell]);

  // o que o registro do jogo conta
  useEffect(() => desktop?.onGame?.((e: GameEvent) => {
    if (!now.current.cfg?.sage) return;
    const { app: a } = now.current;
    const p = 'name' in e && e.name ? byName.get(toId(e.name)) : undefined;
    const j: Journal = { ...emptyJournal(new Date().toISOString().slice(0, 10)), ...load<Partial<Journal>>('sage', {}) };
    const count = sage.note(e, j, p);
    if (e.type === 'hp') { const who = sage.hp(e.foe, e.mine); if (who) tell({ t: 'low', who }); return; }
    const over = e.type === 'battle-end' || e.type === 'match' || e.type === 'fled' || e.type === 'lost';
    const cut = over || e.type === 'down' || e.type === 'capture' || e.type === 'defeat' ? stale() : false;
    if (e.type === 'capture' || e.type === 'defeat') { save('sage', j); sage.battleOver(false); }
    if (over) { sage.battleOver(e.type === 'battle-end'); seen.current.clear(); told.current = ''; }
    // time sorteado: a mesma espécie pode voltar com outros golpes
    if (e.type === 'match') kit.current.clear();
    void (async () => {
      if (e.type === 'capture') tell({ t: 'capture', p, detail: p && (await loadPokemonDetail(p.id)), combo: e.combo || 0, count, total: j.total });
      else if (e.type === 'stored') tell({ t: 'stored', name: e.name });
      else if (e.type === 'defeat') tell({ t: 'defeat', streak: sage.streak, cut });
      else if (e.type === 'fled' || e.type === 'lost' || e.type === 'raid') tell({ t: e.type });
      else if (e.type === 'item') tell({ t: 'item', how: e.how, n: e.n, name: e.name.replace(/^TM - /, 'TM '), info: await aboutItem(e.name, a) });
      else if (e.type === 'match') tell({ t: 'match', won: e.won });
      else if (e.type === 'evolve') tell({ t: 'evolve' });
      else if (e.type === 'alert') tell({ t: 'alert', kind: e.kind, name: e.name, p, mine: e.mine });
      else if (e.type === 'playing') { const q = a.dex[Math.floor(Math.random() * a.dex.length)]; tell({ t: 'idle', p: q, detail: await loadPokemonDetail(q.id) }); }
    })().catch((x) => console.error(x));
  }), [byName, sage, stale, tell]);

  // relatório pelo atalho
  useEffect(() => desktop?.onCommand((c) => {
    const cf = now.current.cfg;
    if (c !== 'report' || !cf?.sage) return;
    const line = sage.report({ ...emptyJournal(), ...load<Partial<Journal>>('sage', {}) });
    setText(line);
    speak(line, cf);
  }), [sage]);

  return text;
}
