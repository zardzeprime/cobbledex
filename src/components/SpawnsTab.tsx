import {
  Check,
  Clock,
  CloudRain,
  Compass,
  Copy,
  Gift,
  Layers,
  MapPin,
  Sparkles,
  Trees
} from 'lucide-react';
import { useState } from 'react';
import type { PokemonDetail } from '../types/pokemon';
import { RARITY_META } from '../utils/variantHelpers';

interface SpawnsTabProps {
  pokemon: PokemonDetail;
  onNotify: (msg: string) => void;
}

function getRarityMeta(bucket: string) {
  const b = (bucket || '').toLowerCase();
  if (b.includes('ultra')) return RARITY_META['ultra-rare'];
  if (b.includes('uncommon')) return RARITY_META.uncommon;
  if (b.includes('rare')) return RARITY_META.rare;
  return RARITY_META.common;
}

export function SpawnsTab({ pokemon, onNotify }: SpawnsTabProps) {
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      onNotify(`Comando copiado: ${cmd}`);
      setTimeout(() => setCopiedCmd((cur) => (cur === cmd ? null : cur)), 2000);
    } catch {
      onNotify('Não foi possível copiar o comando automaticamente.');
    }
  };

  const cv = pokemon.cobbleverseSpawn;
  const cvRarity = cv?.rarity ? getRarityMeta(cv.rarity) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Cobbleverse Official Modpack Reference */}
      {cv && (
        <div className="cv-banner">
          <div className="panel-header">
            <h2 className="panel-title">
              <Sparkles size={18} style={{ color: 'var(--accent-2)' }} />
              Cobbleverse — Tabela Oficial do Modpack
            </h2>
            {cvRarity && <span className={`rarity-pill ${cvRarity.cls}`}>{cvRarity.label}</span>}
          </div>

          <div className="comp-summary-grid">
            <div className="comp-kpi">
              <span className="comp-kpi-label">Biomas / Spawn no Cobbleverse</span>
              <strong style={{ fontSize: '0.9rem' }}>
                {cv.spawn || 'Estrutura / Evolução / Evento'}
              </strong>
            </div>
            <div className="comp-kpi">
              <span className="comp-kpi-label">Fonte do Modelo 3D</span>
              <strong style={{ fontSize: '0.9rem' }}>
                {cv.model || pokemon.modelSource || 'Cobblemon'}
              </strong>
            </div>
            {cv.condition && (
              <div className="comp-kpi">
                <span className="comp-kpi-label">Condição Específica</span>
                <strong style={{ fontSize: '0.86rem' }}>{cv.condition}</strong>
              </div>
            )}
            {cv.formsNote && (
              <div className="comp-kpi">
                <span className="comp-kpi-label">Observação de Formas</span>
                <strong style={{ fontSize: '0.86rem' }}>{cv.formsNote}</strong>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Special Cobbleverse Guides (Structures, Bosses, Legendaries) */}
      {pokemon.cobbleverseGuides.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                <Compass size={18} style={{ color: 'var(--warning)' }} />
                Guias Especiais de Encontro no Cobbleverse
              </h2>
              <div className="panel-sub">
                Passo a passo de estruturas, itens e comandos do modpack
              </div>
            </div>
          </div>

          {pokemon.cobbleverseGuides.map((guide, gIdx) => (
            <div key={gIdx} className="cv-guide-card">
              <strong style={{ fontSize: '0.96rem' }}>{guide.title}</strong>
              <ol
                style={{
                  margin: 0,
                  paddingLeft: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  fontSize: '0.84rem',
                  lineHeight: 1.45
                }}
              >
                {guide.steps.map((step, sIdx) => (
                  <li key={sIdx}>{step}</li>
                ))}
              </ol>

              {guide.commands.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {guide.commands.map((cmd) => (
                    <div key={cmd} className="cmd-box">
                      <span>{cmd}</span>
                      <button
                        type="button"
                        className="icon-pill"
                        style={{ height: 28, padding: '0 9px', fontSize: '0.74rem' }}
                        onClick={() => handleCopyCommand(cmd)}
                      >
                        {copiedCmd === cmd ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedCmd === cmd ? 'Copiado' : 'Copiar'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Cobblepedia World Spawn Pool */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <Trees size={18} style={{ color: 'var(--accent)' }} />
              Spawns Naturais no Minecraft (Estilo Cobblepedia)
            </h2>
            <div className="panel-sub">
              Biomas exatos, raridade, faixa de nível, horário, clima e condições de encontro
            </div>
          </div>
          <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {pokemon.spawns.length} regra(s)
          </span>
        </div>

        {pokemon.spawns.length === 0 ? (
          <div className="empty-state" style={{ padding: '26px 16px' }}>
            <MapPin size={22} style={{ color: 'var(--text-dim)' }} />
            <strong>Sem spawn selvagem padrão no Cobblemon</strong>
            <span style={{ fontSize: '0.84rem' }}>
              {cv?.spawn
                ? `No Cobbleverse, procure em: ${cv.spawn}${cv.condition ? ` (${cv.condition})` : ''}.`
                : 'Obtido por evolução, ressurreição de fóssil, troca, evento ou estrutura exclusiva do Cobbleverse.'}
            </span>
          </div>
        ) : (
          <div className="spawn-cards-grid">
            {pokemon.spawns.map((sp) => {
              const r = getRarityMeta(sp.bucket);
              return (
                <article key={sp.id} className="spawn-card">
                  <div className="spawn-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className={`rarity-pill ${r.cls}`}>{r.label}</span>
                      {sp.form && <span className="tag-badge tag-regional">{sp.form}</span>}
                    </div>
                    <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      Nv. {sp.level || '—'} · Peso {sp.weight}
                    </span>
                  </div>

                  <div className="biome-chips">
                    {sp.biomes.length > 0 ? (
                      sp.biomes.map((b) => (
                        <span key={b} className="biome-chip">
                          {b}
                        </span>
                      ))
                    ) : (
                      <span className="biome-chip">Bioma compatível</span>
                    )}
                  </div>

                  <div className="spawn-meta-grid">
                    <div className="spawn-meta-item">
                      <span className="spawn-meta-label">
                        <Clock size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                        Horário
                      </span>
                      <span className="spawn-meta-value">{sp.time || 'Qualquer'}</span>
                    </div>

                    <div className="spawn-meta-item">
                      <span className="spawn-meta-label">
                        <CloudRain size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                        Clima
                      </span>
                      <span className="spawn-meta-value">{sp.weather || 'Qualquer'}</span>
                    </div>

                    <div className="spawn-meta-item" style={{ gridColumn: '1 / -1' }}>
                      <span className="spawn-meta-label">
                        <Layers size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                        Contexto de Encontro
                      </span>
                      <span className="spawn-meta-value">{sp.context || 'Solo (Terrestre)'}</span>
                    </div>
                  </div>

                  {sp.extras.length > 0 && (
                    <div className="biome-chips">
                      {sp.extras.map((ex, idx) => (
                        <span key={idx} className="extra-chip">
                          {ex}
                        </span>
                      ))}
                    </div>
                  )}

                  {sp.biomeTags.length > 0 && (
                    <div
                      className="mono"
                      style={{
                        fontSize: '0.68rem',
                        color: 'var(--text-dim)',
                        wordBreak: 'break-all',
                        paddingTop: 6,
                        borderTop: '1px solid var(--border)'
                      }}
                    >
                      {sp.biomeTags.join(' · ')}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Drops */}
      {pokemon.drops.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Gift size={18} style={{ color: 'var(--warning)' }} />
              Drops no Cobblemon
            </h2>
          </div>

          <div className="comp-summary-grid">
            {pokemon.drops.map((d, idx) => (
              <div key={idx} className="comp-kpi">
                <strong style={{ fontSize: '0.9rem' }}>{d.item}</strong>
                <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Qtd: {d.qty} · Chance: {d.chance}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
