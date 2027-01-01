import { useEffect, useState } from 'react';
import { desktop, type UpdateStatus } from '../lib';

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
