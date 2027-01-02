import { isCobblemon } from '../data/game';
import { UpdateControl, useVersion } from './Update';
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { desktop, useApp, type DesktopConfig } from '../lib';
import { GAMES, game, type GameId } from '../data/game';
import { NumberField, Seg } from '../ui';
import { RELEASES } from './AssistantView';
import { ALEX, speak, useAlex, useVoices } from './Sage';

const Row = ({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) => <div className="set"><div><b>{title}</b>{hint && <small>{hint}</small>}</div><div className="set-c">{children}</div></div>;
const Switch = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)}><i /></button>;

export default function SettingsView() {
  const { settings, setSettings, setGame } = useApp();
  return (
    <section className="page narrow">
      <h1>Ajustes</h1>
      {desktop && <DesktopSettings />}
      <div className="block">
        <h2>Jogo</h2>
        <Row title="O que você está jogando" hint="Cada jogo tem sua própria Box e seus times."><select aria-label="O que você está jogando" value={game.id} onChange={(e) => setGame(e.target.value as GameId)}>{GAMES.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.hint})</option>)}</select></Row>
        {game.id === 'hack' && <p className="muted small">Hack ROM libera todos os Pokémon, formas e Megas, com todo golpe que cada um já aprendeu em algum jogo. Se a sua ROM mudou tipos, status ou golpes, o app não tem como saber: confira antes de confiar no número.</p>}
      </div>
      <div className="block">
        <h2>Aparência</h2>
        <Row title="Tema"><Seg label="Tema" value={settings.theme} onChange={(theme) => setSettings({ theme })} options={[['dark', 'Escuro'], ['light', 'Claro']]} /></Row>
        <Row title="Nomes de golpes, habilidades e itens" hint="A explicação do que cada um faz fica sempre em português."><Seg label="Idioma dos nomes" value={settings.lang} onChange={(lang) => setSettings({ lang })} options={[['en', 'Inglês'], ['pt', 'Português']]} /></Row>
        <Row title="Imagem dos Pokémon" hint="Se a escolhida não existir, aparece a próxima disponível."><Seg label="Imagem" value={settings.sprite} onChange={(sprite) => setSettings({ sprite })} options={[['cobblemon', 'Cobblemon'], ['animated', 'Animada'], ['art', 'Arte leve']]} /></Row>
      </div>
      <div className="block">
        <h2>Regras do servidor</h2>
        {isCobblemon && <Row title="TM de Spikes e Toxic Spikes" hint="Desligado, o app só sugere esses golpes em quem aprende sem TM, como Skarmory. Ligue se achar a TM no servidor."><Switch label="TM de Spikes e Toxic Spikes" on={settings.spikesTm} onChange={(spikesTm) => setSettings({ spikesTm })} /></Row>}
        <Row title="Limite de nível" hint="Builds e times só usam golpes liberados até esse nível."><Switch label="Limite de nível" on={settings.capOn} onChange={(capOn) => setSettings({ capOn })} />{settings.capOn && <NumberField label="Nível" value={settings.cap} min={5} max={100} onChange={(cap) => setSettings({ cap })} />}</Row>
        <Row title="Gerações na Pokédex"><div className="row wrap">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => <button key={g} type="button" className="chip" aria-pressed={settings.gens.includes(g)} onClick={() => { const n = settings.gens.includes(g) ? settings.gens.filter((x) => x !== g) : [...settings.gens, g].sort(); if (n.length) setSettings({ gens: n }); }}>{g}ª</button>)}</div></Row>
      </div>
      {!desktop && <OfflineAndDownload />}
      <p className="muted small">Dados do Cobblemon e do Cobbleverse, sets do Pokémon Showdown e cálculo de dano da @smogon/calc. Projeto de fã, sem ligação com Nintendo, The Pokémon Company ou Cobblemon.</p>
    </section>
  );
}

function OfflineAndDownload() {
  const [st, setSt] = useState<{ n: number; total: number; ready: boolean } | null>(null);
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  useEffect(() => {
    if (!sw) return;
    const on = (e: MessageEvent) => { if (/OFFLINE_STATUS|PRECACHE_PROGRESS/.test(e.data?.type)) setSt({ n: e.data.cachedCount, total: e.data.total, ready: e.data.ready }); };
    sw.addEventListener('message', on);
    void sw.ready.then((r) => r.active?.postMessage({ type: 'CHECK_OFFLINE_STATUS' }));
    return () => sw.removeEventListener('message', on);
  }, [sw]);
  return (
    <div className="block"><h2>Neste aparelho</h2>
      <Row title="Usar sem internet" hint={st?.ready ? 'Todos os dados já estão salvos.' : st ? `${st.n} de ${st.total} arquivos salvos.` : 'Salva a Pokédex inteira no navegador.'}><button type="button" className="btn" disabled={!st || st.ready} onClick={() => void sw?.ready.then((r) => r.active?.postMessage({ type: 'PRECACHE_ALL_DATA' }))}>{st?.ready ? 'Pronto' : 'Salvar tudo'}</button></Row>
      <Row title="Versão para PC" hint="Lê a tela do jogo e mostra quem usar. Não é mod."><a className="btn primary" href={RELEASES} target="_blank" rel="noreferrer"><Download size={16} />Baixar</a></Row></div>
  );
}

