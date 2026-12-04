import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  MapPin,
  Ruler,
  Share2,
  Shield,
  Sparkles,
  Star,
  Swords,
  Zap
} from 'lucide-react';
import type { SpriteMode } from '../data/dataStore';
import { TYPE_META, computeDefenseMatchups } from '../data/typesChart';
import type {
  AbilitiesDatabase,
  MovesDatabase,
  PokemonDetail,
  PokemonType
} from '../types/pokemon';
import { buildCompetitiveSetup } from '../utils/competitiveEngine';
import { buildVariantsList, formatDexNum } from '../utils/variantHelpers';
import { CompetitiveTab } from './CompetitiveTab';
import { EvolutionTree } from './EvolutionTree';
import { MovesTab } from './MovesTab';
import { PokemonSprite } from './PokemonSprite';
import { SpawnsTab } from './SpawnsTab';
import { TypeBadge } from './TypeBadge';

type DetailTab = 'overview' | 'moves' | 'spawns' | 'competitive';

interface PokemonDetailViewProps {
  pokemon: PokemonDetail;
  movesDb: MovesDatabase;
  abilitiesDb: AbilitiesDatabase;
  isFav: boolean;
  spriteMode: SpriteMode;
  onBack: () => void;
  onSelectPokemon: (id: number) => void;
  onToggleFav: (id: number) => void;
  onNotify: (msg: string) => void;
}

const STAT_META = [
  { label: 'HP', max: 255 },
  { label: 'Ataque', max: 200 },
  { label: 'Defesa', max: 230 },
  { label: 'Atq. Esp.', max: 200 },
  { label: 'Def. Esp.', max: 230 },
  { label: 'Veloc.', max: 200 }
];

function statBarColor(val: number): string {
  if (val < 50) return '#f87171';
  if (val < 75) return '#fb923c';
  if (val < 100) return '#facc15';
  if (val < 130) return '#4ade80';
  return '#38bdf8';
}

