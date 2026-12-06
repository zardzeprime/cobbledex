import { useMemo, useState } from 'react';
import { ArrowUpDown, Search, Sparkles } from 'lucide-react';
import { ALL_TYPES, TYPE_META } from '../data/typesChart';
import type {
  ActiveVariant,
  MoveCategory,
  MovesDatabase,
  PokemonType
} from '../types/pokemon';
import { TypeBadge } from './TypeBadge';

type MoveSourceTab = 'levelUp' | 'evolution' | 'tm' | 'egg' | 'tutor' | 'all';
type MoveSortKey = 'learn' | 'name' | 'power' | 'accuracy' | 'pp';

interface MovesTabProps {
  variant: ActiveVariant;
  movesDb: MovesDatabase;
}

const CAT_LABEL: Record<MoveCategory, string> = {
  P: 'Físico',
  S: 'Especial',
  T: 'Status'
};

function powerBarColor(power: number): string {
  if (power >= 110) return '#38bdf8';
  if (power >= 85) return '#34d399';
  if (power >= 60) return '#facc15';
  return '#fb923c';
}

export function MovesTab({ variant, movesDb }: MovesTabProps) {
  const [sourceTab, setSourceTab] = useState<MoveSourceTab>('levelUp');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<PokemonType | 'all'>('all');
  const [catFilter, setCatFilter] = useState<MoveCategory | 'all'>('all');
  const [stabOnly, setStabOnly] = useState(false);
  const [sortBy, setSortBy] = useState<MoveSortKey>('learn');
  const [sortAsc, setSortAsc] = useState(true);

  const totalAll =
    variant.moves.levelUp.length +
    variant.moves.evolution.length +
    variant.moves.tm.length +
    variant.moves.egg.length +
    variant.moves.tutor.length;

  const tabs: { key: MoveSourceTab; label: string; count: number }[] = [
    { key: 'levelUp', label: 'Por Nível', count: variant.moves.levelUp.length },
    { key: 'evolution', label: 'Por Evolução', count: variant.moves.evolution.length },
    { key: 'tm', label: 'Por TM', count: variant.moves.tm.length },
    { key: 'egg', label: 'Egg Moves', count: variant.moves.egg.length },
    { key: 'tutor', label: 'Tutor / Especial', count: variant.moves.tutor.length },
    { key: 'all', label: 'Todos', count: totalAll }
  ];

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const list: {
      rowKey: string;
      learnLabel: string;
      learnOrder: number;
      id: string;
      name: string;
      enName?: string;
      type: PokemonType;
      category: MoveCategory;
      power: number;
      accuracy: number;
      pp: number;
      priority: number;
      shortDesc: string;
      stab: boolean;
    }[] = [];

    const pushMove = (id: string, learnLabel: string, learnOrder: number, keySuffix: string) => {
      const mv = movesDb[id];
      if (!mv) return;
      list.push({
        rowKey: `${keySuffix}-${id}`,
        learnLabel,
        learnOrder,
        id,
        name: mv[0],
        enName: mv[8],
        type: mv[1],
        category: mv[2],
        power: mv[3],
        accuracy: mv[4],
        pp: mv[5],
        priority: mv[6],
        shortDesc: mv[7],
        stab: mv[2] !== 'T' && variant.types.includes(mv[1])
      });
    };

    if (sourceTab === 'levelUp' || sourceTab === 'all') {
      variant.moves.levelUp.forEach(([lvl, id], idx) => {
        pushMove(id, lvl <= 1 ? 'Inicial' : `Nv. ${lvl}`, lvl, `lvl-${idx}`);
      });
    }
    if (sourceTab === 'evolution' || sourceTab === 'all') {
      variant.moves.evolution.forEach((id, idx) => {
        pushMove(id, 'Evolução', 200 + idx, `evo-${idx}`);
      });
    }
    if (sourceTab === 'tm' || sourceTab === 'all') {
      variant.moves.tm.forEach((id, idx) => {
        pushMove(id, 'TM', 300 + idx, `tm-${idx}`);
      });
    }
    if (sourceTab === 'egg' || sourceTab === 'all') {
      variant.moves.egg.forEach((id, idx) => {
        pushMove(id, 'Egg Move', 400 + idx, `egg-${idx}`);
      });
    }
    if (sourceTab === 'tutor' || sourceTab === 'all') {
      variant.moves.tutor.forEach((id, idx) => {
        pushMove(id, 'Tutor', 500 + idx, `tut-${idx}`);
      });
    }

    const filtered = list.filter((m) => {
      if (stabOnly && !m.stab) return false;
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (catFilter !== 'all' && m.category !== catFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.enName || ''} ${m.shortDesc} ${TYPE_META[m.type].pt}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortAsc ? 1 : -1;
    filtered.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
      if (sortBy === 'power') return (a.power - b.power) * dir || a.name.localeCompare(b.name);
      if (sortBy === 'accuracy') return ((a.accuracy || 101) - (b.accuracy || 101)) * dir;
      if (sortBy === 'pp') return (a.pp - b.pp) * dir;
      return (a.learnOrder - b.learnOrder) * dir || a.name.localeCompare(b.name);
    });

    return filtered;
  }, [variant, movesDb, sourceTab, search, typeFilter, catFilter, stabOnly, sortBy, sortAsc]);

  const handleSort = (key: MoveSortKey) => {
    if (sortBy === key) {
      setSortAsc((v) => !v);
    } else {
      setSortBy(key);
      setSortAsc(key === 'learn' || key === 'name');
    }
  };

  const showLearnCol = sourceTab === 'levelUp' || sourceTab === 'all';

  return (
    <div className="panel">
      <div className="moves-controls">
        <div className="subtabs-row" role="tablist" aria-label="Origem dos golpes">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={sourceTab === t.key}
              className={`chip-btn ${sourceTab === t.key ? 'active' : ''}`}
              onClick={() => setSourceTab(t.key)}
            >
              <span>{t.label}</span>
              <span className="chip-count">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="moves-filters-row">
          <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 320 }}>
            <Search size={14} className="search-icon" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar golpe por nome, tipo ou efeito..."
              className="search-input"
              style={{ height: 34, paddingRight: 12, fontSize: '0.82rem' }}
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

          <button
            type="button"
            className={`icon-pill ${stabOnly ? 'active' : ''}`}
            onClick={() => setStabOnly((s) => !s)}
            title="Exibir apenas golpes com bônus STAB (1.5×)"
          >
            <Sparkles size={13} />
            <span>Apenas STAB</span>
          </button>

          <span className="mono" style={{ marginLeft: 'auto', fontSize: '0.76rem', color: 'var(--text-dim)' }}>
            {rows.length} golpes
          </span>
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
                {showLearnCol && (
                  <th className="sortable" onClick={() => handleSort('learn')}>
                    {sourceTab === 'levelUp' ? 'Nível' : 'Origem'}{' '}
                    <ArrowUpDown size={11} style={{ verticalAlign: '-1px' }} />
                  </th>
                )}
                <th className="sortable" onClick={() => handleSort('name')}>
                  Golpe <ArrowUpDown size={11} style={{ verticalAlign: '-1px' }} />
                </th>
                <th>Tipo</th>
                <th>Cat.</th>
                <th className="sortable" onClick={() => handleSort('power')}>
                  Poder <ArrowUpDown size={11} style={{ verticalAlign: '-1px' }} />
                </th>
                <th className="sortable" onClick={() => handleSort('accuracy')}>
                  Prec. <ArrowUpDown size={11} style={{ verticalAlign: '-1px' }} />
                </th>
                <th className="sortable" onClick={() => handleSort('pp')}>
                  PP <ArrowUpDown size={11} style={{ verticalAlign: '-1px' }} />
                </th>
                <th>Efeito</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.rowKey}>
                  {showLearnCol && (
                    <td className="mono" style={{ fontWeight: 800, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                      {m.learnLabel}
                    </td>
                  )}
                  <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                      <span>{m.name}</span>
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
                    </div>
                    {m.enName && m.enName.toLowerCase() !== m.name.toLowerCase() && (
                      <div style={{ fontSize: '0.69rem', fontWeight: 500, color: 'var(--text-dim)' }}>
                        {m.enName}
                      </div>
                    )}
                  </td>
                  <td>
                    <TypeBadge type={m.type} size="sm" />
                  </td>
                  <td>
                    <span className={`cat-badge cat-${m.category}`}>{CAT_LABEL[m.category]}</span>
                  </td>
                  <td className="mono" style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {m.power > 0 ? (
                      <span className="power-cell">
                        <span style={{ minWidth: 26 }}>{m.power}</span>
                        <span className="power-bar-mini" aria-hidden="true">
                          <span
                            style={{
                              width: `${Math.min(100, Math.round((m.power / 140) * 100))}%`,
                              background: powerBarColor(m.power)
                            }}
                          />
                        </span>
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="mono">{m.accuracy > 0 ? `${m.accuracy}%` : '∞'}</td>
                  <td className="mono">{m.pp || '—'}</td>
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.78rem', minWidth: 210 }}>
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
