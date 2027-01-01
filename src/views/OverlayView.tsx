import { useEffect, useRef, useState } from 'react';
import { Maximize2, ScanEye, Telescope, X } from 'lucide-react';
import { isCobblemon } from '../data/game';
import { desktop, useApp, type DesktopConfig } from '../lib';
import { ReadingPanel, useReading, useSave } from './Screen';
import { useSage } from './Sage';

const HIDDEN = 'Não li o nome desse. Se o jogo mostra ???, é porque ele ainda não está na sua Pokédex.';

/** Painel pequeno que fica por cima do jogo. */
export default function OverlayView() {
  const { lastScan, favs, toggleFav } = useApp();
  const state = useReading(lastScan);
  const save = useSave();
  const [said, setSaid] = useState('');
  const fav = (id: number, name: string) => { if (!favs.includes(id)) toggleFav(id); return `${name} está nos favoritos`; };
  const now = useRef({ state, save, fav });
  now.current = { state, save, fav };
  const [status, setStatus] = useState('');
  const [cfg, setCfg] = useState<DesktopConfig | null>(null);
  const sage = useSage(state.reading, cfg);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { document.documentElement.classList.add('is-overlay'); desktop?.getConfig().then(setCfg); const off = [desktop?.onStatus(setStatus), desktop?.onConfig(setCfg)]; return () => off.forEach((f) => f?.()); }, []);
  useEffect(() => setSaid(''), [lastScan]);
  useEffect(() => desktop?.onCommand((c) => {
    const { state: s, save: put, fav: like } = now.current;
    if (c === 'next') { s.next(); return; }
    if (c !== 'save') return;
    if (!s.reading || !s.mon) return;
    if (s.mon.side === 'wild') { setSaid(like(s.mon.id, s.mon.name)); return; }
    setSaid(put(s.reading.kind === 'party' ? s.reading.mons : s.mon.side === 'mine' ? [s.mon] : s.reading.mons));
  }), []);
  useEffect(() => {
    if (!root.current) return;
    const o = new ResizeObserver(([e]) => desktop?.resizeOverlay(Math.ceil(e.target.getBoundingClientRect().height)));
    o.observe(root.current);
    return () => o.disconnect();
  }, []);
  return (
    <div className="overlay" ref={root}>
      <header><span>CobbleDex</span>
        {isCobblemon && <button type="button" className="icon-btn" aria-label="Pokédex de campo" aria-pressed={status === 'campo'} title={`Pokédex de campo (${cfg?.hotkeyField || 'F6'})`} onClick={() => desktop?.field(status !== 'campo')}><Telescope size={15} /></button>}
        <button type="button" className="icon-btn" aria-label="Ler a tela" title={`Ler a tela (${cfg?.hotkeyScan || 'F9'})`} onClick={() => void desktop?.scan()}><ScanEye size={15} /></button>
        <button type="button" className="icon-btn" aria-label="Abrir o app" title="Abrir o app" onClick={() => desktop?.openMain('/assistente')}><Maximize2 size={14} /></button>
        <button type="button" className="icon-btn" aria-label="Esconder" title={`Esconder (${cfg?.hotkeyOverlay || 'F10'})`} onClick={() => desktop?.toggleOverlay(false)}><X size={15} /></button></header>
      {sage && <p className="sage" role="status"><b>Sábio</b>{sage}</p>}
      {status === 'lendo' && <p className="busy small">Lendo a tela…</p>}
      {lastScan?.error && <p className="bad small">{lastScan.error}</p>}
      {said && <p className="good small" role="status">{said}</p>}
      {status === 'campo' && <p className="muted small">Pokédex de campo ligada. {state.reading?.hidden ? HIDDEN : state.reading?.kind === 'wild' ? '' : 'Chegue a uns 6 blocos e mire num Pokémon.'}</p>}
      {state.mon ? <ReadingPanel state={state} say={setSaid} saveKey={cfg?.hotkeySave} nextKey={cfg?.hotkeyNext} /> : !status && !lastScan?.error && (!lastScan || state.reading) && <p className="muted small">{!lastScan ? `Aperte ${cfg?.hotkeyScan || 'F9'} numa batalha, com o PC aberto ou andando pelo mundo.` : state.reading?.kind === 'box' ? 'A Box está aberta, mas não consegui ler o nome. Selecione um Pokémon e leia de novo.' : state.reading?.hidden ? HIDDEN : 'Nenhum Pokémon reconhecido. Deixe o nome visível e tente de novo.'}</p>}
    </div>
  );
}
