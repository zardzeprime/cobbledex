import { useEffect, useRef, useState } from 'react';
import { isCobblemon } from '../data/game';
import { desktop, load, save, type UpdateStatus } from '../lib';
import { ALEX, useAlex } from './Sage';

export function useUpdate() {
  const [s, setS] = useState<UpdateStatus | null>(null);
  useEffect(() => { void desktop?.update().then(setS); return desktop?.onUpdate(setS); }, []);
  return s;
}

const busy = (s: UpdateStatus) => (s.state === 'installing' ? 'Instalando. O app já reabre sozinho.' : `Baixando a versão ${s.version}: ${s.pct || 0}%`);

/** Faixa no topo da janela, só quando há versão nova. */
export function UpdateBar() {
  const s = useUpdate();
  if (!s || !['available', 'downloading', 'installing'].includes(s.state)) return null;
  return (
    <div className="update-bar" role="status">
      <span>{s.state === 'available' ? `A versão ${s.version} do CobbleDex está disponível.` : busy(s)}</span>
      {s.state === 'available' && <button type="button" className="btn primary" onClick={() => desktop!.installUpdate()}>{s.portable ? 'Baixar' : 'Atualizar agora'}</button>}
    </div>
  );
}

/** Abre sozinha quando há versão nova. Depois de atualizar, oferece baixar a voz se ela faltar. */
export function UpdateDialog() {
  const s = useUpdate(), alex = useAlex(), box = useRef<HTMLDialogElement>(null);
  const [later, setLater] = useState(''), [asked, setAsked] = useState(() => load('voice-asked', false)), [getting, setGetting] = useState(false);
  const update = !!s && ['available', 'downloading', 'installing'].includes(s.state) && later !== s.version;
  const voice = !update && isCobblemon && !!s && !['idle', 'checking'].includes(s.state) && !asked && !!alex && (alex.state !== 'ready' || getting);
  const on = update || voice;
  useEffect(() => { const d = box.current; if (!d) return; if (on && !d.open) d.showModal(); if (!on && d.open) d.close(); }, [on]);
  const close = () => { if (update) setLater(s!.version || ''); else if (on) { save('voice-asked', true); setAsked(true); } };
  if (!s) return null;
  const pct = update ? (s.state === 'installing' ? 100 : s.pct || 0) : alex?.pct || 0;
  const running = update ? s.state !== 'available' : alex?.state === 'downloading';
  return (
    <dialog ref={box} className="modal" aria-labelledby="update-title" onCancel={(e) => { e.preventDefault(); close(); }}>
      <header><h2 id="update-title">{update ? `CobbleDex ${s.version} disponível` : 'Falta a voz do Sábio'}</h2></header>
      <div className="modal-body update-body">
        <p>{update ? (running ? busy(s) : s.portable ? `Você está na ${s.current}. A versão portátil é trocada pela página de download.` : `Você está na ${s.current}. O app baixa, instala e abre de novo sozinho. Seu time, sua Box e os ajustes ficam guardados.`)
          : alex?.state === 'ready' ? 'Voz Alex pronta. O Sábio já está ligado e comenta quando você jogar.' : alex?.state === 'downloading' ? `Baixando a voz Alex: ${pct}%. Pode fechar esta janela, o download continua.` : alex?.state === 'error' ? 'O download falhou. Confira a internet e tente de novo.'
            : 'O Sábio comenta suas batalhas, capturas e itens em voz alta. A voz Alex tem 350 MB, é baixada uma vez só e roda neste PC.'}</p>
        {running && <progress max={100} value={pct} aria-label="Progresso" />}
        <div className="row wrap">
          {update ? !running && <button type="button" className="btn primary" autoFocus onClick={() => desktop!.installUpdate()}>{s.portable ? 'Abrir download' : 'Atualizar agora'}</button>
            : alex?.state !== 'ready' && !running && <button type="button" className="btn primary" autoFocus onClick={() => { setGetting(true); void desktop!.setConfig({ sage: true, sageVoice: true, sageVoiceName: ALEX }); desktop!.voiceInstall(); }}>Baixar e ligar</button>}
          {s.state !== 'installing' && <button type="button" className="btn" onClick={close}>{running || (!update && alex?.state === 'ready') ? 'Fechar' : 'Depois'}</button>}
        </div>
      </div>
    </dialog>
  );
}

/** Linha em Ajustes. */
export function UpdateControl() {
  const s = useUpdate();
  if (!s) return null;
  const text = { idle: '', checking: 'Procurando…', none: 'Você já está na mais nova', error: 'Não consegui atualizar. Confira a internet e tente de novo.', available: `Versão ${s.version} disponível`, downloading: busy(s), installing: busy(s) }[s.state];
  return (
    <>
      {text && <span className="small muted">{text}</span>}
      {s.state === 'available' ? <button type="button" className="btn primary" onClick={() => desktop!.installUpdate()}>{s.portable ? 'Baixar' : 'Atualizar agora'}</button>
        : ['idle', 'none', 'error'].includes(s.state) && <button type="button" className="btn" onClick={() => void desktop!.checkUpdate()}>Procurar atualização</button>}
    </>
  );
}
export const useVersion = () => useUpdate()?.current;
