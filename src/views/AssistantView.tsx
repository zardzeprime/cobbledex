import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Monitor, ScanEye, SendHorizontal } from 'lucide-react';
import { factsOf, respond, type Answer } from '../brain/assistant';
import { desktop, useApp, type DesktopConfig } from '../lib';
import { BlockView } from './Blocks';
import { FoePanel, useSpotted } from './Screen';

interface Msg { id: number; q: string; a?: Answer; llm?: string; err?: string }
// conversa sobrevive a trocar de tela, mas não fica gravada em disco
let history: Msg[] = [];
const START = ['Monta um time com minha box', 'Build roubada do Garchomp', 'Counter de Dragonite', 'Onde acho Larvitar?', 'Dragonite ganha de Salamence?', 'O que faz Life Orb?'];
export const RELEASES = 'https://github.com/zardzeprime/cobbledex/releases/latest';
const SYSTEM = 'Você é o assistente do CobbleDex, especialista em Cobblemon. Responda em português do Brasil, direto, em no máximo 5 frases. Use SOMENTE os dados fornecidos; se eles não bastarem, diga que não sabe. Mantenha nomes de golpes, habilidades e itens em inglês.';

export default function AssistantView() {
  const { dex, db, drops, box, team, levelCap, lastScan } = useApp();
  const [msgs, setMsgsState] = useState<Msg[]>(history);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [cfg, setCfg] = useState<DesktopConfig | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const setMsgs = useCallback((f: (m: Msg[]) => Msg[]) => { history = f(history).slice(-40); setMsgsState(history); }, []);
  useEffect(() => { desktop?.getConfig().then(setCfg); return desktop?.onConfig(setCfg); }, []);

  const ask = useCallback(async (q: string) => {
    if (!q.trim()) return;
    const id = Date.now();
    setText('');
    setBusy('Pensando…');
    const last = [...history].reverse().find((m) => m.a?.last)?.a?.last;
    setMsgs((m) => [...m, { id, q }]);
    try {
      const a = await respond(q, {
        dex, db, drops, levelCap, last,
        box: box.map((b) => ({ pokemonId: b.pokemonId, form: b.form })),
        team: team.slots.filter((s) => !!s).map((s) => ({ pokemonId: s!.pokemonId, form: s!.variantKey }))
      }, (s) => setBusy(s));
      setMsgs((m) => m.map((x) => (x.id === id ? { ...x, a } : x)));
      const c = desktop && (await desktop.getConfig());
      if (desktop && c?.llm && c.llmModel) {
        setBusy('Escrevendo…');
        const prev = history.slice(-4, -1).flatMap((m) => [{ role: 'user', content: m.q }, ...(m.llm ? [{ role: 'assistant', content: m.llm }] : [])]);
        await desktop.llmAsk([{ role: 'system', content: SYSTEM }, ...prev, { role: 'user', content: `${q}\n\nDADOS:\n${factsOf(a, db)}` }],
          (t) => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, llm: (x.llm || '') + t } : x))))
          .catch(() => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, err: 'O Ollama não respondeu. Confira em Ajustes se ele está aberto.' } : x))));
      }
    } catch {
      setMsgs((m) => m.map((x) => (x.id === id ? { ...x, err: 'Não consegui responder essa. Tente escrever de outro jeito.' } : x)));
    } finally { setBusy(''); }
  }, [dex, db, drops, box, team, levelCap, setMsgs]);

  useEffect(() => { const q = sessionStorage.getItem('ask'); if (q) { sessionStorage.removeItem('ask'); void ask(q); } }, [ask]);
  const lastId = msgs[msgs.length - 1]?.id;
  useEffect(() => { if (lastId) document.getElementById(`m${lastId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [lastId, msgs[msgs.length - 1]?.a]);
  const chips = msgs.length ? msgs[msgs.length - 1].a?.chips || [] : START;

  return (
    <section className="page ai">
      <div className="ai-main">
        <div className="ai-log">
          {!msgs.length && <div className="ai-hi"><h1>O que você quer resolver?</h1><p>Monto builds e times com os seus Pokémon, digo quem ganha de quem, onde cada um nasce, como evolui e quem dropa o quê. Tudo roda no seu aparelho, sem enviar nada.</p>{!box.length && <p className="muted">Dica: preencha sua Box em “Box e Time” para eu montar com os seus.</p>}</div>}
          {msgs.map((m) => (
            <div key={m.id} id={`m${m.id}`} className="msg"><p className="ask">{m.q}</p>
              {m.a?.blocks.map((b, i) => <BlockView key={i} b={b} />)}
              {m.llm && <p className="say llm">{m.llm}</p>}
              {m.err && <p className="bad">{m.err}</p>}</div>
          ))}
          {busy && <p className="busy" role="status">{busy}</p>}
          <div ref={end} />
        </div>
        <div className="ai-in">
          {chips.length > 0 && !busy && <div className="row wrap">{chips.map((c) => <button key={c} type="button" className="chip" onClick={() => void ask(c)}>{c}</button>)}</div>}
          <form onSubmit={(e) => { e.preventDefault(); if (!busy) void ask(text); input.current?.focus(); }}>
            <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Pergunte do seu jeito" aria-label="Pergunta" autoComplete="off" />
            <button type="submit" className="btn primary square" aria-label="Enviar" disabled={!text.trim() || !!busy}><SendHorizontal size={18} /></button>
          </form>
        </div>
      </div>
      <aside className="ai-side">{desktop ? <ScreenSide cfg={cfg} scan={lastScan} /> : <GetApp />}</aside>
    </section>
  );
}

function GetApp() {
  return (
    <div className="block"><Monitor size={22} /><h2>Versão para PC</h2>
      <p>Instalada no Windows, ela lê a tela quando você aperta F9 e mostra por cima do jogo a fraqueza do adversário e quem do seu time deve entrar.</p>
      <ul className="notes"><li>Não é mod e não mexe no Minecraft</li><li>As imagens da tela não saem do PC</li></ul>
      <a className="btn primary" href={RELEASES} target="_blank" rel="noreferrer"><Download size={16} />Baixar para Windows</a></div>
  );
}

function ScreenSide({ cfg, scan }: { cfg: DesktopConfig | null; scan: ReturnType<typeof useApp>['lastScan'] }) {
  const spotted = useSpotted(scan);
  const { go, addToBox, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [scan]);
  const foe = spotted.find((s) => s.id === sel) || spotted.find((s) => s.side === 'foe') || spotted[0];
  const allies = spotted.filter((s) => s.side === 'ally');
  const run = async () => { setBusy(true); try { await desktop!.scan(); } finally { setBusy(false); } };
  return (
    <div className="block">
      <div className="block-h"><h2>Sua tela</h2><span className="spacer" /><button type="button" className="link" onClick={() => go('/ajustes')}>ajustes</button></div>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void run()}><ScanEye size={16} />{busy ? 'Lendo…' : 'Ler a tela agora'}</button>
      <p className="muted small">No jogo, aperte <kbd>{cfg?.hotkeyScan || 'F9'}</kbd> para ler e <kbd>{cfg?.hotkeyOverlay || 'F10'}</kbd> para mostrar ou esconder o painel por cima do jogo.</p>
      {scan?.error && <p className="bad">{scan.error}</p>}
      {scan && !scan.error && !spotted.length && <p>Não achei nenhum Pokémon na tela. Abra uma batalha com o nome do adversário visível e leia de novo.</p>}
      {spotted.length > 1 && <div className="row wrap">{spotted.slice(0, 8).map((s) => <button key={`${s.id}${s.side}`} type="button" className="chip" aria-pressed={foe?.id === s.id} onClick={() => setSel(s.id)}>{s.name}</button>)}</div>}
      {foe && <FoePanel s={foe} compact />}
      {allies.length > 0 && <button type="button" className="btn small" onClick={() => toast(`${allies.filter((a) => addToBox(a.id, 'base', a.level || undefined)).length} novos na Box`)}>Pôr {allies.map((a) => a.name).join(', ')} na Box</button>}
    </div>
  );
}