function KeyField({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  const [on, setOn] = useState(false);
  const key = (e: KeyboardEvent) => {
    if (!on) return;
    e.preventDefault();
    if (e.key === 'Escape') { setOn(false); return; }
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
    const base = /^F\d{1,2}$/.test(e.key) ? e.key : /^[a-z0-9]$/i.test(e.key) ? e.key.toUpperCase() : '';
    const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
    // letra sozinha roubaria a tecla do jogo
    if (!base || (base.length === 1 && !mods.some((m) => m !== 'Shift'))) return;
    onChange([...mods, base].join('+'));
    setOn(false);
  };
  return <button type="button" className="btn keyf" onClick={() => setOn(true)} onBlur={() => setOn(false)} onKeyDown={key}>{on ? 'Aperte a tecla…' : value}</button>;
}

function DesktopSettings() {
  const { toast } = useApp();
  const [c, setC] = useState<DesktopConfig | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const version = useVersion();
  const [displays, setDisplays] = useState<{ id: string; label: string }[]>([]);
  const [models, setModels] = useState<string[] | null>(null);
  const [mem, setMem] = useState(0);
  const [img, setImg] = useState<string | null>(null);
  const voices = useVoices();
  const alex = useAlex();
  useEffect(() => {
    void desktop!.getConfig().then(setC);
    void desktop!.setConfig({}).then((r) => setFailed(r.failedKeys));
    void desktop!.displays().then(setDisplays);
    void desktop!.llmModels().then(setModels);
    const m = () => void desktop!.memory().then(setMem);
    m();
    const t = setInterval(m, 5000);
    const off = desktop!.onConfig(setC);
    return () => { clearInterval(t); off(); };
  }, []);
  if (!c) return null;
  const up = async (p: Partial<DesktopConfig>) => { const r = await desktop!.setConfig(p); setC(r.config); setFailed(r.failedKeys); if (r.failedKeys.length) toast(`${r.failedKeys.join(' e ')} já está em uso por outro programa`); };
  return (
    <>
      <div className="block">
        <h2>Leitura da tela</h2>
        {failed.length > 0 && <p className="bad">{failed.join(' e ')} já está em uso por outro programa. Escolha outra tecla.</p>}
        <Row title="Ler a tela" hint="Funciona com o jogo em foco."><KeyField value={c.hotkeyScan} onChange={(k) => void up({ hotkeyScan: k })} /></Row>
        <Row title="Mostrar ou esconder o painel"><KeyField value={c.hotkeyOverlay} onChange={(k) => void up({ hotkeyOverlay: k })} /></Row>
        {isCobblemon && <Row title="Pokédex de campo" hint="Chegue a uns 6 blocos, mire num Pokémon e o painel diz se vale a pena pegar. Aperte de novo para desligar."><KeyField value={c.hotkeyField} onChange={(k) => void up({ hotkeyField: k })} /></Row>}
        <Row title="Guardar na Box o que foi lido" hint="Com o PC ou o resumo aberto, ou com o time na lateral da tela."><KeyField value={c.hotkeySave} onChange={(k) => void up({ hotkeySave: k })} /></Row>
        <Row title="Trocar de Pokémon ou de forma no painel" hint="Para quando o mouse está preso no jogo."><KeyField value={c.hotkeyNext} onChange={(k) => void up({ hotkeyNext: k })} /></Row>
        {displays.length > 1 && <Row title="Monitor do jogo"><select value={c.display} onChange={(e) => void up({ display: e.target.value })}><option value="">Principal</option>{displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></Row>}
        <Row title="Ler sozinho" hint="Olha a tela de tempos em tempos e só faz a leitura completa quando algo muda. Gasta mais que o atalho."><Switch label="Ler sozinho" on={c.auto} onChange={(auto) => void up({ auto })} />{c.auto && <NumberField label="Segundos" value={c.autoSeconds} min={2} max={30} onChange={(autoSeconds) => void up({ autoSeconds })} />}</Row>
        <Row title="Gravar as telas lidas" hint="Salva um print da tela inteira em Imagens/CobbleDex a cada leitura, para você mandar quando algo não for reconhecido. Nada é enviado sozinho."><Switch label="Gravar as telas lidas" on={c.record} onChange={(record) => void up({ record })} /><button type="button" className="btn" onClick={() => desktop!.openShots()}>Abrir pasta</button></Row>
        <Row title="Conferir o que ele vê" hint="O painel não aparece por cima do Minecraft em tela cheia exclusiva. Use janela maximizada ou sem borda."><button type="button" className="btn" onClick={() => void desktop!.preview().then((i) => { setImg(i); if (!i) toast('O sistema não deixou capturar a tela'); })}>Ver captura</button></Row>
        {img && <img className="preview" src={img} alt="Captura atual da tela" />}
      </div>
      {isCobblemon && <div className="block">
        <h2>Sábio</h2>
        <Row title="Comentar o jogo" hint="Fala das batalhas, dos Pokémon que você encontra e do que captura. Lê a tela e o registro do Minecraft, só neste PC, sem internet e sem custo."><Switch label="Comentar o jogo" on={c.sage} onChange={(sage) => void up({ sage })} /></Row>
        {c.sage && <>
          <Row title="Quanto ele fala" hint={c.sageTalk === 'pouco' ? 'Só batalhas, capturas e raros.' : c.sageTalk === 'normal' ? 'Comenta encontros e vitórias, com uma curiosidade de vez em quando.' : 'Comenta quase tudo e faz mais piadas.'}><Seg label="Quanto ele fala" value={c.sageTalk} onChange={(sageTalk) => void up({ sageTalk })} options={[['pouco', 'Pouco'], ['normal', 'Normal'], ['muito', 'Muito']]} /></Row>
          <Row title="Voz" hint="Desligada, sobra a legenda no painel."><Switch label="Voz" on={c.sageVoice} onChange={(sageVoice) => void up({ sageVoice })} />{c.sageVoice && <><select aria-label="Voz usada" value={c.sageVoiceName === ALEX || voices.some((v) => v.name === c.sageVoiceName) ? c.sageVoiceName : ''} onChange={(e) => void up({ sageVoiceName: e.target.value })}><option value="">Automática do Windows</option><option value={ALEX}>Alex (mais natural)</option>{voices.map((v) => <option key={v.name} value={v.name}>{v.name.replace(/^Microsoft /, '').replace(/ - .*/, '')}</option>)}</select><NumberField label="Volume" value={c.sageVolume} min={0} max={100} onChange={(sageVolume) => void up({ sageVolume })} /><button type="button" className="btn" onClick={() => speak('Análise concluída. Garchomp, tipo Dragão e Terrestre. Fraqueza crítica: Gelo.', c)}>Ouvir</button></>}</Row>
          {c.sageVoice && c.sageVoiceName === ALEX && alex && alex.state !== 'ready' && <Row title="Baixar a voz Alex" hint={alex.state === 'error' ? 'O download falhou. Confira a internet e tente de novo.' : 'São 350 MB, uma vez só. Depois roda neste PC, sem internet e sem custo. Até lá, fala a voz do Windows.'}><button type="button" className="btn primary" disabled={alex.state === 'downloading'} onClick={() => desktop!.voiceInstall()}>{alex.state === 'downloading' ? `Baixando ${alex.pct || 0}%` : 'Baixar'}</button></Row>}
          {c.sageVoice && c.sageVoiceName === ALEX && alex?.state === 'ready' && <p className="muted small">A voz Alex usa cerca de 525 MB de memória enquanto fala. Na primeira vez ela prepara as frases mais comuns, e as novas podem ter uma pausa curta.</p>}
          {c.sageVoice && c.sageVoiceName !== ALEX && !voices.length && <p className="muted small">Não achei voz em português no Windows. Escolha a Alex ou use só a legenda.</p>}
          <Row title="Relatório da sessão" hint="Capturas, vitórias e destaques desde que o Sábio foi ligado."><KeyField value={c.hotkeySage} onChange={(k) => void up({ hotkeySage: k })} /></Row>
        </>}
      </div>}
      <div className="block">
        <h2>Neste PC</h2>
        <Row title={`Versão ${version || ''}`} hint="Confere sozinho se há versão nova. Seu time e sua Box ficam guardados."><UpdateControl /></Row>
        <Row title="Abrir junto com o Windows" hint="Fica só na bandeja, perto do relógio."><Switch label="Abrir junto com o Windows" on={c.startup} onChange={(startup) => void up({ startup })} /></Row>
        <Row title="Memória em uso" hint="Fechar esta janela libera a maior parte; os atalhos continuam funcionando."><b>{mem ? `${mem} MB` : '…'}</b></Row>
        <Row title="Conversa livre com Ollama" hint={models === null ? 'Procurando o Ollama…' : models.length ? 'Opcional. Um modelo local comenta as respostas. Usa bem mais memória enquanto escreve.' : 'Opcional. Instale o Ollama (ollama.com) e baixe um modelo para ligar. O assistente já funciona sem ele.'}>
          {models && models.length > 0 ? <><Switch label="Usar Ollama" on={c.llm} onChange={(llm) => void up({ llm, llmModel: c.llmModel || models[0] })} />{c.llm && <select value={c.llmModel} onChange={(e) => void up({ llmModel: e.target.value })}>{models.map((m) => <option key={m}>{m}</option>)}</select>}</> : <button type="button" className="btn" onClick={() => { setModels(null); void desktop!.llmModels().then(setModels); }}>Procurar de novo</button>}</Row>
      </div>
    </>
  );
}
