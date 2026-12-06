import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gem,
  Gift,
  GitBranch,
  MapPin,
  Plus,
  Ruler,
  Share2,
  Shield,
  Sparkles,
  Star,
  Swords,
  Target,
  Zap
} from 'lucide-react';
import type { SpriteMode } from '../data/dataStore';
import { extractMinEvolutionLevel, type JourneySettings } from '../data/journeyStore';
import { ALL_TYPES, TYPE_META, computeDefenseMatchups, getTypeLabel } from '../data/typesChart';
import type {
  AbilitiesDatabase,
  ActiveVariant,
  MovesDatabase,
  PokemonDetail,
  PokemonType
} from '../types/pokemon';
import { getBiomePedestal } from '../utils/biomeTheme';
import { buildCompetitiveSetup } from '../utils/competitiveEngine';
import { buildVariantsList, formatDexNum } from '../utils/variantHelpers';
import { CatchRateCalculator } from './CatchRateCalculator';
import { ClassificationBadges } from './ClassificationPopover';
import { CompetitiveTab } from './CompetitiveTab';
import { EvolutionTree } from './EvolutionTree';
import { MinecraftDropsGrid } from './MinecraftDropsGrid';
import { MinecraftGamePanel } from './MinecraftGamePanel';
import { MovesTab } from './MovesTab';
import { PokemonSprite } from './PokemonSprite';
import { SpawnsTab } from './SpawnsTab';
import { TypeBadge } from './TypeBadge';

type DetailTab = 'overview' | 'moves' | 'spawns' | 'competitive';
type StatScaleMode = 'base' | 'lv50' | 'lv100';

