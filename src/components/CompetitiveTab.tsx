import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Flame,
  Shield,
  Sparkles,
  Swords,
  Target,
  Zap
} from 'lucide-react';
import { TYPE_META } from '../data/typesChart';
import type {
  AbilitiesDatabase,
  ActiveVariant,
  MovesDatabase,
  PokemonDetail,
  PokemonType
} from '../types/pokemon';
import { buildCompetitiveSetup } from '../utils/competitiveEngine';
import { TypeBadge } from './TypeBadge';

interface CompetitiveTabProps {
  pokemon: PokemonDetail;
  variant: ActiveVariant;
  movesDb: MovesDatabase;
  abilitiesDb: AbilitiesDatabase;
  previewTera?: PokemonType | null;
  onSimulateTera?: (type: PokemonType | null) => void;
  onNotify: (msg: string) => void;
}

const TAG_STYLE: Record<string, { bg: string; color: string }> = {
  STAB: { bg: 'rgba(16, 185, 129, 0.18)', color: '#34d399' },
  Cobertura: { bg: 'rgba(56, 189, 248, 0.18)', color: '#38bdf8' },
  Setup: { bg: 'rgba(244, 114, 182, 0.18)', color: '#f472b6' },
  Suporte: { bg: 'rgba(167, 139, 250, 0.18)', color: '#c4b5fd' },
  Prioridade: { bg: 'rgba(251, 191, 36, 0.18)', color: '#fbbf24' }
};

