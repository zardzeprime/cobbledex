import { useMemo, useState } from 'react';
import {
  ALL_TYPES,
  TYPE_META,
  computeDefenseMatchups,
  getAttackMultiplier,
  getTypeLabel
} from '../data/typesChart';
import type { AppLang } from '../data/journeyStore';
import type { DexIndexItem, PokemonType } from '../types/pokemon';
import { fuzzyScorePokemon } from '../utils/fuzzySearch';
import { TypeBadge } from './TypeBadge';
import { TypeIcon } from './TypeIcon';
import { PokemonSprite } from './PokemonSprite';
import type { SpriteMode } from '../data/dataStore';

interface TypeLabViewProps {
  dex: DexIndexItem[];
  lang: AppLang;
  spriteMode: SpriteMode;
  onOpenPokemon: (slug: string) => void;
}

type LabTab = 'interactive' | 'logic' | 'cores';

const DEFENSIVE_ABILITIES: { id: string; labelPt: string; labelEn: string; note: string }[] = [
  { id: '', labelPt: 'Nenhuma habilidade defensiva', labelEn: 'No defensive ability', note: 'Cálculo puro de tipagem' },
  { id: 'levitate', labelPt: 'Levitação (Levitate)', labelEn: 'Levitate', note: 'Terrestre → 0×' },
  { id: 'eartheater', labelPt: 'Comedor de Terra (Earth Eater)', labelEn: 'Earth Eater', note: 'Terrestre → 0× (cura)' },
  { id: 'flashfire', labelPt: 'Fogo Rápido (Flash Fire)', labelEn: 'Flash Fire', note: 'Fogo → 0×' },
  { id: 'waterabsorb', labelPt: 'Absorção de Água (Water Absorb)', labelEn: 'Water Absorb', note: 'Água → 0× (cura)' },
  { id: 'voltabsorb', labelPt: 'Absorção de Volts (Volt Absorb)', labelEn: 'Volt Absorb', note: 'Elétrico → 0× (cura)' },
  { id: 'sapsipper', labelPt: 'Sugador de Seiva (Sap Sipper)', labelEn: 'Sap Sipper', note: 'Planta → 0× (+Atk)' },
  { id: 'thickfat', labelPt: 'Gordura Espessa (Thick Fat)', labelEn: 'Thick Fat', note: 'Fogo & Gelo ×0.5' },
  { id: 'heatproof', labelPt: 'À Prova de Calor (Heatproof)', labelEn: 'Heatproof', note: 'Fogo ×0.5' },
  { id: 'purifyingsalt', labelPt: 'Sal Purificador (Purifying Salt)', labelEn: 'Purifying Salt', note: 'Fantasma ×0.5' },
  { id: 'solidrock', labelPt: 'Rocha Sólida / Filter', labelEn: 'Solid Rock / Filter', note: 'Super Efetivo ×0.75' },
  { id: 'wonderguard', labelPt: 'Guarda Maravilha (Wonder Guard)', labelEn: 'Wonder Guard', note: 'Apenas Super Efetivo acerta' }
];