export function PokemonDetailView({
  pokemon,
  movesDb,
  abilitiesDb,
  isFav,
  spriteMode,
  onBack,
  onSelectPokemon,
  onToggleFav,
  onNotify
}: PokemonDetailViewProps) {
  const variants = useMemo(() => buildVariantsList(pokemon), [pokemon]);
  const [selectedVariantKey, setSelectedVariantKey] = useState('base');
  const [isShiny, setIsShiny] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [previewTera, setPreviewTera] = useState<PokemonType | null>(null);
  const [selectedAbilityId, setSelectedAbilityId] = useState<string | undefined>(undefined);
  const [spriteSource, setSpriteSource] = useState<string>('Cobblemon');

  useEffect(() => {
    setSelectedVariantKey('base');
    setIsShiny(false);
    setPreviewTera(null);
    setSelectedAbilityId(undefined);
  }, [pokemon.id]);

  const variant = useMemo(
    () => variants.find((v) => v.key === selectedVariantKey) || variants[0],
    [variants, selectedVariantKey]
  );

  const quickBuild = useMemo(
    () => buildCompetitiveSetup(pokemon, variant, movesDb, abilitiesDb),
    [pokemon, variant, movesDb, abilitiesDb]
  );

  const effectiveDefenseTypes = previewTera ? [previewTera] : variant.types;
  const matchups = useMemo(
    () => computeDefenseMatchups(effectiveDefenseTypes, selectedAbilityId),
    [effectiveDefenseTypes, selectedAbilityId]
  );

  const primaryColor = TYPE_META[variant.types[0]]?.color || '#10b981';
  const secondaryColor = TYPE_META[variant.types[1] || variant.types[0]]?.color || '#38bdf8';

  const regionalVariants = variants.filter((v) => v.category === 'regional');
  const megaVariants = variants.filter((v) => v.category === 'mega');
  const specialVariants = variants.filter((v) => v.category === 'special' || v.category === 'gmax');

  const totalMoves =
    variant.moves.levelUp.length +
    variant.moves.evolution.length +
    variant.moves.tm.length +
    variant.moves.egg.length +
    variant.moves.tutor.length;

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${pokemon.name} — CobbleDex`, url });
      } else {
        await navigator.clipboard.writeText(url);
        onNotify('Link da ficha copiado!');
      }
    } catch {
      // User cancelled share
    }
  };

  const evYieldText = Object.entries(pokemon.evYield)
    .filter(([, v]) => v > 0)
    .map(
      ([k, v]) =>
        `+${v} ${k
          .replace('special_', 'Sp.')
          .replace('defence', 'Def')
          .replace('attack', 'Atk')
          .replace('speed', 'Spe')
          .toUpperCase()}`
    )
    .join(', ');

  return (
    <div className="detail-page">
      <div className="detail-nav">
        <button type="button" className="icon-pill" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>Voltar à Pokédex</span>
        </button>

        <div className="detail-nav-group">
          {pokemon.id > 1 && (
            <button
              type="button"
              className="icon-pill"
              onClick={() => onSelectPokemon(pokemon.id - 1)}
              title="Pokémon Anterior"
            >
              <ChevronLeft size={16} />
              <span className="mono">{formatDexNum(pokemon.id - 1)}</span>
            </button>
          )}
          {pokemon.id < 1025 && (
            <button
              type="button"
              className="icon-pill"
              onClick={() => onSelectPokemon(pokemon.id + 1)}
              title="Próximo Pokémon"
            >
              <span className="mono">{formatDexNum(pokemon.id + 1)}</span>
              <ChevronRight size={16} />
            </button>
          )}
          <button
            type="button"
            className={`icon-pill ${isFav ? 'active' : ''}`}
            onClick={() => onToggleFav(pokemon.id)}
          >
            <Star size={15} fill={isFav ? 'currentColor' : 'none'} />
            <span className="hide-sm">{isFav ? 'Favoritado' : 'Favoritar'}</span>
          </button>
          <button type="button" className="icon-pill" onClick={handleShare} title="Compartilhar">
            <Share2 size={15} />
          </button>
        </div>
      </div>

      <section className="hero-card">
        <div
          className="hero-glow"
          style={{
            background: `radial-gradient(circle at 18% 20%, ${primaryColor}, transparent 55%), radial-gradient(circle at 85% 80%, ${secondaryColor}, transparent 55%)`
          }}
        />

        <div className="hero-grid">
          <div className="hero-visual">
            <div className="hero-sprite-stage">
              <PokemonSprite
                dexId={pokemon.id}
                name={variant.key === 'base' ? pokemon.name : `${pokemon.name} ${variant.label}`}
                cobblemonSlug={variant.cobblemonSlug}
                showdownSlug={variant.showdownSlug}
                shiny={isShiny}
                isBaseForm={variant.key === 'base'}
                mode={spriteMode}
                className="hero-sprite-img"
                eager
                onSourceResolved={(src) => setSpriteSource(src)}
              />
              {isShiny && (
                <span className="shiny-sparkle-badge">
                  <Sparkles size={12} />
                  SHINY
                </span>
              )}
            </div>

            <span className="sprite-source-tag">
              Sprite: <strong>{spriteSource}</strong>
              {isShiny ? ' (Shiny)' : ''}
            </span>
          </div>

          <div className="hero-info">
            <div className="hero-title-row">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="mono" style={{ fontWeight: 800, color: 'var(--text-dim)', fontSize: '0.86rem' }}>
                    {formatDexNum(pokemon.id)} • Gen {pokemon.gen}
                  </span>
                  {pokemon.isLegendary && <span className="mini-tag legend">Lendário</span>}
                  {pokemon.isMythical && <span className="mini-tag legend">Mítico</span>}
                  {pokemon.isParadox && <span className="mini-tag regional">Paradoxo</span>}
                  {pokemon.isUltraBeast && <span className="mini-tag mega">Ultra Beast</span>}
                </div>
                <h1 className="hero-name">
                  {pokemon.name}
                  {variant.key !== 'base' && (
                    <span style={{ fontWeight: 600, fontSize: '0.62em', color: 'var(--text-muted)', marginLeft: 8 }}>
                      ({variant.label})
                    </span>
                  )}
                </h1>
              </div>

              <div className="types-row" style={{ alignItems: 'center' }}>
                {variant.types.map((t) => (
                  <TypeBadge key={t} type={t} />
                ))}
              </div>
            </div>

            <div className="variant-box">
              <div className="variant-section-title">
                <Sparkles size={13} style={{ color: 'var(--accent)' }} />
                Seletor de Variantes &amp; Formas
              </div>

              <div className="variant-pills">
                <button
                  type="button"
                  className={`variant-btn ${variant.key === 'base' ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedVariantKey('base');
                    setPreviewTera(null);
                  }}
                >
                  Normal
                </button>

                <button
                  type="button"
                  className={`variant-btn shiny-btn ${isShiny ? 'active' : ''}`}
                  onClick={() => setIsShiny((v) => !v)}
                >
                  <Sparkles size={13} />
                  <span>Shiny</span>
                </button>

                {regionalVariants.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`variant-btn ${variant.key === f.key ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedVariantKey(f.key);
                      setPreviewTera(null);
                    }}
                  >
                    Regional: {f.label}
                  </button>
                ))}

                {megaVariants.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`variant-btn mega-btn ${variant.key === f.key ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedVariantKey(f.key);
                      setPreviewTera(null);
                    }}
                  >
                    ✦ {f.label}
                  </button>
                ))}

                {specialVariants.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`variant-btn ${variant.key === f.key ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedVariantKey(f.key);
                      setPreviewTera(null);
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="tera-quick-row">
                <span className="variant-section-title" style={{ marginRight: 2 }}>
                  Tera Recomendado:
                </span>
                {quickBuild.teraRecommendations.map((tera, idx) => {
                  const isActive = previewTera === tera.type;
                  return (
                    <button
                      key={`${tera.type}-${idx}`}
                      type="button"
                      className={`chip-btn ${isActive ? 'active' : ''}`}
                      style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                      title={`${tera.role}: ${tera.reason}`}
                      onClick={() => setPreviewTera(isActive ? null : tera.type)}
                    >
                      <span>{idx === 0 ? 'Ofensivo:' : 'Defensivo:'}</span>
                      <strong style={{ color: TYPE_META[tera.type].color }}>
                        {TYPE_META[tera.type].pt}
                      </strong>
                    </button>
                  );
                })}
                {previewTera && (
                  <button
                    type="button"
                    className="chip-btn"
                    style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                    onClick={() => setPreviewTera(null)}
                  >
                    Limpar simulação Tera
                  </button>
                )}
              </div>
            </div>

            <div className="hero-meta-pills">
              <span className="meta-chip">Modelo: <strong>{pokemon.modelSource}</strong></span>
              <span className="meta-chip">Taxa Captura: <strong className="mono">{pokemon.catchRate}</strong></span>
              <span className="meta-chip">Amizade Base: <strong className="mono">{pokemon.baseFriendship}</strong></span>
              {evYieldText && <span className="meta-chip">EV Yield: <strong className="mono">{evYieldText}</strong></span>}
              {pokemon.eggGroups.length > 0 && (
                <span className="meta-chip">Ovos: <strong>{pokemon.eggGroups.join(' / ')}</strong></span>
              )}
            </div>
          </div>
        </div>
      </section>

      <nav className="detail-tabs" aria-label="Seções da ficha do Pokémon">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <Activity size={16} />
          <span>Visão Geral &amp; Evolução</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'moves' ? 'active' : ''}`}
          onClick={() => setActiveTab('moves')}
        >
          <Zap size={16} />
          <span>Ataques</span>
          <span className="tab-count">{totalMoves}</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'spawns' ? 'active' : ''}`}
          onClick={() => setActiveTab('spawns')}
        >
          <MapPin size={16} />
          <span>Spawn (Cobblepedia)</span>
          <span className="tab-count">{pokemon.spawns.length || (pokemon.cobbleverseSpawn ? 1 : 0)}</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'competitive' ? 'active' : ''}`}
          onClick={() => setActiveTab('competitive')}
        >
          <Swords size={16} />
          <span>Competitivo &amp; Build</span>
        </button>
      </nav>

      {activeTab === 'overview' && (
        <div className="panels-grid">
          <div className="panel span-7">
            <div className="panel-header">
              <h2 className="panel-title">
                <Activity size={18} style={{ color: 'var(--accent)' }} />
                Status Base
              </h2>
              <span className="mono" style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--accent)' }}>
                BST {variant.bst}
              </span>
            </div>

            <div className="stats-list">
              {STAT_META.map((meta, idx) => {
                const val = variant.stats[idx];
                const pct = Math.min(100, Math.round((val / meta.max) * 100));
                return (
                  <div key={meta.label} className="stat-row">
                    <span className="stat-name">{meta.label}</span>
                    <span className="stat-val">{val}</span>
                    <div className="stat-track">
                      <div
                        className="stat-fill"
                        style={{ width: `${pct}%`, backgroundColor: statBarColor(val) }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="stat-total-row">
              <span>Total de Status Base (BST)</span>
              <span className="mono" style={{ fontSize: '1.05rem', color: 'var(--accent-2)' }}>
                {variant.bst}
              </span>
            </div>
          </div>

          <div className="panel span-5">
            <div className="panel-header">
              <h2 className="panel-title">
                <Sparkles size={18} style={{ color: 'var(--purple)' }} />
                Habilidades
              </h2>
              <span className="panel-sub">Clique para simular defesa</span>
            </div>

            <div className="abilities-list">
              {variant.abilities.map((ab) => {
                const info = abilitiesDb[ab.id];
                const isSel = selectedAbilityId === ab.id;
                return (
                  <button
                    key={`${ab.id}-${ab.hidden}`}
                    type="button"
                    className={`ability-card ${isSel ? 'selected' : ''}`}
                    onClick={() => setSelectedAbilityId(isSel ? undefined : ab.id)}
                  >
                    <div className="ability-top">
                      <span className="ability-name">{info?.[0] || ab.id}</span>
                      {ab.hidden && <span className="hidden-badge">Habilidade Oculta</span>}
                    </div>
                    <div className="ability-desc">
                      {info?.[1] || 'Habilidade nativa desta espécie no Cobblemon.'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel span-7">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Shield size={18} style={{ color: 'var(--danger)' }} />
                  Fraquezas &amp; Resistências
                </h2>
                <div className="panel-sub">
                  {previewTera
                    ? `Simulando Tera Type: ${TYPE_META[previewTera].pt}`
                    : `Tipagem atual: ${variant.types.map((t) => TYPE_META[t].pt).join(' / ')}`}
                  {selectedAbilityId && abilitiesDb[selectedAbilityId]
                    ? ` • Habilidade: ${abilitiesDb[selectedAbilityId][0]}`
                    : ''}
                </div>
              </div>
            </div>

            <div className="matchup-groups">
              {matchups.quadWeak.length > 0 && (
                <div className="matchup-row">
                  <div className="matchup-label">
                    <span className="mult-chip mult-4x">4×</span>
                    <span>Super Fraco</span>
                  </div>
                  <div className="types-row">
                    {matchups.quadWeak.map((t) => <TypeBadge key={t} type={t} size="sm" />)}
                  </div>
                </div>
              )}

              {matchups.weak.length > 0 && (
                <div className="matchup-row">
                  <div className="matchup-label">
                    <span className="mult-chip mult-2x">2×</span>
                    <span>Fraco</span>
                  </div>
                  <div className="types-row">
                    {matchups.weak.map((t) => <TypeBadge key={t} type={t} size="sm" />)}
                  </div>
                </div>
              )}

              {matchups.resist.length > 0 && (
                <div className="matchup-row">
                  <div className="matchup-label">
                    <span className="mult-chip mult-half">0.5×</span>
                    <span>Resistente</span>
                  </div>
                  <div className="types-row">
                    {matchups.resist.map((t) => <TypeBadge key={t} type={t} size="sm" />)}
                  </div>
                </div>
              )}

              {matchups.quadResist.length > 0 && (
                <div className="matchup-row">
                  <div className="matchup-label">
                    <span className="mult-chip mult-quarter">0.25×</span>
                    <span>Super Resist.</span>
                  </div>
                  <div className="types-row">
                    {matchups.quadResist.map((t) => <TypeBadge key={t} type={t} size="sm" />)}
                  </div>
                </div>
              )}

              {matchups.immune.length > 0 && (
                <div className="matchup-row">
                  <div className="matchup-label">
                    <span className="mult-chip mult-zero">0×</span>
                    <span>Imune</span>
                  </div>
                  <div className="types-row">
                    {matchups.immune.map((t) => <TypeBadge key={t} type={t} size="sm" />)}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="panel span-5">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Ruler size={18} style={{ color: 'var(--accent-2)' }} />
                  Tamanhos Mínimo &amp; Máximo
                </h2>
                <div className="panel-sub">Escala Cobblemon &amp; Size Variations (XXS–XXL)</div>
              </div>
            </div>

            <div className="size-grid">
              <div className="size-box">
                <span className="size-kicker">Mínimo (XXS)</span>
                <span className="size-big">{variant.minM} m</span>
                <span className="size-sub">~{variant.minBlocks} blocos</span>
              </div>
              <div className="size-box highlight">
                <span className="size-kicker">Padrão (M)</span>
                <span className="size-big" style={{ color: 'var(--accent)' }}>{variant.heightM} m</span>
                <span className="size-sub">~{variant.hitboxH} blocos</span>
              </div>
              <div className="size-box">
                <span className="size-kicker">Máximo (XXL)</span>
                <span className="size-big">{variant.maxM} m</span>
                <span className="size-sub">~{variant.maxBlocks} blocos</span>
              </div>
            </div>

            <div className="size-meta-row">
              <span>Peso: <strong className="mono">{variant.weightKg} kg</strong></span>
              <span>Escala Base: <strong className="mono">{variant.baseScale}×</strong></span>
              <span>Hitbox: <strong className="mono">{pokemon.size.hitboxW}×{variant.hitboxH}</strong></span>
            </div>
          </div>

          <div className="panel span-12">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <GitBranch size={18} style={{ color: 'var(--accent)' }} />
                  Linha Evolutiva Completa (Cobblemon / Cobbleverse)
                </h2>
                <div className="panel-sub">
                  Níveis exatos, itens, horários, amizade (≥160), biomas, Linking Cord e condições especiais
                </div>
              </div>
            </div>

            <EvolutionTree
              trees={pokemon.evolutions}
              currentId={pokemon.id}
              spriteMode={spriteMode}
              onSelectPokemon={onSelectPokemon}
            />
          </div>
        </div>
      )}

      {activeTab === 'moves' && <MovesTab variant={variant} movesDb={movesDb} />}

      {activeTab === 'spawns' && <SpawnsTab pokemon={pokemon} onNotify={onNotify} />}

      {activeTab === 'competitive' && (
        <CompetitiveTab
          pokemon={pokemon}
          variant={variant}
          movesDb={movesDb}
          abilitiesDb={abilitiesDb}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
