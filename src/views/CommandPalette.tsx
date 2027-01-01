import { useMemo, useState } from 'react';
import { Bot, CornerDownLeft } from 'lucide-react';
import { dexNum, useApp } from '../lib';
import { Modal, Sprite, TypeChip, searchDex } from '../ui';

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { dex, go } = useApp();
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const hits = useMemo(() => (q.trim() ? searchDex(dex, q, 7) : []), [dex, q]);
  const ask = () => { onClose(); sessionStorage.setItem('ask', q); go('/assistente'); };
  const open = (n: number) => (hits[n] ? go(`/pokemon/${hits[n].slug}`) : q.trim() && ask());
  return (
    <Modal title="Buscar" onClose={onClose}>
      <input className="palette-input" autoFocus value={q} placeholder="Pokémon, tipo, bioma, drop… ou uma pergunta" spellCheck={false} aria-label="Buscar"
        onChange={(e) => { setQ(e.target.value); setI(0); }}
        onKeyDown={(e) => {
          const n = hits.length + 1;
          if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => (x + 1) % n); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => (x - 1 + n) % n); }
          if (e.key === 'Enter') { e.preventDefault(); open(i); }
        }} />
      {q.trim() && (
        <ul className="picklist">
          {hits.map((p, n) => (
            <li key={p.id}><button type="button" className={`pick${n === i ? ' on' : ''}`} onMouseEnter={() => setI(n)} onClick={() => open(n)}>
              <Sprite id={p.id} size={40} mode="art" /><span><b>{p.name}</b><small>{dexNum(p.id)}</small></span>
              <span className="types">{p.types.map((t) => <TypeChip key={t} type={t} small />)}</span>
            </button></li>
          ))}
          <li><button type="button" className={`pick${i === hits.length ? ' on' : ''}`} onMouseEnter={() => setI(hits.length)} onClick={ask}>
            <span className="pick-ic"><Bot size={20} /></span><span><b>Perguntar ao assistente</b><small>“{q}”</small></span><CornerDownLeft size={15} />
          </button></li>
        </ul>
      )}
    </Modal>
  );
}
