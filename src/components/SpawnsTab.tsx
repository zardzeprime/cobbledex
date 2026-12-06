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
import type { PokemonDetail, PokemonDrop } from '../types/pokemon';
import { RARITY_META } from '../utils/variantHelpers';
import { MinecraftDropsGrid } from './MinecraftDropsGrid';

interface SpawnsTabProps {
  pokemon: PokemonDetail;
  activeDrops?: PokemonDrop[];
  onFilterBiome?: (biome: string) => void;
  onSearchDrop?: (itemName: string) => void;
  onNotify: (msg: string) => void;
}

function getRarityMeta(bucket: string) {
  const b = (bucket || '').toLowerCase();
  if (b.includes('ultra')) return RARITY_META['ultra-rare'];
  if (b.includes('uncommon')) return RARITY_META.uncommon;
  if (b.includes('rare')) return RARITY_META.rare;
  return RARITY_META.common;
}

export function SpawnsTab({ pokemon, activeDrops, onFilterBiome, onSearchDrop, onNotify }: SpawnsTabProps) {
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Cobbleverse Official Modpack Reference */}
      {cv && (
        <div className="cv-banner">
          <div className="panel-header">
            <h2 className="panel-title">
              <Sparkles size={17} style={{ color: 'var(--accent-2)' }} />
              Cobbleverse — Tabela Oficial do Modpack
            </h2>
            {cvRarity && <span className={`rarity-pill ${cvRarity.cls}`}>{cvRarity.label}</span>}
          </div>

          <div className="comp-summary-grid">
            <div className="comp-kpi">
              <span className="comp-kpi-label">Biomas / Local no Cobbleverse</span>
              <strong style={{ fontSize: '0.88rem' }}>
                {cv.spawn || 'Estrutura / Evolução / Evento'}
              </strong>
            </div>
            <div className="comp-kpi">
              <span className="comp-kpi-label">Fonte do Modelo 3D</span>
              <strong style={{ fontSize: '0.88rem' }}>
                {cv.model || pokemon.modelSource || 'Cobblemon'}
              </strong>
            </div>
            {cv.condition && (
              <div className="comp-kpi">
                <span className="comp-kpi-label">Condição Específica</span>
                <strong style={{ fontSize: '0.84rem' }}>{cv.condition}</strong>
              </div>
            )}
            {cv.formsNote && (
              <div className="comp-kpi">
                <span className="comp-kpi-label">Observação de Formas</span>
                <strong style={{ fontSize: '0.84rem' }}>{cv.formsNote}</strong>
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
                <Compass size={17} style={{ color: 'var(--warning)' }} />
                Guias Especiais de Encontro no Cobbleverse
              </h2>
              <div className="panel-sub">
                Passo a passo de estruturas, chefes, itens e comandos copiáveis no Minecraft
              </div>
            </div>
          </div>

          {pokemon.cobbleverseGuides.map((guide, gIdx) => (
            <div key={gIdx} className="cv-guide-card">
              <strong style={{ fontSize: '0.94rem' }}>{guide.title}</strong>
              <ol
                style={{
                  margin: 0,
                  paddingLeft: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  fontSize: '0.83rem',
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
                        style={{ height: 27, padding: '0 9px', fontSize: '0.72rem' }}
                        onClick={() => handleCopyCommand(cmd)}
                      >
                        {copiedCmd === cmd ? <Check size={12} /> : <Copy size={12} />}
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
              <Trees size={17} style={{ color: 'var(--accent)' }} />
              Spawns Naturais no Minecraft (Estilo Cobblepedia)
            </h2>
            <div className="panel-sub">
              Clique em qualquer bioma para ver todos os Pokémon que aparecem nele
            </div>
          </div>
          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {pokemon.spawns.length > 0
              ? `${pokemon.spawns.length} regra(s)`
              : cv?.spawn
              ? '1 regra (Cobbleverse)'
              : '0 regras'}
          </span>
        </div>

        {pokemon.spawns.length === 0 ? (
          cv?.spawn ? (
            <div className="spawn-cards-grid">
              <article className="spawn-card">
                <div className="spawn-card-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {cvRarity && <span className={`rarity-pill ${cvRarity.cls}`}>{cvRarity.label}</span>}
                    <span className="mini-tag regional">
                      Cobbleverse · {cv.model || pokemon.modelSource || 'Modpack'}
                    </span>
                  </div>
                  <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    Spawn do Modpack
                  </span>
                </div>

                <div className="biome-chips">
                  {cv.spawn
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((b) =>
                      onFilterBiome ? (
                        <button
                          key={b}
                          type="button"
                          className="biome-chip"
                          onClick={() => onFilterBiome(b)}
                          title={`Filtrar Pokédex por ${b}`}
                        >
                          {b}
                        </button>
                      ) : (
                        <span key={b} className="biome-chip">
                          {b}
                        </span>
                      )
                    )}
                </div>

                <div className="spawn-meta-grid">
                  <div className="spawn-meta-item">
                    <span className="spawn-meta-label">
                      <Clock size={11} />
                      Horário / Condição
                    </span>
                    <span className="spawn-meta-value">{cv.condition || 'Qualquer (via modpack)'}</span>
                  </div>
                  <div className="spawn-meta-item">
                    <span className="spawn-meta-label">
                      <Layers size={11} />
                      Origem no Cobbleverse
                    </span>
                    <span className="spawn-meta-value">{cv.model || 'Cobbleverse Addon'}</span>
                  </div>
                </div>

                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  Adicionado no modpack <strong>Cobbleverse</strong> (não presente nos spawns padrão do Cobblemon base).
                  Para atrair spawns <strong>Ultra-Raros</strong>, use <em>Poké Snacks</em> no bioma indicado.
                </div>
              </article>
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '26px 16px' }}>
              <MapPin size={22} style={{ color: 'var(--text-dim)' }} />
              <strong>Sem spawn selvagem direto</strong>
              <span style={{ fontSize: '0.83rem' }}>
                Obtido por evolução, ressurreição de fóssil, troca, evento ou estrutura exclusiva do Cobbleverse.
              </span>
            </div>
          )
        ) : (
          <div className="spawn-cards-grid">
            {pokemon.spawns.map((sp) => {
              const r = getRarityMeta(sp.bucket);
              return (
                <article key={sp.id} className="spawn-card">
                  <div className="spawn-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className={`rarity-pill ${r.cls}`}>{r.label}</span>
                      {sp.form && <span className="mini-tag regional">{sp.form}</span>}
                    </div>
                    <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                      Nv. {sp.level || '—'} · Peso {sp.weight}
                    </span>
                  </div>

                  <div className="biome-chips">
                    {sp.biomes.length > 0 ? (
                      sp.biomes.map((b) =>
                        onFilterBiome ? (
                          <button
                            key={b}
                            type="button"
                            className="biome-chip"
                            onClick={() => onFilterBiome(b)}
                            title={`Filtrar Pokédex pelo bioma ${b}`}
                          >
                            {b}
                          </button>
                        ) : (
                          <span key={b} className="biome-chip">
                            {b}
                          </span>
                        )
                      )
                    ) : (
                      <span className="biome-chip">Bioma compatível</span>
                    )}
                  </div>

                  <div className="spawn-meta-grid">
                    <div className="spawn-meta-item">
                      <span className="spawn-meta-label">
                        <Clock size={11} />
                        Horário
                      </span>
                      <span className="spawn-meta-value">{sp.time || 'Qualquer'}</span>
                    </div>

                    <div className="spawn-meta-item">
                      <span className="spawn-meta-label">
                        <CloudRain size={11} />
                        Clima
                      </span>
                      <span className="spawn-meta-value">{sp.weather || 'Qualquer'}</span>
                    </div>

                    <div className="spawn-meta-item" style={{ gridColumn: '1 / -1' }}>
                      <span className="spawn-meta-label">
                        <Layers size={11} />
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
                        fontSize: '0.67rem',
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

      {/* Drops (Minecraft Inventory Slots) */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <Gift size={17} style={{ color: 'var(--warning)' }} />
              Drops no Minecraft / Cobblemon
            </h2>
          </div>
          <span className="pixel-font" style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>
            {(activeDrops || pokemon.drops).length} ITEM(NS)
          </span>
        </div>

        <MinecraftDropsGrid
          drops={activeDrops || pokemon.drops}
          dropsAmount={pokemon.dropsAmount}
          onSearchDrop={onSearchDrop}
        />
      </div>
    </div>
  );
}