interface PokemonDetailViewProps {
  pokemon: PokemonDetail;
  movesDb: MovesDatabase;
  abilitiesDb: AbilitiesDatabase;
  isFav: boolean;
  spriteMode: SpriteMode;
  journey: JourneySettings;
  initialVariantKey?: string | null;
  onSpriteModeChange: (mode: SpriteMode) => void;
  onBack: () => void;
  onSelectPokemon: (id: number) => void;
  onToggleFav: (id: number) => void;
  onFilterType: (type: PokemonType) => void;
  onFilterBiome: (biome: string) => void;
  onSearchDrop: (itemName: string) => void;
  onAddToTeam: (pokemon: PokemonDetail, variant: ActiveVariant) => void;
  onOpenJourney: () => void;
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

function calcMaxStat(base: number, level: number, isHp: boolean): number {
  if (isHp) {
    if (base === 1) return 1;
    return Math.floor(((2 * base + 31 + 63) * level) / 100) + level + 10;
  }
  return Math.floor((Math.floor(((2 * base + 31 + 63) * level) / 100) + 5) * 1.1);
}

function formatGender(maleRatio: number): string {
  if (maleRatio < 0) return 'Sem gênero';
  const male = Math.round(maleRatio * 1000) / 10;
  const female = Math.round((100 - male) * 10) / 10;
  return `♂ ${male}% / ♀ ${female}%`;
}

function getBstTier(bst: number): { label: string; color: string } {
  if (bst >= 600) return { label: 'Elite / Uber', color: '#38bdf8' };
  if (bst >= 520) return { label: 'Competitivo Alto', color: '#34d399' };
  if (bst >= 440) return { label: 'Sólido', color: '#facc15' };
  return { label: 'Estágio Inicial', color: '#94a3b8' };
}

export function PokemonDetailView({
  pokemon,
  movesDb,
  abilitiesDb,
  isFav,
  spriteMode,
  journey,
  initialVariantKey,
  onSpriteModeChange,
  onBack,
  onSelectPokemon,
  onToggleFav,
  onFilterType,
  onFilterBiome,
  onSearchDrop,
  onAddToTeam,
  onOpenJourney,
  onNotify
}: PokemonDetailViewProps) {
  const variants = useMemo(() => buildVariantsList(pokemon), [pokemon]);
  const [selectedVariantKey, setSelectedVariantKey] = useState('base');
  const [isShiny, setIsShiny] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [statMode, setStatMode] = useState<StatScaleMode>('base');
  const [previewTera, setPreviewTera] = useState<PokemonType | null>(null);
  const [selectedAbilityId, setSelectedAbilityId] = useState<string | undefined>(undefined);
  const [showNeutralTypes, setShowNeutralTypes] = useState(false);
  const [spriteSource, setSpriteSource] = useState<string>('Cobblemon');

  useEffect(() => {
    const matched = initialVariantKey && variants.some((v) => v.key === initialVariantKey) ? initialVariantKey : 'base';
    setSelectedVariantKey(matched);
    setIsShiny(false);
    setPreviewTera(null);
    setSelectedAbilityId(undefined);
    setShowNeutralTypes(false);
  }, [pokemon.id, initialVariantKey, variants]);

  // Tactical keyboard shortcuts (Left/Right nav, 1-4 tabs, S for Shiny)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (e.key === 'ArrowLeft' && pokemon.id > 1) {
        e.preventDefault();
        onSelectPokemon(pokemon.id - 1);
      } else if (e.key === 'ArrowRight' && pokemon.id < 1025) {
        e.preventDefault();
        onSelectPokemon(pokemon.id + 1);
      } else if (e.key === '1') {
        setActiveTab('overview');
      } else if (e.key === '2') {
        setActiveTab('moves');
      } else if (e.key === '3') {
        setActiveTab('spawns');
      } else if (e.key === '4') {
        setActiveTab('competitive');
      } else if (e.key.toLowerCase() === 's') {
        setIsShiny((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pokemon.id, onSelectPokemon]);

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

  const primaryColor = TYPE_META[variant.types[0]]?.color || '#22c55e';
  const secondaryColor = TYPE_META[variant.types[1] || variant.types[0]]?.color || '#38bdf8';
  const heroBiomes = pokemon.spawns.flatMap((s) => s.biomes);
  if (pokemon.cobbleverseSpawn?.spawn) heroBiomes.push(pokemon.cobbleverseSpawn.spawn);
  const heroPedestal = getBiomePedestal(heroBiomes, variant.types);
  const activeDrops = variant.drops || pokemon.drops;

  const regionalVariants = variants.filter((v) => v.category === 'regional');
  const megaVariants = variants.filter((v) => v.category === 'mega');
  const specialVariants = variants.filter((v) => v.category === 'special' || v.category === 'gmax');
  const hasAlternateForms = regionalVariants.length + megaVariants.length + specialVariants.length > 0;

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

  const bstTier = getBstTier(variant.bst);
  const weakCount = matchups.quadWeak.length + matchups.weak.length;
  const resistCount = matchups.resist.length + matchups.quadResist.length;
  const maxRefMeters = Math.max(variant.maxM, 2.2);

  // Check if current species or its next evolutions exceed active Campaign Level Cap
  const capWarnings = useMemo(() => {
    if (!journey.levelCapEnabled) return { lockedEvos: [] as string[], lockedKeyMoves: 0 };
    const lockedEvos: string[] = [];
    const walk = (nodes: PokemonDetail['evolutions']) => {
      for (const n of nodes) {
        const req = extractMinEvolutionLevel(n.condition);
        if (req !== null && req > journey.levelCap) {
          lockedEvos.push(`${n.name} (Nv. ${req})`);
        }
        walk(n.children);
      }
    };
    walk(pokemon.evolutions);

    let lockedKeyMoves = 0;
    for (const mv of quickBuild.moves) {
      const m = mv.source.match(/Nv\.\s*(\d+)/i);
      if (m && Number(m[1]) > journey.levelCap) lockedKeyMoves++;
    }
    return { lockedEvos, lockedKeyMoves };
  }, [journey.levelCapEnabled, journey.levelCap, pokemon.evolutions, quickBuild.moves]);

  return (
    <div
      className="detail-page detail-view"
      style={{ ['--poke-accent' as string]: primaryColor }}
    >
      {/* Top Breadcrumb & Quick Navigation Bar */}
      <div className="detail-nav">
        <button type="button" className="icon-pill" onClick={onBack}>
          <ArrowLeft size={15} />
          <span>Pokédex</span>
          <span className="kbd-hint">Esc</span>
        </button>

        <div className="detail-nav-group">
          {pokemon.id > 1 && (
            <button
              type="button"
              className="icon-pill"
              onClick={() => onSelectPokemon(pokemon.id - 1)}
              title="Pokémon Anterior (Tecla ←)"
            >
              <ChevronLeft size={15} />
              <span className="mono">{formatDexNum(pokemon.id - 1)}</span>
            </button>
          )}
          {pokemon.id < 1025 && (
            <button
              type="button"
              className="icon-pill"
              onClick={() => onSelectPokemon(pokemon.id + 1)}
              title="Próximo Pokémon (Tecla →)"
            >
              <span className="mono">{formatDexNum(pokemon.id + 1)}</span>
              <ChevronRight size={15} />
            </button>
          )}
          <button
            type="button"
            className="icon-pill active"
            onClick={() => onAddToTeam(pokemon, variant)}
            title="Adicionar esta variante ao Team Builder"
          >
            <Plus size={14} />
            <span className="hide-sm">No Time</span>
          </button>
          <button
            type="button"
            className={`icon-pill ${isFav ? 'active' : ''}`}
            onClick={() => onToggleFav(pokemon.id)}
            title={isFav ? 'Remover dos favoritos' : 'Favoritar Pokémon'}
          >
            <Star size={14} fill={isFav ? 'currentColor' : 'none'} />
            <span className="hide-sm">{isFav ? 'Favoritado' : 'Favoritar'}</span>
          </button>
          <button type="button" className="icon-pill icon-only" onClick={handleShare} title="Compartilhar link">
            <Share2 size={14} />
          </button>
        </div>
      </div>

      {/* Hero Specimen Card */}
      <section className="hero-card">
        <div
          className="hero-glow"
          style={{
            background: `radial-gradient(circle at 14% 18%, ${primaryColor}, transparent 54%), radial-gradient(circle at 86% 82%, ${secondaryColor}, transparent 54%)`
          }}
        />

        <div className="hero-grid">
          {/* Left: Specimen Display Frame */}
          <div className={`hero-visual${isShiny ? ' is-shiny' : ''}`}>
            <div className="hero-sprite-stage">
              <PokemonSprite
                dexId={pokemon.id}
                name={variant.key === 'base' ? pokemon.name : `${pokemon.name} ${variant.label}`}
                cobblemonSlug={variant.cobblemonSlug}
                showdownSlug={variant.showdownSlug}
                shiny={isShiny}
                isBaseForm={variant.key === 'base'}
                implemented={pokemon.implemented}
                mode={spriteMode}
                className="hero-sprite-img"
                eager
                onSourceResolved={(src) => setSpriteSource(src)}
              />
              {isShiny && (
                <span className="shiny-sparkle-badge">
                  <Sparkles size={11} />
                  SHINY
                </span>
              )}
              <span className={`biome-pedestal ${heroPedestal}`} aria-hidden="true" />
            </div>

            <div className="sprite-source-row">
              <span className={`sprite-source-tag${spriteSource === 'Cobblemon' ? ' cobblemon' : ''}`}>
                Fonte: <strong>{spriteSource}</strong>
                {isShiny ? ' · Shiny' : ''}
              </span>

              <div className="segmented" role="group" aria-label="Alternar render do sprite">
                <button
                  type="button"
                  className={`seg-btn${spriteMode === 'cobblemon' ? ' active accent' : ''}`}
                  onClick={() => onSpriteModeChange('cobblemon')}
                >
                  Cobblemon
                </button>
                <button
                  type="button"
                  className={`seg-btn${spriteMode === 'official' ? ' active accent' : ''}`}
                  onClick={() => onSpriteModeChange('official')}
                >
                  Oficial
                </button>
                <button
                  type="button"
                  className={`seg-btn${spriteMode === 'animated' ? ' active accent' : ''}`}
                  onClick={() => onSpriteModeChange('animated')}
                >
                  Animado
                </button>
              </div>
            </div>
          </div>

          {/* Right: Identity, Structured Variant Matrix & Telemetry KPIs */}
          <div className="hero-info">
            <div className="hero-title-row">
              <div>
                <div className="hero-kicker">
                  <span className="mono" style={{ fontWeight: 800, color: 'var(--text-muted)' }}>
                    {formatDexNum(pokemon.id)} · Gen {pokemon.gen}
                  </span>
                  {pokemon.implemented ? (
                    <span className="mini-tag cobble">No Cobblemon</span>
                  ) : (
                    <span className="mini-tag regional">
                      Cobbleverse · {pokemon.modelSource || 'Addon'}
                    </span>
                  )}
                  <ClassificationBadges
                    flags={{
                      isLegendary: pokemon.isLegendary,
                      isSubLegendary: pokemon.isSubLegendary,
                      isMythical: pokemon.isMythical,
                      isParadox: pokemon.isParadox,
                      isUltraBeast: pokemon.isUltraBeast,
                      isStarter: pokemon.isStarter,
                      isFossil: pokemon.isFossil,
                      isPseudoLegendary: pokemon.isPseudoLegendary
                    }}
                    lang={journey.lang}
                  />
                </div>
                <h1 className="hero-name">
                  {pokemon.name}
                  {variant.key !== 'base' && (
                    <span className="hero-variant-sub">({variant.label})</span>
                  )}
                </h1>
              </div>

              <div className="types-row">
                {variant.types.map((t) => (
                  <TypeBadge
                    key={t}
                    type={t}
                    size="lg"
                    lang={journey.lang}
                    onClick={() => onFilterType(t)}
                    title={`Filtrar Pokédex pelo tipo ${getTypeLabel(t, journey.lang)}`}
                  />
                ))}
              </div>
            </div>

            {journey.levelCapEnabled && (capWarnings.lockedEvos.length > 0 || capWarnings.lockedKeyMoves > 0) && (
              <div className="tb-alert warn" style={{ marginTop: 2 }}>
                <span>🔒</span>
                <div style={{ flex: 1 }}>
                  <strong>Aviso do Level Cap (Nv. {journey.levelCap}):</strong>{' '}
                  {capWarnings.lockedEvos.length > 0 && (
                    <span>Evolução bloqueada pelo cap: {capWarnings.lockedEvos.join(', ')}. </span>
                  )}
                  {capWarnings.lockedKeyMoves > 0 && (
                    <span>
                      {capWarnings.lockedKeyMoves} golpe(s)-chave da build por nível ainda acima do Nv. {journey.levelCap}.
                    </span>
                  )}
                </div>
                <button type="button" className="btn btn-sm" onClick={onOpenJourney}>
                  Ajustar Cap
                </button>
              </div>
            )}

            {pokemon.pokedexDesc && (
              <div className="pokedex-lore-box">{pokemon.pokedexDesc}</div>
            )}

            {/* Organized 3-Row Variant & Tera Control Matrix */}
            <div className="variant-box">
              {/* Row 1: Appearance (Normal vs Shiny) */}
              <div className="variant-row">
                <span className="variant-section-title">
                  <Sparkles size={12} style={{ color: 'var(--warning)' }} />
                  Aparência
                </span>
                <div className="segmented" role="group" aria-label="Alternar Normal ou Shiny">
                  <button
                    type="button"
                    className={`seg-btn${!isShiny ? ' active' : ''}`}
                    onClick={() => setIsShiny(false)}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    className={`seg-btn${isShiny ? ' active shiny' : ''}`}
                    onClick={() => setIsShiny(true)}
                    title="Atalho: tecla S"
                  >
                    <Sparkles size={12} />
                    <span>Shiny</span>
                  </button>
                </div>
                <span className="kbd-hint" title="Pressione S para alternar Shiny">
                  S
                </span>
              </div>

              {/* Row 2: Forms (Base / Regional / Mega / Special) */}
              {hasAlternateForms && (
                <div className="variant-row">
                  <span className="variant-section-title">Formas</span>
                  <div className="variant-pills">
                    <button
                      type="button"
                      className={`variant-btn ${variant.key === 'base' ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedVariantKey('base');
                        setPreviewTera(null);
                      }}
                    >
                      Base
                    </button>

                    {regionalVariants.map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        className={`variant-btn regional-btn ${variant.key === f.key ? 'active' : ''}`}
                        onClick={() => {
                          setSelectedVariantKey(f.key);
                          setPreviewTera(null);
                        }}
                      >
                        {f.label}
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
                </div>
              )}

              {/* Row 3: Tera Type Recommendations + Custom 18-Type Simulator */}
              <div className="variant-row">
                <span className="variant-section-title">
                  <Gem size={12} style={{ color: 'var(--accent-2)' }} />
                  Tera Type
                </span>
                <div className="variant-pills" style={{ alignItems: 'center' }}>
                  {quickBuild.teraRecommendations.map((tera, idx) => {
                    const isActive = previewTera === tera.type;
                    return (
                      <button
                        key={`${tera.type}-${idx}`}
                        type="button"
                        className={`chip-btn ${isActive ? 'active' : ''}`}
                        style={{
                          padding: '4px 9px',
                          fontSize: '0.74rem',
                          border: isActive ? undefined : '1px solid var(--border-strong)',
                          background: isActive ? undefined : 'var(--bg-card)'
                        }}
                        title={`${tera.role}: ${tera.reason}`}
                        onClick={() => setPreviewTera(isActive ? null : tera.type)}
                      >
                        <span style={{ opacity: 0.78 }}>{idx === 0 ? 'Ofensivo:' : 'Defensivo:'}</span>
                        <strong style={{ color: TYPE_META[tera.type].color }}>
                          {TYPE_META[tera.type].pt}
                        </strong>
                      </button>
                    );
                  })}

                  <select
                    className="tera-select-mini"
                    aria-label="Simular qualquer Tera Type"
                    value={previewTera || ''}
                    onChange={(e) => setPreviewTera((e.target.value || null) as PokemonType | null)}
                  >
                    <option value="">Simular outro Tera...</option>
                    {ALL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        Tera {TYPE_META[t].pt}
                      </option>
                    ))}
                  </select>

                  {previewTera && (
                    <button
                      type="button"
                      className="chip-btn"
                      style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                      onClick={() => setPreviewTera(null)}
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 5-Column Telemetry KPI Strip */}
            <div className="hero-kpi-strip">
              <div className="hero-kpi">
                <span className="hero-kpi-label">Total (BST)</span>
                <span className="hero-kpi-val mono" style={{ color: bstTier.color }}>
                  {variant.bst}
                </span>
              </div>
              <div className="hero-kpi">
                <span className="hero-kpi-label">Altura (XXS–XXL)</span>
                <span className="hero-kpi-val mono">
                  {variant.minM}–{variant.maxM}m
                </span>
              </div>
              <div className="hero-kpi">
                <span className="hero-kpi-label">Peso</span>
                <span className="hero-kpi-val mono">{variant.weightKg} kg</span>
              </div>
              <div className="hero-kpi">
                <span className="hero-kpi-label">Taxa Captura</span>
                <span className="hero-kpi-val mono">{pokemon.catchRate} / 255</span>
              </div>
              <div className="hero-kpi">
                <span className="hero-kpi-label">Modelo 3D</span>
                <span className="hero-kpi-val" title={pokemon.modelSource}>
                  {pokemon.modelSource}
                </span>
              </div>
            </div>

            <div className="hero-meta-pills">
              <span className="meta-chip">Gênero: <strong>{formatGender(pokemon.maleRatio)}</strong></span>
              <span className="meta-chip">Amizade: <strong className="mono">{pokemon.baseFriendship}</strong></span>
              {evYieldText && <span className="meta-chip">EV Yield: <strong className="mono">{evYieldText}</strong></span>}
              {pokemon.eggGroups.length > 0 && (
                <span className="meta-chip">
                  Ovos: <strong>{pokemon.eggGroups.join(' / ')}</strong> ({pokemon.eggCycles} ciclos)
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Sticky Mini-HUD Tab Bar (locks cleanly under header while scrolling) */}
      <div className="sticky-tabs-shell">
        <div className="sticky-mini-identity">
          <PokemonSprite
            dexId={pokemon.id}
            name={pokemon.name}
            cobblemonSlug={variant.cobblemonSlug}
            showdownSlug={variant.showdownSlug}
            shiny={isShiny}
            isBaseForm={variant.key === 'base'}
            implemented={pokemon.implemented}
            mode={spriteMode}
            className="sticky-mini-sprite"
          />
          <div style={{ lineHeight: 1.15 }}>
            <div style={{ fontWeight: 800, fontSize: '0.82rem' }}>{pokemon.name}</div>
            <div className="mono" style={{ fontSize: '0.67rem', color: 'var(--text-dim)' }}>
              {variant.key === 'base' ? formatDexNum(pokemon.id) : variant.label}
            </div>
          </div>
        </div>

        <nav className="detail-tabs" role="tablist" aria-label="Seções da ficha do Pokémon">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <Activity size={15} />
            <span>Visão Geral &amp; Evolução</span>
            <span className="kbd-hint">1</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'moves'}
            className={`tab-btn ${activeTab === 'moves' ? 'active' : ''}`}
            onClick={() => setActiveTab('moves')}
          >
            <Zap size={15} />
            <span>Ataques</span>
            <span className="tab-count">{totalMoves}</span>
            <span className="kbd-hint">2</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'spawns'}
            className={`tab-btn ${activeTab === 'spawns' ? 'active' : ''}`}
            onClick={() => setActiveTab('spawns')}
          >
            <MapPin size={15} />
            <span>Spawn &amp; Drops</span>
            <span className="tab-count">{pokemon.spawns.length || (pokemon.cobbleverseSpawn ? 1 : 0)}</span>
            <span className="kbd-hint">3</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'competitive'}
            className={`tab-btn ${activeTab === 'competitive' ? 'active' : ''}`}
            onClick={() => setActiveTab('competitive')}
          >
            <Swords size={15} />
            <span>Otimização &amp; Competitivo</span>
            <span className="kbd-hint">4</span>
          </button>
        </nav>
      </div>

      {/* TAB 1: VISÃO GERAL & EVOLUÇÃO */}
      {activeTab === 'overview' && (
        <div className="panels-grid">
          {/* Base Stats Panel with Base / Lv50 / Lv100 mode */}
          <div className="panel span-7">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Activity size={17} style={{ color: 'var(--accent)' }} />
                  Status Base
                </h2>
                <div className="panel-sub">
                  {statMode === 'base'
                    ? 'Valores base da variante atual'
                    : `Máximo possível (31 IVs, 252 EVs, Nature +10%) no Nv. ${statMode === 'lv50' ? 50 : 100}`}
                </div>
              </div>

              <div className="segmented" role="group" aria-label="Escala dos status">
                <button
                  type="button"
                  className={`seg-btn${statMode === 'base' ? ' active accent' : ''}`}
                  onClick={() => setStatMode('base')}
                >
                  Base
                </button>
                <button
                  type="button"
                  className={`seg-btn${statMode === 'lv50' ? ' active accent' : ''}`}
                  onClick={() => setStatMode('lv50')}
                >
                  Máx Nv.50
                </button>
                <button
                  type="button"
                  className={`seg-btn${statMode === 'lv100' ? ' active accent' : ''}`}
                  onClick={() => setStatMode('lv100')}
                >
                  Máx Nv.100
                </button>
              </div>
            </div>

            <div className="stats-list">
              {STAT_META.map((meta, idx) => {
                const baseVal = variant.stats[idx];
                const displayVal =
                  statMode === 'base'
                    ? baseVal
                    : statMode === 'lv50'
                    ? calcMaxStat(baseVal, 50, idx === 0)
                    : calcMaxStat(baseVal, 100, idx === 0);
                const pct = Math.min(100, Math.round((baseVal / meta.max) * 100));
                return (
                  <div key={meta.label} className="stat-row">
                    <span className="stat-name">{meta.label}</span>
                    <span className="stat-val">{displayVal}</span>
                    <div className="stat-track">
                      <div
                        className="stat-fill"
                        style={{ width: `${pct}%`, backgroundColor: statBarColor(baseVal) }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="stat-total-row">
              <span style={{ color: 'var(--text-muted)' }}>
                Total de Status Base (BST) ·{' '}
                <strong style={{ color: bstTier.color }}>{bstTier.label}</strong>
              </span>
              <span className="mono" style={{ fontSize: '1.05rem', color: 'var(--accent-2)' }}>
                {variant.bst}
              </span>
            </div>
          </div>

          {/* Abilities Panel */}
          <div className="panel span-5">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Sparkles size={17} style={{ color: 'var(--purple)' }} />
                  Habilidades
                </h2>
                <div className="panel-sub">Clique em uma habilidade para simular sua defesa</div>
              </div>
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
                      <span className="ability-name">
                        {journey.lang === 'en' ? info?.[3] || info?.[0] || ab.id : info?.[0] || ab.id}
                        {info?.[3] && info[3].toLowerCase() !== info[0].toLowerCase() && (
                          <span style={{ fontSize: '0.74rem', fontWeight: 500, color: 'var(--text-dim)', marginLeft: 6 }}>
                            ({journey.lang === 'en' ? info[0] : info[3]})
                          </span>
                        )}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        {isSel && <span className="sim-active-badge">Simulando ✓</span>}
                        {ab.hidden && <span className="hidden-badge">Oculta (HA)</span>}
                      </div>
                    </div>
                    <div className="ability-desc">
                      {info?.[1] || 'Habilidade nativa desta espécie no Cobblemon.'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weakness & Resistance Defense Matrix */}
          <div className="panel span-7">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Shield size={17} style={{ color: 'var(--danger)' }} />
                  Fraquezas &amp; Resistências
                </h2>
                <div className="panel-sub">
                  {previewTera
                    ? `Simulando Tera Type: ${TYPE_META[previewTera].pt}`
                    : `Tipagem atual: ${variant.types.map((t) => TYPE_META[t].pt).join(' / ')}`}
                  {selectedAbilityId && abilitiesDb[selectedAbilityId]
                    ? ` · Habilidade: ${abilitiesDb[selectedAbilityId][0]}`
                    : ''}
                </div>
              </div>

              <div className="matchup-summary-pills">
                <span className="meta-chip" style={{ color: '#f87171' }}>
                  {weakCount} Fraq.
                </span>
                <span className="meta-chip" style={{ color: '#4ade80' }}>
                  {resistCount} Resist.
                </span>
                {matchups.immune.length > 0 && (
                  <span className="meta-chip" style={{ color: '#c4b5fd' }}>
                    {matchups.immune.length} Imune
                  </span>
                )}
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
                    {matchups.quadWeak.map((t) => <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />)}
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
                    {matchups.weak.map((t) => <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />)}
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
                    {matchups.resist.map((t) => <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />)}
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
                    {matchups.quadResist.map((t) => <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />)}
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
                    {matchups.immune.map((t) => <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />)}
                  </div>
                </div>
              )}

              <div>
                <button
                  type="button"
                  className="chip-btn"
                  style={{ padding: '4px 9px', fontSize: '0.73rem' }}
                  onClick={() => setShowNeutralTypes((v) => !v)}
                >
                  {showNeutralTypes
                    ? 'Ocultar dano neutro (1×)'
                    : `Ver ${matchups.neutral.length} tipos com dano neutro (1×)`}
                </button>
                {showNeutralTypes && (
                  <div className="types-row" style={{ marginTop: 8 }}>
                    {matchups.neutral.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sizes (Min / Max) + Visual Steve Scale Ruler */}
          <div className="panel span-5">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Ruler size={17} style={{ color: 'var(--accent-2)' }} />
                  Tamanhos Mínimo &amp; Máximo
                </h2>
                <div className="panel-sub">Escala Cobblemon (XXS 0.8× até XXL 1.2×)</div>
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

            {/* Visual comparison vs Minecraft Steve (1.80m) */}
            <div className="scale-ruler">
              <div className="scale-ruler-row">
                <span className="scale-ruler-label">Mínimo (0.8×)</span>
                <div className="scale-ruler-track">
                  <div
                    className="scale-ruler-bar"
                    style={{
                      width: `${Math.max(8, Math.round((variant.minM / maxRefMeters) * 100))}%`,
                      background: '#38bdf8'
                    }}
                  />
                </div>
                <span className="mono" style={{ textAlign: 'right' }}>{variant.minM}m</span>
              </div>

              <div className="scale-ruler-row">
                <span className="scale-ruler-label">Máximo (1.2×)</span>
                <div className="scale-ruler-track">
                  <div
                    className="scale-ruler-bar"
                    style={{
                      width: `${Math.max(10, Math.round((variant.maxM / maxRefMeters) * 100))}%`,
                      background: '#10b981'
                    }}
                  />
                </div>
                <span className="mono" style={{ textAlign: 'right' }}>{variant.maxM}m</span>
              </div>

              <div className="scale-ruler-row">
                <span className="scale-ruler-label">Steve (Player)</span>
                <div className="scale-ruler-track">
                  <div
                    className="scale-ruler-bar"
                    style={{
                      width: `${Math.min(100, Math.round((1.8 / maxRefMeters) * 100))}%`,
                      background: '#94a3b8'
                    }}
                  />
                </div>
                <span className="mono" style={{ textAlign: 'right' }}>1.8m</span>
              </div>
            </div>

            <div className="size-meta-row">
              <span>Peso: <strong className="mono">{variant.weightKg} kg</strong></span>
              <span>Escala: <strong className="mono">{variant.baseScale}×</strong></span>
              <span>Hitbox: <strong className="mono">{pokemon.size.hitboxW}×{variant.hitboxH}</strong></span>
            </div>
          </div>

          {/* Full Evolution Line */}
          <div className="panel span-12">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <GitBranch size={17} style={{ color: 'var(--accent)' }} />
                  Linha Evolutiva Completa (Cobblemon / Cobbleverse)
                </h2>
                <div className="panel-sub">
                  Níveis exatos, itens, horários, amizade (≥ 160), biomas, Linking Cord e condições especiais
                </div>
              </div>
            </div>

            <EvolutionTree
              trees={pokemon.evolutions}
              currentId={pokemon.id}
              shiny={isShiny}
              spriteMode={spriteMode}
              levelCapEnabled={journey.levelCapEnabled}
              levelCap={journey.levelCap}
              onSelectPokemon={onSelectPokemon}
            />
          </div>

          {/* Minecraft Drops (Inventory Slots) */}
          <div className="panel span-6">
            <div className="panel-header">
              <h2 className="panel-title">
                <Gift size={17} style={{ color: 'var(--warning)' }} />
                Drops no Minecraft (Loot)
              </h2>
              <span className="pixel-font" style={{ fontSize: '0.58rem', color: 'var(--text-dim)' }}>
                {activeDrops.length} ITEM(NS)
              </span>
            </div>

            <MinecraftDropsGrid
              drops={activeDrops}
              dropsAmount={pokemon.dropsAmount}
              onSearchDrop={onSearchDrop}
            />
          </div>

          {/* Minecraft Behaviour & Cobblemon Riding Mount Stats */}
          <div className="panel span-6">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Compass size={17} style={{ color: 'var(--accent-2)' }} />
                  Mecânicas no Minecraft &amp; Montaria
                </h2>
                <div className="panel-sub">
                  Ombro, luz dinâmica, comportamento, manada, fogo/água e status de montaria
                </div>
              </div>
            </div>

            <MinecraftGamePanel pokemon={pokemon} />
          </div>

          {/* Interactive Poké Ball Catch Calculator */}
          <div className="panel span-12">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Target size={17} style={{ color: 'var(--dex-red)' }} />
                  Calculadora de Captura (Poké Balls do Cobblemon)
                </h2>
                <div className="panel-sub">
                  Taxa base <strong className="mono">{pokemon.catchRate} / 255</strong> — simule HP e status para escolher a melhor Poké Ball
                </div>
              </div>
            </div>

            <CatchRateCalculator catchRate={pokemon.catchRate} />
          </div>
        </div>
      )}

      {/* TAB 2: ATAQUES */}
      {activeTab === 'moves' && (
        <MovesTab
          variant={variant}
          movesDb={movesDb}
          lang={journey.lang}
          levelCapEnabled={journey.levelCapEnabled}
          levelCap={journey.levelCap}
        />
      )}

      {/* TAB 3: SPAWN (COBBLEPEDIA) */}
      {activeTab === 'spawns' && (
        <SpawnsTab
          pokemon={pokemon}
          activeDrops={activeDrops}
          onFilterBiome={onFilterBiome}
          onSearchDrop={onSearchDrop}
          onNotify={onNotify}
        />
      )}

      {/* TAB 4: OTIMIZAÇÃO & COMPETITIVO */}
      {activeTab === 'competitive' && (
        <CompetitiveTab
          pokemon={pokemon}
          variant={variant}
          movesDb={movesDb}
          abilitiesDb={abilitiesDb}
          lang={journey.lang}
          levelCapEnabled={journey.levelCapEnabled}
          levelCap={journey.levelCap}
          previewTera={previewTera}
          onSimulateTera={(t) => {
            setPreviewTera(t);
            if (t) {
              onNotify(`Simulando Tera ${getTypeLabel(t, journey.lang)} na tabela de defesas!`);
            }
          }}
          onAddToTeam={onAddToTeam}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
