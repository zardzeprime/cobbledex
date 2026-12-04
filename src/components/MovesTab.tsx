import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ALL_TYPES, TYPE_META } from '../data/typesChart';
import type {
  ActiveVariant,
  MoveCategory,
  MovesDatabase,
  PokemonType
} from '../types/pokemon';
import { TypeBadge } from './TypeBadge';

type MoveSourceTab = 'levelUp' | 'evolution' | 'tm' | 'egg' | 'tutor';

interface MovesTabProps {
  variant: ActiveVariant;
  movesDb: MovesDatabase;
}

const CAT_LABEL: Record<MoveCategory, string> = {
  P: 'Físico',
  S: 'Especial',
  T: 'Status'
};

export function MovesTab({ variant, movesDb }: MovesTabProps) {
  const [sourceTab, setSourceTab] = useState<MoveSourceTab>('levelUp');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<PokemonType | 'all'>('all');
  const [catFilter, setCatFilter] = useState<MoveCategory | 'all'>('all');

  const tabs: { key: MoveSourceTab; label: string; count: number }[] = [
    { key: 'levelUp', label: 'Por Nível', count: variant.moves.levelUp.length },
    { key: 'evolution', label: 'Por Evolução', count: variant.moves.evolution.length },
    { key: 'tm', label: 'Por TM', count: variant.moves.tm.length },
    { key: 'egg', label: 'Egg Moves', count: variant.moves.egg.length },
    { key: 'tutor', label: 'Tutor / Especial', count: variant.moves.tutor.length }
  ];

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: {
      level?: number;
      id: string;
      name: string;
      type: PokemonType;
      category: MoveCategory;
      power: number;
      accuracy: number;
      pp: number;
      priority: number;
      shortDesc: string;
      stab: boolean;
    }[] = [];

    if (sourceTab === 'levelUp') {
      for (const [lvl, id] of variant.moves.levelUp) {
        const mv = movesDb[id];
        if (!mv) continue;
        list.push({
          level: lvl,
          id,
          name: mv[0],
          type: mv[1],
          category: mv[2],
          power: mv[3],
          accuracy: mv[4],
          pp: mv[5],
          priority: mv[6],
          shortDesc: mv[7],
          stab: mv[2] !== 'T' && variant.types.includes(mv[1])
        });
      }
    } else {
      const ids = variant.moves[sourceTab];
      for (const id of ids) {
        const mv = movesDb[id];
        if (!mv) continue;
        list.push({
          id,
          name: mv[0],
          type: mv[1],
          category: mv[2],
          power: mv[3],
          accuracy: mv[4],
          pp: mv[5],
          priority: mv[6],
          shortDesc: mv[7],
          stab: mv[2] !== 'T' && variant.types.includes(mv[1])
        });
      }
    }

    return list.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (catFilter !== 'all' && m.category !== catFilter) return false;
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.shortDesc.toLowerCase().includes(q) &&
        !TYPE_META[m.type].pt.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [variant, movesDb, sourceTab, search, typeFilter, catFilter]);

  return (
    <div className="panel">
      <div className="moves-controls">
        <div className="subtabs-row">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`chip-btn ${sourceTab === t.key ? 'active' : ''}`}
              onClick={() => setSourceTab(t.key)}
            >
              <span>{t.label}</span>
              <span className="mono" style={{ opacity: 0.78 }}>{t.count}</span>
            </button>
          ))}
        </div>

        <div className="moves-filters-row">
          <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 320 }}>
            <Search size={15} className="search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar golpe por nome ou efeito..."
              className="search-input"
              style={{ height: 36, paddingRight: 12, fontSize: '0.84rem' }}
            />
          </div>

          <select
            className="filter-select"
            aria-label="Filtrar golpe por tipo"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as PokemonType | 'all')}
          >
            <option value="all">Todos os Tipos</option>
            {ALL_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_META[t].pt}
              </option>
            ))}
          </select>

          <select
            className="filter-select"
            aria-label="Filtrar golpe por categoria"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as MoveCategory | 'all')}
          >
            <option value="all">Todas Categorias</option>
            <option value="P">Físico</option>
            <option value="S">Especial</option>
            <option value="T">Status</option>
          </select>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state" style={{ padding: '26px 16px' }}>
          <span>Nenhum golpe encontrado nesta categoria com os filtros atuais.</span>
        </div>
      ) : (
        <div className="moves-table-wrap">
          <table className="moves-table">
            <thead>
              <tr>
                {sourceTab === 'levelUp' && <th>Nível</th>}
                <th>Golpe</th>
                <th>Tipo</th>
                <th>Cat.</th>
                <th>Poder</th>
                <th>Prec.</th>
                <th>PP</th>
                <th>Efeito</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m, idx) => (
                <tr key={`${m.id}-${m.level ?? idx}`}>
                  {sourceTab === 'levelUp' && (
                    <td className="mono" style={{ fontWeight: 800, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                      {m.level === 1 ? 'Inicial' : `Nv. ${m.level}`}
                    </td>
                  )}
                  <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {m.name}
                    {m.stab && <span className="stab-tag">STAB</span>}
                    {m.priority !== 0 && (
                      <span
                        className="stab-tag"
                        style={{
                          background: 'rgba(56, 189, 248, 0.16)',
                          color: 'var(--accent-2)',
                          borderColor: 'rgba(56, 189, 248, 0.4)'
                        }}
                      >
                        {m.priority > 0 ? `+${m.priority}` : m.priority}
                      </span>
                    )}
                  </td>
                  <td>
                    <TypeBadge type={m.type} size="sm" />
                  </td>
                  <td>
                    <span className={`cat-badge cat-${m.category}`}>{CAT_LABEL[m.category]}</span>
                  </td>
                  <td className="mono" style={{ fontWeight: 700 }}>
                    {m.power > 0 ? m.power : '—'}
                  </td>
                  <td className="mono">{m.accuracy > 0 ? `${m.accuracy}%` : '∞'}</td>
                  <td className="mono">{m.pp || '—'}</td>
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.79rem', minWidth: 210 }}>
                    {m.shortDesc || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
