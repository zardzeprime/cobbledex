import { useEffect, useRef, useState } from 'react';
import { Maximize2, ScanEye, X } from 'lucide-react';
import { desktop, useApp, type DesktopConfig } from '../lib';
import { FoePanel, useSpotted } from './Screen';

/** Painel pequeno que fica por cima do jogo. */
export default function OverlayView() {
  const { lastScan } = useApp();
  const spotted = useSpotted(lastScan);
  const [sel, setSel] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [cfg, setCfg] = useState<DesktopConfig | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { document.documentElement.classList.add('is-overlay'); desktop?.getConfig().then(setCfg); const off = [desktop?.onStatus(setStatus), desktop?.onConfig(setCfg)]; return () => off.forEach((f) => f?.()); }, []);
  useEffect(() => setSel(null), [lastScan]);
  useEffect(() => {
    if (!root.current) return;
    const o = new ResizeObserver(([e]) => desktop?.resizeOverlay(Math.ceil(e.target.getBoundingClientRect().height)));
    o.observe(root.current);
    return () => o.disconnect();
  }, []);
  const foes = spotted.filter((s) => s.side !== 'ally');
  const foe = spotted.find((s) => s.id === sel) || foes[0] || spotted[0];
  return (
    <div className="overlay" ref={root}>
      <header><span>CobbleDex</span>
        <button type="button" className="icon-btn" aria-label="Ler a tela" title={`Ler a tela (${cfg?.hotkeyScan || 'F9'})`} onClick={() => void desktop?.scan()}><ScanEye size={15} /></button>
        <button type="button" className="icon-btn" aria-label="Abrir o app" title="Abrir o app" onClick={() => desktop?.openMain('/assistente')}><Maximize2 size={14} /></button>
        <button type="button" className="icon-btn" aria-label="Esconder" title={`Esconder (${cfg?.hotkeyOverlay || 'F10'})`} onClick={() => desktop?.toggleOverlay(false)}><X size={15} /></button></header>
      {status === 'lendo' && <p className="busy small">Lendo a tela…</p>}
      {lastScan?.error && <p className="bad small">{lastScan.error}</p>}
      {foes.length > 1 && <div className="row wrap">{foes.slice(0, 5).map((s) => <button key={`${s.id}${s.side}`} type="button" className="chip" aria-pressed={foe?.id === s.id} onClick={() => setSel(s.id)}>{s.name}</button>)}</div>}
      {foe ? <FoePanel s={foe} compact /> : status !== 'lendo' && <p className="muted small">{lastScan ? 'Nenhum Pokémon reconhecido. Deixe o nome do adversário visível e tente de novo.' : `Entre numa batalha e aperte ${cfg?.hotkeyScan || 'F9'}.`}</p>}
    </div>
  );
}