export function CompetitiveTab({
  pokemon,
  variant,
  movesDb,
  abilitiesDb,
  previewTera,
  onSimulateTera,
  onNotify
}: CompetitiveTabProps) {
  const [copied, setCopied] = useState(false);

  const build = useMemo(
    () => buildCompetitiveSetup(pokemon, variant, movesDb, abilitiesDb),
    [pokemon, variant, movesDb, abilitiesDb]
  );

  const handleCopyShowdown = async () => {
    try {
      await navigator.clipboard.writeText(build.showdownExport);
      setCopied(true);
      onNotify('Build copiada no formato Pokémon Showdown!');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Não foi possível copiar automaticamente.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Main Setup Blueprint */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <Swords size={17} style={{ color: 'var(--accent)' }} />
              Setup Competitivo Ideal — {pokemon.name}
              {variant.key !== 'base' ? ` (${variant.label})` : ''}
            </h2>
            <div className="panel-sub">
              Função recomendada: <strong style={{ color: 'var(--text)' }}>{build.role}</strong>
            </div>
          </div>

          <button type="button" className="icon-pill primary" onClick={handleCopyShowdown}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copiado!' : 'Exportar p/ Showdown'}</span>
          </button>
        </div>

        <div className="comp-summary-grid">
          <div className="comp-kpi">
            <span className="comp-kpi-label">Item Segurado (Held Item)</span>
            <span className="comp-kpi-val" style={{ color: 'var(--accent)' }}>
              {build.item.name}
            </span>
            {build.item.enName && build.item.enName !== build.item.name && (
              <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>{build.item.enName}</span>
            )}
            <span className="comp-kpi-desc">{build.item.reason}</span>
          </div>

          <div className="comp-kpi">
            <span className="comp-kpi-label">
              Habilidade Recomendada {build.ability.hidden ? '· Oculta (HA)' : ''}
            </span>
            <span className="comp-kpi-val" style={{ color: 'var(--accent-2)' }}>
              {build.ability.name}
            </span>
            {build.ability.enName && build.ability.enName !== build.ability.name && (
              <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>{build.ability.enName}</span>
            )}
            <span className="comp-kpi-desc">{build.ability.desc}</span>
          </div>

          <div className="comp-kpi">
            <span className="comp-kpi-label">Nature Ideal</span>
            <span className="comp-kpi-val">
              {build.nature.name}
              {build.nature.enName && build.nature.enName !== build.nature.name ? ` (${build.nature.enName})` : ''}{' '}
              <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>
                (+{build.nature.plus} / -{build.nature.minus})
              </span>
            </span>
            <span className="comp-kpi-desc">{build.nature.summary}</span>
          </div>

          <div className="comp-kpi">
            <span className="comp-kpi-label">Distribuição de EVs</span>
            <span className="comp-kpi-val mono" style={{ fontSize: '0.88rem' }}>
              {build.evSpreadText}
            </span>
            <span className="comp-kpi-desc">
              31 IVs nos atributos prioritários (Hyper Training / Bottle Caps no Cobbleverse).
            </span>
          </div>
        </div>
      </div>

      {/* Optimal 4-Move Blueprint */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <Zap size={17} style={{ color: 'var(--warning)' }} />
            Melhores Golpes (Moveset Principal)
          </h3>
          <span className="panel-sub">Selecionados diretamente do learnset real do Cobblemon</span>
        </div>

        <div className="comp-moves-grid">
          {build.moves.map((m, idx) => {
            const tagCol = TAG_STYLE[m.tag] || TAG_STYLE.Cobertura;
            return (
              <div key={m.id} className="comp-move-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontWeight: 800, fontSize: '0.92rem', display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="move-slot-num">0{idx + 1}</span>
                    <span>{m.name}</span>
                    {m.enName && m.enName.toLowerCase() !== m.name.toLowerCase() && (
                      <span style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-dim)', marginLeft: 5 }}>
                        ({m.enName})
                      </span>
                    )}
                  </span>
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: 6,
                      background: tagCol.bg,
                      color: tagCol.color
                    }}
                  >
                    {m.tag}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <TypeBadge type={m.type} size="sm" />
                  <span className={`cat-badge cat-${m.category}`}>
                    {m.category === 'P' ? 'Físico' : m.category === 'S' ? 'Especial' : 'Status'}
                  </span>
                  {m.power > 0 && (
                    <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                      BP {m.power}
                    </span>
                  )}
                  <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                    {m.accuracy > 0 ? `${m.accuracy}%` : '∞'} · {m.source}
                  </span>
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.42 }}>
                  {m.reason}
                </div>
              </div>
            );
          })}
        </div>

        {build.alternatives.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 7, paddingTop: 4 }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
              Alternativas viáveis:
            </span>
            {build.alternatives.map((alt) => (
              <span key={alt.id} className="meta-chip">
                <strong>{alt.name}</strong>
                <span style={{ color: TYPE_META[alt.type].color }}>({TYPE_META[alt.type].pt})</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Stat Projections & Tera Recommendations */}
      <div className="panels-grid">
        <div className="panel span-6">
          <div className="panel-header">
            <h3 className="panel-title">
              <Flame size={17} style={{ color: '#fb923c' }} />
              Projeção de Status &amp; EVs
            </h3>
            <span className="panel-sub">31 IVs + Nature {build.nature.name}</span>
          </div>

          <div className="moves-table-wrap">
            <table className="moves-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Base</th>
                  <th>EV</th>
                  <th>Nv. 50</th>
                  <th>Nv. 100</th>
                </tr>
              </thead>
              <tbody>
                {build.statProjections.map((s) => (
                  <tr key={s.key}>
                    <td style={{ fontWeight: 800 }}>
                      {s.label}
                      {s.natureMod > 1 && <span style={{ color: '#4ade80', marginLeft: 4 }}>▲</span>}
                      {s.natureMod < 1 && <span style={{ color: '#f87171', marginLeft: 4 }}>▼</span>}
                    </td>
                    <td className="mono">{s.base}</td>
                    <td className="mono" style={{ minWidth: 92 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: s.ev > 0 ? 'var(--accent)' : 'var(--text-dim)', fontWeight: s.ev > 0 ? 800 : 400, minWidth: 32 }}>
                          {s.ev > 0 ? `+${s.ev}` : '0'}
                        </span>
                        <span className="power-bar-mini" aria-hidden="true">
                          <span
                            style={{
                              width: `${Math.round((s.ev / 252) * 100)}%`,
                              background: 'var(--accent)'
                            }}
                          />
                        </span>
                      </div>
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>{s.lv50}</td>
                    <td className="mono" style={{ fontWeight: 800, color: 'var(--accent-2)' }}>{s.lv100}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div className="variant-section-title">Máximo Aproveitamento de Dano</div>
            {build.damageTips.map((tip, i) => (
              <div key={i} style={{ fontSize: '0.79rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                • {tip}
              </div>
            ))}
          </div>
        </div>

        <div className="panel span-6">
          <div className="panel-header">
            <h3 className="panel-title">
              <Sparkles size={17} style={{ color: 'var(--purple)' }} />
              Recomendações de Tera Type &amp; Exportação
            </h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {build.teraRecommendations.map((tera, idx) => {
              const isSim = previewTera === tera.type;
              return (
                <div key={idx} className={`tera-card${isSim ? ' active' : ''}`}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <TypeBadge type={tera.type} labelPrefix="Tera" />
                      <span style={{ fontSize: '0.73rem', fontWeight: 800, color: idx === 0 ? '#fb923c' : 'var(--accent)' }}>
                        {tera.role}
                      </span>
                    </div>
                    {onSimulateTera && (
                      <button
                        type="button"
                        className={`chip-btn ${isSim ? 'active' : ''}`}
                        style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                        onClick={() => onSimulateTera(isSim ? null : tera.type)}
                      >
                        {isSim ? 'Simulando ✓' : 'Simular'}
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: '0.8rem', lineHeight: 1.45 }}>{tera.reason}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{tera.weaknessDelta}</div>
                </div>
              );
            })}
          </div>

          {build.synergyTypes.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="variant-section-title">
                <Shield size={12} />
                Tipos Aliados Recomendados (Sinergia Defensiva)
              </div>
              <div className="types-row">
                {build.synergyTypes.map((st) => (
                  <TypeBadge key={st} type={st} size="sm" />
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="variant-section-title">Showdown / Cobblemon Paste</div>
            <pre className="export-pre mono">{build.showdownExport}</pre>
          </div>
        </div>
      </div>

      {/* Coverage vs Weaknesses */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">
              <Target size={17} style={{ color: 'var(--danger)' }} />
              Cobertura contra Fraquezas &amp; Ameaças Elementais
            </h3>
            <div className="panel-sub">
              Melhores golpes de resposta do próprio learnset para neutralizar cada fraqueza (4× e 2×)
            </div>
          </div>
        </div>

        {build.coverage.length === 0 ? (
          <div className="panel-sub">Esta tipagem/habilidade não possui fraquezas diretas!</div>
        ) : (
          <div className="coverage-grid">
            {build.coverage.map((cov) => (
              <div key={cov.weaknessType} className="coverage-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    Contra {TYPE_META[cov.weaknessType].pt}
                  </span>
                  <TypeBadge
                    type={cov.weaknessType}
                    size="sm"
                    multiplier={`${cov.multiplier}×`}
                  />
                </div>

                {cov.bestMoves.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {cov.bestMoves.map((bm) => (
                      <div
                        key={bm.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          fontSize: '0.79rem'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong>{bm.name}</strong>
                          <TypeBadge type={bm.type} size="sm" />
                        </div>
                        <span className="mono" style={{ fontSize: '0.71rem', color: 'var(--text-dim)' }}>
                          BP {bm.power} · {bm.source}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.77rem', color: 'var(--warning)' }}>
                    Sem cobertura direta forte no learnset.
                  </div>
                )}

                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  {cov.synergyTip}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
