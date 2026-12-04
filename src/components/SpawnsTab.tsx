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
import { copyToClipboard, getRarityInfo } from '../utils/formatters';

interface SpawnsTabProps {
  pokemon: PokemonDetail;
  onFilterBiome: (biomeName: string) => void;
}

export function SpawnsTab({ pokemon, onFilterBiome }: SpawnsTabProps) {
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const handleCopy = async (cmd: string) => {
    const ok = await copyToClipboard(cmd);
    if (ok) {
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd((cur) => (cur === cmd ? null : cur)), 2000);
    }
  };

  const cv = pokemon.cobbleverseSpawn;
  const cvRarity = cv?.rarity ? getRarityInfo(cv.rarity) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Cobbleverse Official Reference Card */}
      {cv && (
        <div className="section-card">
          <div className="section-head">
            <h2 className="section-title">
              <Sparkles size={18} color="var(--accent-2)" />
              Cobbleverse — Referência Oficial do Modpack
            </h2>
            {cvRarity && (
              <span className={`rarity-dot rarity-${cvRarity.tier}`}>{cvRarity.label}</span>
            )}
          </div>

          <div className="comp-summary-grid">
            <div className="comp-box">
              <span className="comp-box-label">Biomas / Local no Cobbleverse</span>
              <span className="comp-box-val">{cv.spawn || 'Evento / Evolução / Estrutura'}</span>
            </div>
            <div className="comp-box">
              <span className="comp-box-label">Fonte do Modelo 3D</span>
              <span className="comp-box-val">{cv.model || pokemon.modelSource || 'Cobblemon'}</span>
            </div>
            {cv.condition && (
              <div className="comp-box">
                <span className="comp-box-label">Condição Especial</span>
                <span className="comp-box-val" style={{ fontSize: '0.88rem' }}>
                  {cv.condition}
                </span>
              </div>
            )}
            {cv.formsNote && (
              <div className="comp-box">
                <span className="comp-box-label">Nota sobre Formas</span>
                <span className="comp-box-val" style={{ fontSize: '0.88rem' }}>
                  {cv.formsNote}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cobbleverse Special Walkthrough Guides (Structures, Legendaries, Quests) */}
      {pokemon.cobbleverseGuides.length > 0 && (
        <div className="section-card">
          <h2 className="section-title">
            <Compass size={18} color="var(--accent)" />
            Guias de Encontro &amp; Estruturas no Cobbleverse
          </h2>
          {pokemon.cobbleverseGuides.map((guide, idx) => (
            <div key={idx} className="guide-card">
              <strong style={{ fontSize: '0.96rem' }}>{guide.title}</strong>
              <ol className="guide-steps">
                {guide.steps.map((step, sIdx) => (
                  <li key={sIdx}>{step}</li>
                ))}
              </ol>
              {guide.commands.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  {guide.commands.map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      className="cmd-chip mono"
                      onClick={() => handleCopy(cmd)}
                      title="Copiar comando para usar no Minecraft"
                    >
                      <span>{cmd}</span>
                      {copiedCmd === cmd ? <Check size={14} color="var(--accent)" /> : <Copy size={14} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Detailed Cobblepedia World Spawn Pool */}
      <div className="section-card">
        <div className="section-head">
          <h2 className="section-title">
            <Trees size={18} color="var(--accent)" />
            Spawns Naturais no Minecraft (Cobblepedia)
          </h2>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {pokemon.spawns.length} regra(s) de spawn
          </span>
        </div>

        {pokemon.spawns.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 16px' }}>
            <MapPin size={22} />
            <p style={{ margin: 0, fontWeight: 700, color: 'var(--text)' }}>
              Sem spawn natural selvagem padrão no Cobblemon.
            </p>
            <p style={{ margin: 0, fontSize: '0.84rem' }}>
              {cv?.spawn
                ? `No modpack Cobbleverse, procure em: ${cv.spawn}${cv.condition ? ` (${cv.condition})` : ''}.`
                : 'Normalmente obtido por evolução, ressurreição de fóssil, evento ou estrutura especial do Cobbleverse.'}
            </p>
          </div>
        ) : (
          <div className="spawn-grid">
            {pokemon.spawns.map((sp) => {
              const r = getRarityInfo(sp.bucket);
              return (
                <article key={sp.id} className="spawn-card">
                  <div className="spawn-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className={`rarity-dot rarity-${r.tier}`}>{r.label}</span>
                      {sp.form && <span className="mini-tag regional">{sp.form}</span>}
                    </div>
                    <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      Nv. {sp.level || '—'} · Peso {sp.weight}
                    </span>
                  </div>

                  <div>
                    <div className="filter-label" style={{ marginBottom: 5 }}>
                      Biomas
                    </div>
                    <div className="biome-chips">
                      {sp.biomes.length > 0 ? (
                        sp.biomes.map((b) => (
                          <span key={b} className="biome-chip">
                            {b}
                          </span>
                        ))
                      ) : (
                        <span className="biome-chip">Qualquer bioma compatível</span>
                      )}
                    </div>
                  </div>

                  <div className="spawn-meta-grid">
                    <div className="spawn-meta-item">
                      <Clock size={14} color="var(--accent-2)" />
                      <span>
                        Horário: <strong>{sp.time || 'Qualquer'}</strong>
                      </span>
                    </div>
                    <div className="spawn-meta-item">
                      <CloudRain size={14} color="var(--accent-2)" />
                      <span>
                        Clima: <strong>{sp.weather || 'Qualquer'}</strong>
                      </span>
                    </div>
                    <div className="spawn-meta-item" style={{ gridColumn: '1 / -1' }}>
                      <Layers size={14} color="var(--accent)" />
                      <span>
                        Contexto: <strong>{sp.context || 'Solo (Terrestre)'}</strong>
                      </span>
                    </div>
                  </div>

                  {sp.extras.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {sp.extras.map((ex, i) => (
                        <span
                          key={i}
                          className="mini-tag"
                          style={{ textTransform: 'none', fontWeight: 600, fontSize: '0.7rem' }}
                        >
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
                        borderTop: '1px solid var(--border)',
                        paddingTop: 6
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

      {/* Drops in Cobblemon */}
      {pokemon.drops.length > 0 && (
        <div className="section-card">
          <div className="section-head">
            <h2 className="section-title">
              <Gift size={18} color="var(--gold)" />
              Drops ao Derrotar / Capturar no Cobblemon
            </h2>
            <button
              type="button"
              className="chip"
              onClick={() => {
                const firstBiome = pokemon.spawns[0]?.biomes[0];
                if (firstBiome) onFilterBiome(firstBiome);
              }}
              style={{ display: 'none' }}
              aria-hidden="true"
            />
          </div>
          <div className="comp-summary-grid">
            {pokemon.drops.map((d, idx) => (
              <div key={idx} className="comp-box">
                <span className="comp-box-val">{d.item}</span>
                <span className="comp-box-sub mono">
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