export function TypeLabView({ dex, lang, spriteMode, onOpenPokemon }: TypeLabViewProps) {
  const [subTab, setSubTab] = useState<LabTab>('interactive');
  const [selectedTypes, setSelectedTypes] = useState<PokemonType[]>(['dragon', 'ground']);
  const [abilityId, setAbilityId] = useState<string>('');
  const [pickedPokemon, setPickedPokemon] = useState<DexIndexItem | null>(null);
  const [pokeSearch, setPokeSearch] = useState('');

  const handleToggleType = (t: PokemonType) => {
    setPickedPokemon(null);
    setSelectedTypes((prev) => {
      if (prev.includes(t)) {
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== t);
      }
      if (prev.length >= 2) return [prev[1], t];
      return [...prev, t];
    });
  };

  const quickPokeMatches = useMemo(() => {
    if (!pokeSearch.trim()) return [];
    return dex
      .map((p) => ({ p, score: fuzzyScorePokemon(p, pokeSearch) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.p);
  }, [dex, pokeSearch]);

  const handlePickPokemon = (p: DexIndexItem) => {
    setPickedPokemon(p);
    setSelectedTypes(p.types);
    const matchingDefAb = (p.abilityIds || []).find((aid) =>
      DEFENSIVE_ABILITIES.some((d) => d.id && d.id === aid)
    );
    setAbilityId(matchingDefAb || '');
    setPokeSearch('');
  };

  const defense = useMemo(
    () => computeDefenseMatchups(selectedTypes, abilityId || undefined),
    [selectedTypes, abilityId]
  );

  // Offensive STAB coverage: best multiplier across the 1 or 2 selected types against each single defending type
  const offensiveSummary = useMemo(() => {
    const superEff: PokemonType[] = [];
    const neutral: PokemonType[] = [];
    const resisted: PokemonType[] = [];
    const immune: PokemonType[] = [];

    for (const defType of ALL_TYPES) {
      let best = 0;
      for (const atkType of selectedTypes) {
        const m = getAttackMultiplier(atkType, [defType]);
        if (m > best) best = m;
      }
      if (best >= 2) superEff.push(defType);
      else if (best === 1) neutral.push(defType);
      else if (best > 0) resisted.push(defType);
      else immune.push(defType);
    }

    // Suggest best 3rd coverage type to hit resisted + immune targets
    const problemTargets = [...resisted, ...immune];
    const coverageSuggestions = ALL_TYPES.filter((t) => !selectedTypes.includes(t))
      .map((cand) => {
        let score = 0;
        let hits = 0;
        for (const target of problemTargets) {
          const m = getAttackMultiplier(cand, [target]);
          if (m >= 2) {
            score += 3;
            hits++;
          } else if (m === 1) {
            score += 0.5;
          }
        }
        return { type: cand, score, hits };
      })
      .filter((c) => c.hits > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    return { superEff, neutral, resisted, immune, coverageSuggestions };
  }, [selectedTypes]);

  return (
    <section className="module-page" aria-label="Academia de Tipagens e Interações">
      <div className="module-hero">
        <div>
          <h1>Academia de Tipagens & Interações (Type Lab)</h1>
          <p>
            Simule qualquer combinação de 1 ou 2 tipos (ou qualquer Pokémon com habilidade defensiva), entenda a lógica memorizável das imunidades e domine os cores defensivos do competitivo.
          </p>
        </div>

        <div className="module-subtabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'interactive'}
            className={`module-subtab${subTab === 'interactive' ? ' active' : ''}`}
            onClick={() => setSubTab('interactive')}
          >
            Laboratório Interativo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'logic'}
            className={`module-subtab${subTab === 'logic' ? ' active' : ''}`}
            onClick={() => setSubTab('logic')}
          >
            Lógica das Imunidades
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'cores'}
            className={`module-subtab${subTab === 'cores' ? ' active' : ''}`}
            onClick={() => setSubTab('cores')}
          >
            STAB, Pivots & Cores
          </button>
        </div>
      </div>

      {subTab === 'interactive' && (
        <div className="typelab-grid">
          {/* Left selector column */}
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div className="panel-head" style={{ marginBottom: 8 }}>
                <h2 style={{ fontSize: '0.96rem' }}>1. Selecione 1 ou 2 Tipos</h2>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setPickedPokemon(null);
                    setSelectedTypes([selectedTypes[0]]);
                  }}
                >
                  Tipo único
                </button>
              </div>
              <div className="typelab-type-grid">
                {ALL_TYPES.map((t) => {
                  const meta = TYPE_META[t];
                  const active = selectedTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      className={`typelab-type-btn${active ? ' selected' : ''}`}
                      style={{
                        color: meta.color,
                        background: active ? meta.bg : undefined,
                        borderColor: active ? meta.border : undefined
                      }}
                      onClick={() => handleToggleType(t)}
                    >
                      <TypeIcon type={t} size={14} />
                      <span>{getTypeLabel(t, lang)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <label
                htmlFor="typelab-poke-input"
                style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 6 }}
              >
                2. Ou carregue qualquer Pokémon
              </label>
              <input
                id="typelab-poke-input"
                type="search"
                className="search-input"
                style={{ paddingLeft: 12 }}
                value={pokeSearch}
                onChange={(e) => setPokeSearch(e.target.value)}
                placeholder="Ex.: Garchomp, Scizor, Gholdengo, #445..."
              />
              {quickPokeMatches.length > 0 && (
                <div className="typelab-picker-list">
                  {quickPokeMatches.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="typelab-picker-item"
                      onClick={() => handlePickPokemon(p)}
                    >
                      <PokemonSprite
                        dexId={p.id}
                        name={p.name}
                        cobblemonSlug={p.slug}
                        showdownSlug={p.slug}
                        implemented={p.implemented}
                        mode={spriteMode}
                        className="evo-sprite"
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                          <span className="mono" style={{ color: 'var(--text-dim)', marginRight: 6 }}>
                            #{String(p.id).padStart(4, '0')}
                          </span>
                          {p.name}
                        </div>
                        <div style={{ display: 'flex', gap: 4, marginTop: 3 }}>
                          {p.types.map((t) => (
                            <TypeBadge key={t} type={t} size="sm" lang={lang} />
                          ))}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {pickedPokemon && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '8px 10px',
                    borderRadius: 9,
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--accent-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <PokemonSprite
                      dexId={pickedPokemon.id}
                      name={pickedPokemon.name}
                      cobblemonSlug={pickedPokemon.slug}
                      showdownSlug={pickedPokemon.slug}
                      implemented={pickedPokemon.implemented}
                      mode={spriteMode}
                      className="evo-sprite"
                    />
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>{pickedPokemon.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        BST <span className="mono">{pickedPokemon.bst}</span> · {pickedPokemon.roleTag}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onOpenPokemon(pickedPokemon.slug)}
                  >
                    Abrir ficha
                  </button>
                </div>
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <label
                htmlFor="typelab-ab-select"
                style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: 6 }}
              >
                3. Simular Habilidade Defensiva
              </label>
              <select
                id="typelab-ab-select"
                className="tb-select"
                value={abilityId}
                onChange={(e) => setAbilityId(e.target.value)}
              >
                {DEFENSIVE_ABILITIES.map((ab) => (
                  <option key={ab.id || 'none'} value={ab.id}>
                    {lang === 'en' ? ab.labelEn : ab.labelPt} — {ab.note}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right live matrix column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="panel">
              <div className="panel-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '1rem' }}>Perfil Defensivo</h2>
                  {selectedTypes.map((t) => (
                    <TypeBadge key={t} type={t} size="lg" lang={lang} />
                  ))}
                  {abilityId && (
                    <span className="pill-badge">
                      {DEFENSIVE_ABILITIES.find((a) => a.id === abilityId)?.labelEn}
                    </span>
                  )}
                </div>
                <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Fraquezas: {defense.quadWeak.length + defense.weak.length} · Resistências/Imun.:{' '}
                  {defense.resist.length + defense.quadResist.length + defense.immune.length}
                </span>
              </div>

              <div className="typelab-tiers">
                {defense.quadWeak.length > 0 && (
                  <div className="typelab-tier-card tier-4x">
                    <div className="typelab-tier-head">
                      <span style={{ color: '#f87171' }}>Fraqueza Crítica (4× Dano)</span>
                      <span className="mono">{defense.quadWeak.length}</span>
                    </div>
                    <div className="typelab-badges-wrap">
                      {defense.quadWeak.map((t) => (
                        <TypeBadge key={t} type={t} lang={lang} multiplier="4×" />
                      ))}
                    </div>
                  </div>
                )}

                <div className="typelab-tier-card tier-2x">
                  <div className="typelab-tier-head">
                    <span style={{ color: '#fb923c' }}>Fraquezas (2× Dano)</span>
                    <span className="mono">{defense.weak.length}</span>
                  </div>
                  <div className="typelab-badges-wrap">
                    {defense.weak.length > 0 ? (
                      defense.weak.map((t) => (
                        <TypeBadge
                          key={t}
                          type={t}
                          lang={lang}
                          multiplier={`${defense.multipliers[t]}×`}
                        />
                      ))
                    ) : (
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>Nenhuma fraqueza 2×.</span>
                    )}
                  </div>
                </div>

                <div className="typelab-tier-card tier-1x">
                  <div className="typelab-tier-head">
                    <span style={{ color: 'var(--text-muted)' }}>Dano Neutro (1×)</span>
                    <span className="mono">{defense.neutral.length}</span>
                  </div>
                  <div className="typelab-badges-wrap">
                    {defense.neutral.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" lang={lang} multiplier="1×" />
                    ))}
                  </div>
                </div>

                <div className="typelab-tier-card tier-05x">
                  <div className="typelab-tier-head">
                    <span style={{ color: '#38bdf8' }}>Resistências (0.5×)</span>
                    <span className="mono">{defense.resist.length}</span>
                  </div>
                  <div className="typelab-badges-wrap">
                    {defense.resist.length > 0 ? (
                      defense.resist.map((t) => (
                        <TypeBadge key={t} type={t} lang={lang} multiplier="0.5×" />
                      ))
                    ) : (
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>Nenhuma resistência 0.5×.</span>
                    )}
                  </div>
                </div>

                {defense.quadResist.length > 0 && (
                  <div className="typelab-tier-card tier-025x">
                    <div className="typelab-tier-head">
                      <span style={{ color: '#4ade80' }}>Resistência Dupla (0.25×)</span>
                      <span className="mono">{defense.quadResist.length}</span>
                    </div>
                    <div className="typelab-badges-wrap">
                      {defense.quadResist.map((t) => (
                        <TypeBadge key={t} type={t} lang={lang} multiplier="0.25×" />
                      ))}
                    </div>
                  </div>
                )}

                <div className="typelab-tier-card tier-0x">
                  <div className="typelab-tier-head">
                    <span style={{ color: '#c084fc' }}>Imunidades (0× — Pivot Grátis!)</span>
                    <span className="mono">{defense.immune.length}</span>
                  </div>
                  <div className="typelab-badges-wrap">
                    {defense.immune.length > 0 ? (
                      defense.immune.map((t) => (
                        <TypeBadge key={t} type={t} lang={lang} multiplier="0×" />
                      ))
                    ) : (
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                        Sem imunidades diretas nesta combinação.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Offensive STAB Coverage */}
            <div className="panel">
              <div className="panel-head">
                <h2 style={{ fontSize: '0.98rem' }}>Alcance Ofensivo STAB (Atacando com estes tipos)</h2>
                <span className="mono" style={{ fontSize: '0.75rem', color: '#4ade80' }}>
                  {offensiveSummary.superEff.length}/18 Super Efetivos
                </span>
              </div>
              <div className="typelab-tiers">
                <div className="typelab-tier-card tier-025x">
                  <div className="typelab-tier-head">
                    <span style={{ color: '#4ade80' }}>Acerta Super Efetivo (2×)</span>
                    <span className="mono">{offensiveSummary.superEff.length}</span>
                  </div>
                  <div className="typelab-badges-wrap">
                    {offensiveSummary.superEff.length > 0 ? (
                      offensiveSummary.superEff.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" lang={lang} multiplier="2×" />
                      ))
                    ) : (
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>Nenhum tipo alvo com 2×.</span>
                    )}
                  </div>
                </div>

                {(offensiveSummary.resisted.length > 0 || offensiveSummary.immune.length > 0) && (
                  <div className="typelab-tier-card tier-2x">
                    <div className="typelab-tier-head">
                      <span style={{ color: '#fb923c' }}>Tipos que resistem ou anulam seus STABs</span>
                      <span className="mono">
                        {offensiveSummary.resisted.length + offensiveSummary.immune.length}
                      </span>
                    </div>
                    <div className="typelab-badges-wrap">
                      {offensiveSummary.immune.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" lang={lang} multiplier="0×" />
                      ))}
                      {offensiveSummary.resisted.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" lang={lang} multiplier="0.5×" />
                      ))}
                    </div>
                    {offensiveSummary.coverageSuggestions.length > 0 && (
                      <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                          Melhor golpe de Cobertura (3º tipo):
                        </span>
                        {offensiveSummary.coverageSuggestions.map((c) => (
                          <TypeBadge
                            key={c.type}
                            type={c.type}
                            size="sm"
                            lang={lang}
                            multiplier={`cobre ${c.hits}`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'logic' && (
        <div className="typelab-edu-grid">
          <article className="typelab-edu-card">
            <h3>
              <TypeIcon type="ghost" size={18} />
              Planos Físicos: Normal, Lutador & Fantasma
            </h3>
            <p>
              Pense em dois planos de existência: o mundo físico comum e o plano espectral. Socos comuns (Normal) e artes marciais físicas (Lutador) simplesmente atravessam um espírito sem causar dano. Em contrapartida, assombrações de Fantasma não conseguem interagir com a simplicidade neutra do tipo Normal.
            </p>
            <div className="typelab-rule-list">
              <div className="typelab-rule-item">
                <TypeBadge type="normal" size="sm" lang={lang} />
                <span>⇄</span>
                <TypeBadge type="ghost" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#c084fc', fontWeight: 800 }}>0× Mútuo</span>
                <span style={{ color: 'var(--text-muted)' }}>Nenhum acerta o outro!</span>
              </div>
              <div className="typelab-rule-item">
                <TypeBadge type="fighting" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="ghost" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#c084fc', fontWeight: 800 }}>0×</span>
                <span style={{ color: 'var(--text-muted)' }}>Golpes físicos de luta não tocam fantasmas (exceto Scrappy).</span>
              </div>
              <div className="typelab-rule-item">
                <TypeBadge type="fighting" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="normal" size="sm" lang={lang} />
                <TypeBadge type="rock" size="sm" lang={lang} />
                <TypeBadge type="steel" size="sm" lang={lang} />
                <TypeBadge type="ice" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#4ade80', fontWeight: 800 }}>2×</span>
                <span style={{ color: 'var(--text-muted)' }}>Disciplina marcial quebra materiais rígidos.</span>
              </div>
            </div>
          </article>

          <article className="typelab-edu-card">
            <h3>
              <TypeIcon type="ground" size={18} />
              Fio Terra & Plano Aéreo: Terra, Elétrico & Voador
            </h3>
            <p>
              Na física elétrica, o solo funciona como aterramento absoluto: eletricidade se dissipa no chão sem causar dano (Terrestre é imune a Elétrico). Por outro lado, terremotos e fissuras no solo jamais atingem quem está voando (Voador ou habilidade Levitate são imunes a Terrestre).
            </p>
            <div className="typelab-rule-list">
              <div className="typelab-rule-item">
                <TypeBadge type="electric" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="ground" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#c084fc', fontWeight: 800 }}>0×</span>
                <span style={{ color: 'var(--text-muted)' }}>Aterramento perfeito — troque um Terrestre em Volt Switch!</span>
              </div>
              <div className="typelab-rule-item">
                <TypeBadge type="ground" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="flying" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#c084fc', fontWeight: 800 }}>0×</span>
                <span style={{ color: 'var(--text-muted)' }}>Quem está no ar ignora Earthquake e Spikes.</span>
              </div>
              <div className="typelab-rule-item">
                <TypeBadge type="electric" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="flying" size="sm" lang={lang} />
                <TypeBadge type="water" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#4ade80', fontWeight: 800 }}>2×</span>
                <span style={{ color: 'var(--text-muted)' }}>Raios nos céus e condutividade na água fecham o triângulo!</span>
              </div>
            </div>
          </article>

          <article className="typelab-edu-card">
            <h3>
              <TypeIcon type="steel" size={18} />
              Tenacidade do Metálico: A Armadura Suprema
            </h3>
            <p>
              Metálico é o melhor tipo defensivo do jogo: sua liga densa resiste a 10 tipos (incluindo Dragão, Fada, Psíquico, Voador, Gelo, Pedra, Planta e Inseto) e é completamente imune a toxinas (Venenoso 0×) porque metal não tem organismo vivo. Só cede ao calor da forja (Fogo), impacto marcial (Lutador) e abalos sísmicos (Terrestre).
            </p>
            <div className="typelab-rule-list">
              <div className="typelab-rule-item">
                <TypeBadge type="poison" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="steel" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#c084fc', fontWeight: 800 }}>0×</span>
                <span style={{ color: 'var(--text-muted)' }}>Imune a dano Venenoso e ao status Toxic/Poison!</span>
              </div>
              <div className="typelab-rule-item">
                <TypeBadge type="fire" size="sm" lang={lang} />
                <TypeBadge type="fighting" size="sm" lang={lang} />
                <TypeBadge type="ground" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="steel" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#f87171', fontWeight: 800 }}>2×</span>
                <span style={{ color: 'var(--text-muted)' }}>Apenas 3 fraquezas — fáceis de cobrir com um parceiro Água ou Voador.</span>
              </div>
            </div>
          </article>

          <article className="typelab-edu-card">
            <h3>
              <TypeIcon type="fairy" size={18} />
              Arquétipos: Fada, Sombrio, Psíquico, Lutador & Inseto
            </h3>
            <p>
              Memorize pelas narrativas clássicas: Psíquico teme os 3 medos humanos básicos (Escuridão/Sombrio, Fantasmas e Insetos) — e truques Sombrios são imunes ao controle mental Psíquico (0×). Já nos contos de fadas, a magia pura da Fada anula Dragões lendários (0×), purifica a malícia do Sombrio e neutraliza a força bruta do Lutador, enquanto o Lutador (herói) derrota o Sombrio (trapaceiro).
            </p>
            <div className="typelab-rule-list">
              <div className="typelab-rule-item">
                <TypeBadge type="psychic" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="dark" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#c084fc', fontWeight: 800 }}>0×</span>
                <span style={{ color: 'var(--text-muted)' }}>Mentes cínicas/sombrias são imunes a ondas psíquicas.</span>
              </div>
              <div className="typelab-rule-item">
                <TypeBadge type="dragon" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="fairy" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#c084fc', fontWeight: 800 }}>0×</span>
                <span style={{ color: 'var(--text-muted)' }}>Fada impede Dragões de travarem Outrage/Draco Meteor impunemente.</span>
              </div>
              <div className="typelab-rule-item">
                <TypeBadge type="poison" size="sm" lang={lang} />
                <TypeBadge type="steel" size="sm" lang={lang} />
                <span>→</span>
                <TypeBadge type="fairy" size="sm" lang={lang} />
                <span className="mono" style={{ color: '#4ade80', fontWeight: 800 }}>2×</span>
                <span style={{ color: 'var(--text-muted)' }}>Ferro frio e poluição são o ponto fraco folclórico das fadas!</span>
              </div>
            </div>
          </article>
        </div>
      )}

      {subTab === 'cores' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Tactical Pillars */}
          <div className="typelab-edu-grid">
            <article className="typelab-edu-card">
              <h3>STAB (Same-Type Attack Bonus)</h3>
              <p>
                Sempre que um Pokémon usa um golpe do <strong>mesmo tipo</strong> que o seu, o dano é multiplicado por <strong className="mono" style={{ color: '#4ade80' }}>1.5×</strong> (ou <strong className="mono" style={{ color: '#fbbf24' }}>2.0×</strong> com Terastallize / Adaptability). Um Flamethrower de 90 de poder em um Pokémon Fogo causa efetivamente <strong>135 de poder</strong>!
              </p>
              <div className="typelab-rule-item">
                <strong>Regra de Ouro:</strong> Priorize 1 STAB confiável por tipo do Pokémon e use os slots restantes para Cobertura ou Setup/Utilidade.
              </div>
            </article>

            <article className="typelab-edu-card">
              <h3>Cobertura (Coverage) & Combos Neutros</h3>
              <p>
                Cobertura são golpes de outros tipos usados para derrubar os counters que resistem aos seus STABs. Algumas duplas de golpes acertam quase todos os 1.025 Pokémon ao menos de forma neutra:
              </p>
              <div className="typelab-rule-list">
                <div className="typelab-rule-item">
                  <strong>BoltBeam:</strong>
                  <TypeBadge type="electric" size="sm" lang={lang} /> + <TypeBadge type="ice" size="sm" lang={lang} />
                  <span style={{ color: 'var(--text-muted)' }}>Gelo derruba Terrestre/Planta/Dragão que param Elétrico.</span>
                </div>
                <div className="typelab-rule-item">
                  <strong>EdgeQuake:</strong>
                  <TypeBadge type="rock" size="sm" lang={lang} /> + <TypeBadge type="ground" size="sm" lang={lang} />
                  <span style={{ color: 'var(--text-muted)' }}>Pedra derruba Voador/Inseto imunes ou resistentes a Terrestre.</span>
                </div>
                <div className="typelab-rule-item">
                  <strong>Ghost + Fighting:</strong>
                  <TypeBadge type="ghost" size="sm" lang={lang} /> + <TypeBadge type="fighting" size="sm" lang={lang} />
                  <span style={{ color: 'var(--text-muted)' }}>Cobertura neutra quase perfeita (Lutador acerta Normal e Sombrio).</span>
                </div>
              </div>
            </article>

            <article className="typelab-edu-card" style={{ gridColumn: '1 / -1' }}>
              <h3>Pivots de Imunidade (0× Switch-Ins)</h3>
              <p>
                Em batalhas difíceis do Cobbleverse ou PvP competitivo, trocar para um Pokémon <strong>imune (0×)</strong> ao golpe previsto do adversário gera um turno completamente grátis — sem perder HP — para aplicar setup, colocar Stealth Rock ou forçar outra troca. Um time sólido busca ter pelo menos <strong>2 a 3 imunidades distintas</strong> (especialmente contra Terrestre, Elétrico, Fantasma/Normal ou Dragão).
              </p>
            </article>
          </div>

          {/* Classic Defensive Cores */}
          <div className="typelab-core-cards">
            <div className="typelab-core-card">
              <div className="typelab-core-triangle">
                <TypeBadge type="fire" lang={lang} />
                <TypeBadge type="water" lang={lang} />
                <TypeBadge type="grass" lang={lang} />
                <strong className="display-font" style={{ marginLeft: 'auto', fontSize: '0.9rem' }}>
                  Core F/W/G (Clássico)
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                O triângulo elemental mais equilibrado para campanhas e competitivo: <strong>Água</strong> absorve Fogo e Pedra para Planta/Fogo; <strong>Planta</strong> entra em Água e Terrestre; <strong>Fogo</strong> derrete Metálico, Gelo e Planta que travam Água.
              </p>
              <div style={{ fontSize: '0.75rem', color: 'var(--accent-bright)' }}>
                Exemplos Cobbleverse: Charizard / Swampert / Ferrothorn · Arcanine / Gyarados / Venusaur
              </div>
            </div>

            <div className="typelab-core-card">
              <div className="typelab-core-triangle">
                <TypeBadge type="dragon" lang={lang} />
                <TypeBadge type="fairy" lang={lang} />
                <TypeBadge type="steel" lang={lang} />
                <strong className="display-font" style={{ marginLeft: 'auto', fontSize: '0.9rem' }}>
                  Fantasy Core (D/F/S)
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                O core defensivo mais forte da era moderna: <strong>Fada</strong> traz imunidade a Dragão; <strong>Metálico</strong> traz imunidade a Veneno e resiste Gelo/Fada; <strong>Dragão</strong> absorve Fogo, Água, Planta e Elétrico para o parceiro Metálico.
              </p>
              <div style={{ fontSize: '0.75rem', color: 'var(--accent-bright)' }}>
                Exemplos Cobbleverse: Garchomp / Gardevoir / Corviknight · Dragapult / Togekiss / Metagross
              </div>
            </div>

            <div className="typelab-core-card">
              <div className="typelab-core-triangle">
                <TypeBadge type="steel" lang={lang} />
                <TypeBadge type="ghost" lang={lang} />
                <TypeBadge type="dark" lang={lang} />
                <strong className="display-font" style={{ marginLeft: 'auto', fontSize: '0.9rem' }}>
                  Core de Imunidades (S/G/D)
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                Reúne <strong>4 imunidades naturais</strong> (Normal, Lutador, Psíquico e Veneno) com controle absoluto de Rapid Spin (bloqueado por Fantasma) e punição de itens com Knock Off (Sombrio).
              </p>
              <div style={{ fontSize: '0.75rem', color: 'var(--accent-bright)' }}>
                Exemplos Cobbleverse: Scizor / Gengar / Tyranitar · Kingambit / Gholdengo / Corviknight
              </div>
            </div>

            <div className="typelab-core-card">
              <div className="typelab-core-triangle">
                <TypeBadge type="fighting" lang={lang} />
                <TypeBadge type="psychic" lang={lang} />
                <TypeBadge type="dark" lang={lang} />
                <strong className="display-font" style={{ marginLeft: 'auto', fontSize: '0.9rem' }}>
                  Core Ofensivo (F/P/D)
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                Focado em pressão ofensiva constante e quebra de muralhas: <strong>Lutador</strong> elimina Sombrios e Metálicos; <strong>Psíquico</strong> pune Venenosos e Lutadores; <strong>Sombrio</strong> garante imunidade a Psíquico e controla Fantasmas.
              </p>
              <div style={{ fontSize: '0.75rem', color: 'var(--accent-bright)' }}>
                Exemplos Cobbleverse: Lucario / Alakazam / Weavile · Gallade / Umbreon / Annihilape
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
