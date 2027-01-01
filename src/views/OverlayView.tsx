import { useEffect, useRef, useState } from 'react';
import { Maximize2, ScanEye, X } from 'lucide-react';
import { desktop, useApp, type DesktopConfig } from '../lib';
import { ReadingPanel, useReading, useSave } from './Screen';

/** Painel pequeno que fica por cima do jogo. */
export default function OverlayView() {
  const { lastScan } = useApp();
  const state = useReading(lastScan);
  const save = useSave();
  const [said, setSaid] = useState('');
  const now = useRef({ state, save });
  now.current = { state, save };
  const [status, setStatus] = useState('');
  const [cfg, setCfg] = useState<DesktopConfig | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { document.documentElement.classList.add('is-overlay'); desktop?.getConfig().then(setCfg); const off = [desktop?.onStatus(setStatus), desktop?.onConfig(setCfg)]; return () => off.forEach((f) => f?.()); }, []);
  useEffect(() => setSaid(''), [lastScan]);
  useEffect(() => desktop?.onCommand((c) => {
    const { state: s, save: put } = now.current;
    if (c === 'next') { s.next(); return; }
    if (!s.reading || !s.mon) return;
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
        <button type="button" className="icon-btn" aria-label="Ler a tela" title={`Ler a tela (${cfg?.hotkeyScan || 'F9'})`} onClick={() => void desktop?.scan()}><ScanEye size={15} /></button>
        <button type="button" className="icon-btn" aria-label="Abrir o app" title="Abrir o app" onClick={() => desktop?.openMain('/assistente')}><Maximize2 size={14} /></button>
        <button type="button" className="icon-btn" aria-label="Esconder" title={`Esconder (${cfg?.hotkeyOverlay || 'F10'})`} onClick={() => desktop?.toggleOverlay(false)}><X size={15} /></button></header>
      {status === 'lendo' && <p className="busy small">Lendo a tela…</p>}
      {lastScan?.error && <p className="bad small">{lastScan.error}</p>}
      {said && <p className="good small" role="status">{said}</p>}
      {state.mon ? <ReadingPanel state={state} say={setSaid} saveKey={cfg?.hotkeySave} nextKey={cfg?.hotkeyNext} /> : status !== 'lendo' && !lastScan?.error && (!lastScan || state.reading) && <p className="muted small">{!lastScan ? `Aperte ${cfg?.hotkeyScan || 'F9'} numa batalha, com o PC aberto ou andando pelo mundo.` : state.reading?.kind === 'box' ? 'A Box está aberta, mas não consegui ler o nome. Selecione um Pokémon e leia de novo.' : 'Nenhum Pokémon reconhecido. Deixe o nome visível e tente de novo.'}</p>}
    </div>
  );
}
