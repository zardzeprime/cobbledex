import { useEffect, useMemo, useState } from 'react';
import { loadPokemonDetail, type SpriteMode } from '../data/dataStore';
import {
  HELD_ITEMS_CATALOG,
  resolveHeldItem,
  resolveHeldItemsList
} from '../data/itemsCatalog';
import {
  formatEnabledGensBadge,
  type JourneySettings
} from '../data/journeyStore';
import {
  ALL_TYPES,
  TYPE_META,
  computeDefenseMatchups,
  getAttackMultiplier,
  getTypeLabel
} from '../data/typesChart';
import type {
  AbilitiesDatabase,
  DexIndexItem,
  MovesDatabase,
  PokemonDetail,
  PokemonType
} from '../types/pokemon';
import { buildCompetitiveSetup } from '../utils/competitiveEngine';
import { fuzzyScorePokemon } from '../utils/fuzzySearch';
import { buildVariantsList } from '../utils/variantHelpers';
import {
  createEmptyTeam,
  type SavedTeam,
  type TeamSlotData
} from '../data/teamStore';
import { ItemChip } from './ItemChip';
import { PokemonSprite } from './PokemonSprite';
import { TypeBadge } from './TypeBadge';
import { TypeIcon } from './TypeIcon';

interface TeamBuilderViewProps {
  dex: DexIndexItem[];
  dexById: Map<number, DexIndexItem>;
  movesDb: MovesDatabase;
  abilitiesDb: AbilitiesDatabase;
  journey: JourneySettings;
  spriteMode: SpriteMode;
  teams: SavedTeam[];
  activeTeamId: string;
  onUpdateTeams: (next: SavedTeam[], nextActiveId?: string) => void;
  onOpenPokemon: (slug: string) => void;
  onOpenJourney: () => void;
  onToast: (msg: string) => void;
}

interface SuggestedCandidate {
  pokemon: DexIndexItem;
  score: number;
  reasons: string[];
}

export function TeamBuilderView({
  dex,
  dexById,
  movesDb,
  abilitiesDb,
  journey,
  spriteMode,
  teams,
  activeTeamId,
  onUpdateTeams,
  onOpenPokemon,
  onOpenJourney,
  onToast
}: TeamBuilderViewProps) {
  const activeTeam = useMemo(
    () => teams.find((t) => t.id === activeTeamId) || teams[0],
    [teams, activeTeamId]
  );

  const [detailsCache, setDetailsCache] = useState<Record<number, PokemonDetail>>({});
  const [pickerSlotIndex, setPickerSlotIndex] = useState<number | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');

  const enabledGenSet = useMemo(() => new Set(journey.enabledGens), [journey.enabledGens]);
  const poolDex = useMemo(
    () => dex.filter((p) => enabledGenSet.has(p.gen)),
    [dex, enabledGenSet]
  );

  // Lazy-load full PokemonDetail for all occupied slots in the active team
  useEffect(() => {
    if (!activeTeam) return;
    let cancelled = false;
    const ids = [
      ...new Set(
        activeTeam.slots
          .filter((s): s is TeamSlotData => s !== null)
          .map((s) => s.pokemonId)
      )
    ];
    for (const id of ids) {
      if (detailsCache[id]) continue;
      loadPokemonDetail(id).then((d) => {
        if (!cancelled && d) {
          setDetailsCache((prev) => ({ ...prev, [id]: d }));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [activeTeam, detailsCache]);

  const mutateActiveTeam = (updater: (team: SavedTeam) => SavedTeam) => {
    const nextTeams = teams.map((t) =>
      t.id === activeTeam.id ? { ...updater(t), updatedAt: Date.now() } : t
    );
    onUpdateTeams(nextTeams);
  };

  const handleAddTeam = () => {
    const newTeam = createEmptyTeam(`Time ${teams.length + 1}`);
    onUpdateTeams([...teams, newTeam], newTeam.id);
    onToast(`Novo time "${newTeam.name}" criado!`);
  };

  const handleDuplicateTeam = () => {
    const copy: SavedTeam = {
      id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${activeTeam.name} (Cópia)`,
      slots: activeTeam.slots.map((s) => (s ? { ...s, uid: `${s.pokemonId}-${Math.random().toString(36).slice(2, 6)}` } : null)),
      updatedAt: Date.now()
    };
    onUpdateTeams([...teams, copy], copy.id);
    onToast(`Time duplicado como "${copy.name}".`);
  };

  const handleDeleteTeam = () => {
    if (teams.length <= 1) {
      mutateActiveTeam((t) => ({ ...t, slots: [null, null, null, null, null, null] }));
      onToast('Slots do time limpos.');
      return;
    }
    const remaining = teams.filter((t) => t.id !== activeTeam.id);
    onUpdateTeams(remaining, remaining[0].id);
    onToast(`Time "${activeTeam.name}" removido.`);
  };

  const commitRename = () => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      mutateActiveTeam((t) => ({ ...t, name: trimmed.slice(0, 32) }));
    }
    setRenaming(false);
  };

  const addPokemonToSlot = async (p: DexIndexItem, targetIdx?: number) => {
    const slotIdx =
      targetIdx !== undefined
        ? targetIdx
        : activeTeam.slots.findIndex((s) => s === null);
    if (slotIdx < 0 || slotIdx > 5) {
      onToast('O time já possui 6 Pokémon! Remova ou substitua um slot.');
      return;
    }

    const detail = detailsCache[p.id] || (await loadPokemonDetail(p.id));
    if (detail) {
      setDetailsCache((prev) => ({ ...prev, [p.id]: detail }));
    }

    let abilityId = p.abilityIds?.[0] || '';
    let itemId = 'leftovers';
    let moves: [string, string, string, string] = ['', '', '', ''];

    if (detail) {
      const baseVariant = buildVariantsList(detail)[0];
      const build = buildCompetitiveSetup(detail, baseVariant, movesDb, abilitiesDb);
      abilityId = build.ability.id;
      const firstItem = resolveHeldItemsList(build.item.enName || build.item.name)[0];
      itemId = firstItem?.id || 'leftovers';
      moves = [
        build.moves[0]?.id || '',
        build.moves[1]?.id || '',
        build.moves[2]?.id || '',
        build.moves[3]?.id || ''
      ];
    }

    const newSlot: TeamSlotData = {
      uid: `${p.id}-${Date.now()}`,
      pokemonId: p.id,
      slug: p.slug,
      name: p.name,
      variantKey: 'base',
      shiny: false,
      abilityId,
      itemId,
      moves
    };

    mutateActiveTeam((t) => {
      const nextSlots = [...t.slots];
      nextSlots[slotIdx] = newSlot;
      return { ...t, slots: nextSlots };
    });

    setPickerSlotIndex(null);
    setPickerQuery('');
    onToast(`${p.name} adicionado com build competitiva inicial!`);
  };

  const updateSlot = (idx: number, patch: Partial<TeamSlotData>) => {
    mutateActiveTeam((t) => {
      const cur = t.slots[idx];
      if (!cur) return t;
      const nextSlots = [...t.slots];
      nextSlots[idx] = { ...cur, ...patch };
      return { ...t, slots: nextSlots };
    });
  };

  const removeSlot = (idx: number) => {
    mutateActiveTeam((t) => {
      const nextSlots = [...t.slots];
      nextSlots[idx] = null;
      return { ...t, slots: nextSlots };
    });
  };

  const applyAutoBuildToSlot = (idx: number) => {
    const slot = activeTeam.slots[idx];
    if (!slot) return;
    const detail = detailsCache[slot.pokemonId];
    if (!detail) return;
    const variants = buildVariantsList(detail);
    const activeVar = variants.find((v) => v.key === slot.variantKey) || variants[0];
    const build = buildCompetitiveSetup(detail, activeVar, movesDb, abilitiesDb);
    const firstItem = resolveHeldItemsList(build.item.enName || build.item.name)[0];

    updateSlot(idx, {
      abilityId: build.ability.id,
      itemId: firstItem?.id || 'leftovers',
      moves: [
        build.moves[0]?.id || '',
        build.moves[1]?.id || '',
        build.moves[2]?.id || '',
        build.moves[3]?.id || ''
      ]
    });
    onToast(`Auto-Build aplicada para ${slot.name} (${activeVar.label})!`);
  };

  const handleVariantChange = (idx: number, nextVarKey: string) => {
    const slot = activeTeam.slots[idx];
    if (!slot) return;
    const detail = detailsCache[slot.pokemonId];
    if (!detail) {
      updateSlot(idx, { variantKey: nextVarKey });
      return;
    }
    const variants = buildVariantsList(detail);
    const v = variants.find((x) => x.key === nextVarKey) || variants[0];
    const build = buildCompetitiveSetup(detail, v, movesDb, abilitiesDb);
    const firstItem = resolveHeldItemsList(build.item.enName || build.item.name)[0];
    updateSlot(idx, {
      variantKey: nextVarKey,
      abilityId: build.ability.id,
      itemId: firstItem?.id || slot.itemId
    });
  };

  // Resolve active slot profiles (types, stats, moves, ability, out-of-gen warning)
  const resolvedSlots = useMemo(() => {
    return activeTeam.slots.map((slot) => {
      if (!slot) return null;
      const idxItem = dexById.get(slot.pokemonId);
      const detail = detailsCache[slot.pokemonId];
      const variants = detail ? buildVariantsList(detail) : [];
      const activeVar = variants.find((v) => v.key === slot.variantKey) || variants[0] || null;
      const types: PokemonType[] = activeVar?.types || idxItem?.types || ['normal'];
      const stats = activeVar?.stats || idxItem?.stats || [60, 60, 60, 60, 60, 60];
      const showdownSlug = activeVar?.showdownSlug || slot.slug;
      const cobblemonSlug = activeVar?.cobblemonSlug || slot.slug;
      const outOfActiveGen = idxItem ? !enabledGenSet.has(idxItem.gen) : false;

      return {
        slot,
        idxItem,
        detail,
        variants,
        activeVar,
        types,
        stats,
        showdownSlug,
        cobblemonSlug,
        outOfActiveGen
      };
    });
  }, [activeTeam.slots, dexById, detailsCache, enabledGenSet]);

  const filledMembers = useMemo(
    () => resolvedSlots.filter((m): m is NonNullable<typeof m> => m !== null),
    [resolvedSlots]
  );

  // Real-time Team Diagnostics (18-type Defense Matrix + Offensive Coverage + Role Balance)
  const diagnostics = useMemo(() => {
    const defMatrix = {} as Record<
      PokemonType,
      { weak: number; quadWeak: number; resist: number; immune: number }
    >;
    for (const t of ALL_TYPES) {
      defMatrix[t] = { weak: 0, quadWeak: 0, resist: 0, immune: 0 };
    }

    const attackTypesUsed = new Set<PokemonType>();
    let physicalCount = 0;
    let specialCount = 0;
    let tankCount = 0;
    let supportCount = 0;

    for (const m of filledMembers) {
      const match = computeDefenseMatchups(m.types, m.slot.abilityId || undefined);
      for (const t of ALL_TYPES) {
        const mult = match.multipliers[t];
        if (mult === 0) defMatrix[t].immune++;
        else if (mult >= 4) {
          defMatrix[t].weak++;
          defMatrix[t].quadWeak++;
        } else if (mult > 1) defMatrix[t].weak++;
        else if (mult < 1) defMatrix[t].resist++;
      }

      // Offensive move types equipped
      for (const mvId of m.slot.moves) {
        const mv = mvId ? movesDb[mvId] : undefined;
        if (mv && mv[2] !== 'T' && mv[3] > 0) {
          attackTypesUsed.add(mv[1]);
        }
      }

      // Role classification from stats + ability
      const [hp, atk, def, spa, spd, spe] = m.stats;
      const effAtk =
        m.slot.abilityId === 'hugepower' || m.slot.abilityId === 'purepower' ? atk * 1.85 : atk;
      const maxOff = Math.max(effAtk, spa);
      const totalBulk = hp + def + spd;

      if (maxOff >= 95 || (maxOff >= 80 && spe >= 88) || maxOff >= totalBulk * 0.36) {
        if (effAtk >= spa) physicalCount++;
        else specialCount++;
      } else if (spe >= 95) {
        supportCount++;
      } else {
        tankCount++;
      }
    }

    // Critical alerts & positive pivots
    const dangerTypes = ALL_TYPES.filter(
      (t) => defMatrix[t].weak >= 3 || (defMatrix[t].weak >= 2 && defMatrix[t].resist === 0 && defMatrix[t].immune === 0)
    ).sort((a, b) => defMatrix[b].weak - defMatrix[a].weak);

    const immunityPivots = ALL_TYPES.filter((t) => defMatrix[t].immune > 0);

    // Offensive super-effective coverage across all 18 types
    const offSuperEff: PokemonType[] = [];
    const offGaps: PokemonType[] = [];
    for (const target of ALL_TYPES) {
      let hitsSE = false;
      for (const atkT of attackTypesUsed) {
        if (getAttackMultiplier(atkT, [target]) >= 2) {
          hitsSE = true;
          break;
        }
      }
      if (hitsSE) offSuperEff.push(target);
      else offGaps.push(target);
    }

    return {
      defMatrix,
      dangerTypes,
      immunityPivots,
      attackTypesUsed,
      offSuperEff,
      offGaps,
      roles: { physicalCount, specialCount, tankCount, supportCount }
    };
  }, [filledMembers, movesDb]);

  // Smart "Sugerir 6º membro / Completar Core" engine respecting strictly active Generations!
  const coreSuggestions = useMemo<SuggestedCandidate[]>(() => {
    if (!showSuggestions) return [];
    const existingIds = new Set(filledMembers.map((m) => m.slot.pokemonId));
    const existingTypes = new Set(filledMembers.flatMap((m) => m.types));

    // Identify priority weaknesses to patch
    const openWeaknesses = ALL_TYPES.filter(
      (t) =>
        diagnostics.defMatrix[t].weak >= 2 ||
        (diagnostics.defMatrix[t].weak >= 1 &&
          diagnostics.defMatrix[t].resist === 0 &&
          diagnostics.defMatrix[t].immune === 0)
    );

    const needSpecial =
      diagnostics.roles.physicalCount >= 2 && diagnostics.roles.specialCount === 0;
    const needPhysical =
      diagnostics.roles.specialCount >= 2 && diagnostics.roles.physicalCount === 0;
    const needTank = filledMembers.length >= 3 && diagnostics.roles.tankCount === 0;

    const candidates: SuggestedCandidate[] = [];

    for (const p of poolDex) {
      if (existingIds.has(p.id)) continue;
      // Prefer fully evolved species or Eviolite-grade bulky Pokémon (>= 455 BST)
      if (!p.isFinalStage && p.bst < 460) continue;
      // Avoid flooding recommendations with restricted 680+ box legendaries unless pool is tiny
      if (p.isLegendary && !p.isSubLegendary && p.bst >= 660) continue;

      const bestDefAb = (p.abilityIds || []).find((a) =>
        ['levitate', 'flashfire', 'waterabsorb', 'voltabsorb', 'sapsipper', 'eartheater', 'thickfat', 'stormdrain', 'lightningrod', 'purifyingsalt'].includes(a)
      );
      const match = computeDefenseMatchups(p.types, bestDefAb);

      let score = Math.min(p.bst, 600) * 0.09;
      const reasons: string[] = [];

      // 1. Reward resisting / being immune to team's open weaknesses
      let immPatches = 0;
      let resPatches = 0;
      const patchedNames: string[] = [];
      for (const wt of openWeaknesses) {
        const mult = match.multipliers[wt];
        const severity = diagnostics.defMatrix[wt].weak;
        if (mult === 0) {
          score += 22 * severity;
          immPatches++;
          patchedNames.push(`Imune ${getTypeLabel(wt, journey.lang)} (0×)`);
        } else if (mult < 1) {
          score += 13 * severity;
          resPatches++;
          if (patchedNames.length < 2) {
            patchedNames.push(`Resiste ${getTypeLabel(wt, journey.lang)}`);
          }
        } else if (mult > 1) {
          // Penalize compounding existing weaknesses!
          score -= 18 * severity;
        }
      }
      for (const r of patchedNames.slice(0, 2)) reasons.push(r);

      // 2. Reward covering missing offensive gaps with STAB
      let offHits = 0;
      const hitNames: string[] = [];
      for (const gap of diagnostics.offGaps) {
        if (p.types.some((t) => getAttackMultiplier(t, [gap]) >= 2)) {
          score += 6;
          offHits++;
          if (hitNames.length < 2) hitNames.push(getTypeLabel(gap, journey.lang));
        }
      }
      if (offHits > 0 && reasons.length < 3) {
        reasons.push(`STAB contra ${hitNames.join('/')}`);
      }

      // 3. Reward type diversity
      const bringsNewType = p.types.some((t) => !existingTypes.has(t));
      if (bringsNewType) score += 8;

      // 4. Role balance bonus
      const [hp, atk, def, spa, spd] = p.stats;
      if (needSpecial && spa >= 100 && spa > atk) {
        score += 18;
        reasons.push('Atacante Especial');
      } else if (needPhysical && atk >= 100 && atk > spa) {
        score += 18;
        reasons.push('Atacante Físico');
      } else if (needTank && hp + def + spd >= 270) {
        score += 16;
        reasons.push('Muralha / Bulk');
      }

      // Bonus for Cobblemon native implementation & solid defensive typing
      if (p.implemented) score += 4;
      if (match.quadWeak.length > 0) score -= 7;
      if (immPatches + resPatches === 0 && filledMembers.length > 0) score -= 12;

      if (reasons.length === 0) {
        reasons.push(p.roleTag || `BST ${p.bst}`);
      }

      candidates.push({ pokemon: p, score, reasons: reasons.slice(0, 3) });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, 6);
  }, [showSuggestions, filledMembers, diagnostics, poolDex, journey.lang]);

  // Picker search results (strictly inside active Generations pool!)
  const pickerResults = useMemo(() => {
    if (pickerSlotIndex === null) return [];
    const q = pickerQuery.trim();
    if (!q) {
      return [...poolDex].sort((a, b) => b.bst - a.bst).slice(0, 36);
    }
    return poolDex
      .map((p) => ({ p, score: fuzzyScorePokemon(p, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map((x) => x.p);
  }, [pickerSlotIndex, pickerQuery, poolDex]);

  const exportTeamShowdown = () => {
    if (filledMembers.length === 0) {
      onToast('Adicione pelo menos 1 Pokémon antes de exportar.');
      return;
    }
    const blocks = filledMembers.map((m) => {
      const itemInfo = resolveHeldItem(m.slot.itemId);
      const abInfo = abilitiesDb[m.slot.abilityId];
      const abName = abInfo?.[3] || abInfo?.[0] || m.slot.abilityId;
      const moveLines = m.slot.moves
        .filter(Boolean)
        .map((id) => `- ${movesDb[id]?.[8] || movesDb[id]?.[0] || id}`);
      const formLabel =
        m.activeVar && m.activeVar.key !== 'base' ? `${m.slot.name}-${m.activeVar.label}` : m.slot.name;
      return [
        `${formLabel} @ ${itemInfo.enName}`,
        `Ability: ${abName}`,
        ...(m.slot.shiny ? ['Shiny: Yes'] : []),
        ...moveLines
      ].join('\n');
    });
    navigator.clipboard?.writeText(blocks.join('\n\n'));
    onToast('Time exportado no formato Pokémon Showdown!');
  };

  return (
    <section className="module-page" aria-label="Construtor e Analisador de Equipes">
      <div className="module-hero">
        <div>
          <h1>Team Builder Tático & Analisador de Equipes</h1>
          <p>
            Monte múltiplos times salvos no navegador, ajuste golpes, habilidades e itens segurados e receba diagnóstico em tempo real da cobertura defensiva, ofensiva e recomendações de core respeitando suas gerações ativas ({formatEnabledGensBadge(journey.enabledGens)}).
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm${showSuggestions ? ' btn-primary' : ''}`}
            onClick={() => setShowSuggestions((v) => !v)}
          >
            ✨ {filledMembers.length < 6 ? 'Sugerir Próximo Membro / Completar Core' : 'Ver Sugestões de Core'}
          </button>
          <button type="button" className="btn btn-sm" onClick={exportTeamShowdown}>
            Exportar Showdown
          </button>
        </div>
      </div>

      {/* Multi-Team Bar */}
      <div className="tb-teams-bar">
        <div className="tb-team-tabs">
          {teams.map((t) => {
            const count = t.slots.filter(Boolean).length;
            const isAct = t.id === activeTeam.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`tb-team-tab${isAct ? ' active' : ''}`}
                onClick={() => {
                  setRenaming(false);
                  onUpdateTeams(teams, t.id);
                }}
              >
                <span>{t.name}</span>
                <span className="mono" style={{ fontSize: '0.7rem', opacity: 0.8 }}>
                  {count}/6
                </span>
              </button>
            );
          })}
          <button type="button" className="btn btn-sm" onClick={handleAddTeam}>
            + Novo Time
          </button>
        </div>

        <div className="tb-team-actions">
          {renaming ? (
            <form
              style={{ display: 'inline-flex', gap: 5 }}
              onSubmit={(e) => {
                e.preventDefault();
                commitRename();
              }}
            >
              <input
                type="text"
                className="tb-select"
                style={{ width: 150 }}
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                autoFocus
                placeholder="Ex.: Time Johto"
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Salvar
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setRenameDraft(activeTeam.name);
                setRenaming(true);
              }}
            >
              Renomear
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={handleDuplicateTeam}>
            Duplicar
          </button>
          <button type="button" className="btn btn-sm" onClick={handleDeleteTeam}>
            {teams.length > 1 ? 'Excluir' : 'Limpar'}
          </button>
        </div>
      </div>

      {/* Smart Core Suggestions Drawer */}
      {showSuggestions && (
        <div className="panel" style={{ borderColor: 'var(--accent-border)' }}>
          <div className="panel-head">
            <div>
              <h2 style={{ fontSize: '1rem' }}>
                Recomendações Inteligentes de Core ({formatEnabledGensBadge(journey.enabledGens)})
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Calculado estritamente com Pokémon das suas gerações liberadas para fechar fraquezas abertas, equilibrar funções e ampliar cobertura STAB.
              </p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => setShowSuggestions(false)}>
              Ocultar
            </button>
          </div>

          <div className="tb-suggest-grid">
            {coreSuggestions.map(({ pokemon: p, reasons }) => (
              <div key={p.id} className="tb-suggest-card">
                <div className="tb-suggest-head">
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
                    <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{p.name}</div>
                    <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                      #{String(p.id).padStart(4, '0')} · Gen {p.gen} · BST {p.bst}
                    </div>
                    <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                      {p.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="tb-suggest-reasons">
                  {reasons.map((r) => (
                    <span key={r} className="tb-reason-tag">
                      {r}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => void addPokemonToSlot(p)}
                  >
                    + Adicionar
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onOpenPokemon(p.slug)}
                  >
                    Ficha
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6 Team Slots Grid */}
      <div className="tb-slots-grid">
        {resolvedSlots.map((member, idx) => {
          if (!member) {
            return (
              <button
                key={`empty-${idx}`}
                type="button"
                className="tb-slot-card tb-slot-empty"
                onClick={() => setPickerSlotIndex(idx)}
              >
                <div style={{ fontSize: '1.6rem', opacity: 0.7 }}>+</div>
                <strong className="display-font" style={{ fontSize: '0.92rem' }}>
                  Slot {idx + 1} — Adicionar Pokémon
                </strong>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}>
                  Pool ativo: {formatEnabledGensBadge(journey.enabledGens)} ({poolDex.length} disponíveis)
                </span>
              </button>
            );
          }

          const { slot, idxItem, detail, variants, activeVar, types, showdownSlug, cobblemonSlug, outOfActiveGen } = member;
          const primaryColor = TYPE_META[types[0]]?.color || '#38bdf8';

          // Collect full legal learnset for move dropdowns
          const learnsetOptions: { id: string; label: string; capLocked: boolean }[] = [];
          const seenMv = new Set<string>();
          if (activeVar) {
            for (const [lv, id] of activeVar.moves.levelUp) {
              if (seenMv.has(id) || !movesDb[id]) continue;
              seenMv.add(id);
              const mv = movesDb[id];
              const mName = journey.lang === 'en' ? mv[8] || mv[0] : mv[0];
              const locked = journey.levelCapEnabled && lv > journey.levelCap;
              learnsetOptions.push({
                id,
                label: `${mName} (${getTypeLabel(mv[1], journey.lang)} · Nv.${lv}${locked ? ' 🔒' : ''})`,
                capLocked: locked
              });
            }
            for (const id of [
              ...activeVar.moves.evolution,
              ...activeVar.moves.tm,
              ...activeVar.moves.egg,
              ...activeVar.moves.tutor
            ]) {
              if (seenMv.has(id) || !movesDb[id]) continue;
              seenMv.add(id);
              const mv = movesDb[id];
              const mName = journey.lang === 'en' ? mv[8] || mv[0] : mv[0];
              learnsetOptions.push({
                id,
                label: `${mName} (${getTypeLabel(mv[1], journey.lang)}${mv[3] ? ` · ${mv[3]}` : ' · Status'})`,
                capLocked: false
              });
            }
          }

          const abSlots = activeVar?.abilities || detail?.abilities || [];
          const resolvedItem = resolveHeldItem(slot.itemId);

          return (
            <div
              key={slot.uid}
              className="tb-slot-card is-filled"
              style={{ ['--slot-accent' as string]: primaryColor }}
            >
              <div className="tb-slot-head">
                <div
                  className="tb-slot-sprite"
                  onClick={() => onOpenPokemon(slot.slug)}
                  title="Abrir ficha completa"
                >
                  <PokemonSprite
                    dexId={slot.pokemonId}
                    name={slot.name}
                    cobblemonSlug={cobblemonSlug}
                    showdownSlug={showdownSlug}
                    shiny={slot.shiny}
                    isBaseForm={slot.variantKey === 'base'}
                    implemented={idxItem?.implemented ?? true}
                    mode={spriteMode}
                  />
                </div>

                <div className="tb-slot-meta">
                  <div className="tb-slot-name-row">
                    <span
                      className="tb-slot-name"
                      onClick={() => onOpenPokemon(slot.slug)}
                      title={slot.name}
                    >
                      {slot.name}
                    </span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className={`icon-btn${slot.shiny ? ' active' : ''}`}
                        style={{ width: 26, height: 26, fontSize: '0.75rem' }}
                        onClick={() => updateSlot(idx, { shiny: !slot.shiny })}
                        title="Alternar Shiny"
                      >
                        ★
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 26, height: 26, fontSize: '0.75rem' }}
                        onClick={() => setPickerSlotIndex(idx)}
                        title="Trocar Pokémon"
                      >
                        ⇄
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 26, height: 26, fontSize: '0.75rem' }}
                        onClick={() => removeSlot(idx)}
                        title="Remover do time"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                    {types.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />
                    ))}
                    {outOfActiveGen && (
                      <span className="cap-badge-locked" title="Fora das gerações liberadas na sua Jornada">
                        Fora da Gen
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Variant + Ability */}
              <div className="tb-slot-controls">
                {variants.length > 1 ? (
                  <select
                    className="tb-select"
                    value={slot.variantKey}
                    onChange={(e) => handleVariantChange(idx, e.target.value)}
                    aria-label="Forma"
                  >
                    {variants.map((v) => (
                      <option key={v.key} value={v.key}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="tb-select" style={{ color: 'var(--text-dim)', display: 'flex', alignItems: 'center' }}>
                    Forma Base
                  </div>
                )}

                <select
                  className="tb-select"
                  value={slot.abilityId}
                  onChange={(e) => updateSlot(idx, { abilityId: e.target.value })}
                  aria-label="Habilidade"
                >
                  {abSlots.map((ab) => {
                    const info = abilitiesDb[ab.id];
                    const abLabel = journey.lang === 'en' ? info?.[3] || info?.[0] || ab.id : info?.[0] || ab.id;
                    return (
                      <option key={ab.id} value={ab.id}>
                        {abLabel}
                        {ab.hidden ? ' (HA)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Held Item Selector + Real Sprite Chip */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ItemChip item={resolvedItem} lang={journey.lang} compact />
                  <select
                    className="tb-select"
                    style={{ flex: 1 }}
                    value={HELD_ITEMS_CATALOG.some((it) => it.id === resolvedItem.id) ? resolvedItem.id : ''}
                    onChange={(e) => {
                      if (e.target.value) updateSlot(idx, { itemId: e.target.value });
                    }}
                    aria-label="Item Segurado"
                  >
                    {!HELD_ITEMS_CATALOG.some((it) => it.id === resolvedItem.id) && (
                      <option value="">{resolvedItem.enName}</option>
                    )}
                    {HELD_ITEMS_CATALOG.map((it) => (
                      <option key={it.id} value={it.id}>
                        {journey.lang === 'en' ? it.enName : it.ptName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 4 Move Slots */}
              <div className="tb-moves-grid">
                {[0, 1, 2, 3].map((mIdx) => {
                  const mvId = slot.moves[mIdx] || '';
                  return (
                    <select
                      key={mIdx}
                      className="tb-move-select"
                      value={mvId}
                      onChange={(e) => {
                        const nextMoves: [string, string, string, string] = [...slot.moves];
                        nextMoves[mIdx] = e.target.value;
                        updateSlot(idx, { moves: nextMoves });
                      }}
                      aria-label={`Golpe ${mIdx + 1}`}
                    >
                      <option value="">— Golpe {mIdx + 1} —</option>
                      {learnsetOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  );
                })}
              </div>

              <div className="tb-slot-footer">
                <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                  BST {member.stats.reduce((a, b) => a + b, 0)}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '3px 9px', fontSize: '0.72rem' }}
                  onClick={() => applyAutoBuildToSlot(idx)}
                  disabled={!detail}
                >
                  ⚡ Auto-Build
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Real-Time Diagnostic Dashboard */}
      {filledMembers.length > 0 ? (
        <div className="tb-diag-grid">
          {/* Left: 18-Type Defensive Coverage Matrix */}
          <div className="panel">
            <div className="panel-head">
              <h2 style={{ fontSize: '1rem' }}>Matriz de Cobertura Defensiva (18 Tipos)</h2>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                <span className="tb-cnt-weak">F</span> Fraco · <span className="tb-cnt-res">R</span> Resiste ·{' '}
                <span className="tb-cnt-imm">I</span> Imune
              </span>
            </div>

            <div className="tb-alerts-stack">
              {diagnostics.dangerTypes.length > 0 ? (
                diagnostics.dangerTypes.slice(0, 4).map((dt) => {
                  const cell = diagnostics.defMatrix[dt];
                  const isCrit = cell.weak >= 3;
                  return (
                    <div key={dt} className={`tb-alert ${isCrit ? 'danger' : 'warn'}`}>
                      <span>{isCrit ? '🚨' : '⚠️'}</span>
                      <div>
                        <strong>
                          {isCrit ? 'Alerta Crítico' : 'Fraqueza Aberta'} a {getTypeLabel(dt, journey.lang)}:
                        </strong>{' '}
                        {cell.weak} Pokémon do time são fracos a {getTypeLabel(dt, journey.lang)}
                        {cell.resist + cell.immune === 0
                          ? ' e ninguém resiste ou anula este tipo!'
                          : ` (apenas ${cell.resist} resistem / ${cell.immune} imunes).`}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="tb-alert good">
                  <span>✅</span>
                  <div>
                    <strong>Equilíbrio Defensivo Sólido!</strong> Nenhuma fraqueza crítica acumulada nos {filledMembers.length} membros atuais.
                  </div>
                </div>
              )}

              {diagnostics.immunityPivots.length > 0 && (
                <div className="tb-alert good">
                  <span>🛡️</span>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                    <strong>Pivots de Imunidade (0×):</strong>
                    {diagnostics.immunityPivots.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="tb-matrix-grid">
              {ALL_TYPES.map((t) => {
                const c = diagnostics.defMatrix[t];
                const isDanger = c.weak >= 3 || (c.weak >= 2 && c.resist === 0 && c.immune === 0);
                const isSafe = c.weak === 0 && (c.resist >= 1 || c.immune >= 1);
                return (
                  <div
                    key={t}
                    className={`tb-matrix-cell${isDanger ? ' is-danger' : isSafe ? ' is-safe' : ''}`}
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: TYPE_META[t].color, fontSize: '0.76rem', fontWeight: 700 }}>
                      <TypeIcon type={t} size={13} />
                      <span>{getTypeLabel(t, journey.lang)}</span>
                    </div>
                    <div className="tb-matrix-counts">
                      {c.weak > 0 && <span className="tb-cnt-weak" title="Fracos">{c.weak}F</span>}
                      {c.resist > 0 && <span className="tb-cnt-res" title="Resistem">{c.resist}R</span>}
                      {c.immune > 0 && <span className="tb-cnt-imm" title="Imunes">{c.immune}I</span>}
                      {c.weak === 0 && c.resist === 0 && c.immune === 0 && (
                        <span style={{ color: 'var(--text-dim)' }}>—</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Offensive Coverage & Role Balance */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="panel">
              <div className="panel-head">
                <h2 style={{ fontSize: '0.98rem' }}>Equilíbrio de Funções</h2>
                <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  {filledMembers.length}/6 slots
                </span>
              </div>
              <div className="tb-role-bars">
                <div className="tb-role-box">
                  <span>⚔️ Atacantes Físicos</span>
                  <span className="tb-role-num">{diagnostics.roles.physicalCount}</span>
                </div>
                <div className="tb-role-box">
                  <span>✨ Atacantes Especiais</span>
                  <span className="tb-role-num">{diagnostics.roles.specialCount}</span>
                </div>
                <div className="tb-role-box">
                  <span>🛡️ Tanks / Muralhas</span>
                  <span className="tb-role-num">{diagnostics.roles.tankCount}</span>
                </div>
                <div className="tb-role-box">
                  <span>🧭 Suportes / Pivots</span>
                  <span className="tb-role-num">{diagnostics.roles.supportCount}</span>
                </div>
              </div>

              {diagnostics.roles.physicalCount >= 4 && diagnostics.roles.specialCount === 0 && (
                <div className="tb-alert warn" style={{ marginTop: 10 }}>
                  <span>⚠️</span>
                  <span>Time 100% Físico: vulnerável a Intimidate, Will-O-Wisp e muralhas físicas!</span>
                </div>
              )}
              {diagnostics.roles.specialCount >= 4 && diagnostics.roles.physicalCount === 0 && (
                <div className="tb-alert warn" style={{ marginTop: 10 }}>
                  <span>⚠️</span>
                  <span>Time 100% Especial: pode travar contra muralhas especiais como Blissey ou Snorlax.</span>
                </div>
              )}
            </div>

            <div className="panel">
              <div className="panel-head">
                <h2 style={{ fontSize: '0.98rem' }}>Cobertura Ofensiva (Golpes Equipados)</h2>
                <span className="mono" style={{ fontSize: '0.75rem', color: '#4ade80' }}>
                  {diagnostics.offSuperEff.length}/18 tipos (2×)
                </span>
              </div>

              <div className="typelab-tiers">
                <div className="typelab-tier-card tier-025x">
                  <div className="typelab-tier-head">
                    <span style={{ color: '#4ade80' }}>Alvos atingidos Super Efetivo (2×)</span>
                    <span className="mono">{diagnostics.offSuperEff.length}</span>
                  </div>
                  <div className="typelab-badges-wrap">
                    {diagnostics.offSuperEff.length > 0 ? (
                      diagnostics.offSuperEff.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />
                      ))
                    ) : (
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>
                        Equipe golpes ofensivos nos slots para calcular cobertura.
                      </span>
                    )}
                  </div>
                </div>

                {diagnostics.offGaps.length > 0 && (
                  <div className="typelab-tier-card tier-2x">
                    <div className="typelab-tier-head">
                      <span style={{ color: '#fb923c' }}>Gaps Ofensivos (sem resposta 2× ainda)</span>
                      <span className="mono">{diagnostics.offGaps.length}</span>
                    </div>
                    <div className="typelab-badges-wrap">
                      {diagnostics.offGaps.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <div style={{ fontSize: '1.8rem' }}>🛡️</div>
          <strong>Monte sua equipe tática do Cobbleverse</strong>
          <span style={{ fontSize: '0.84rem', maxWidth: 480 }}>
            Clique em qualquer slot acima para escolher seus Pokémon (já configurados automaticamente com a melhor build) ou clique em <strong>Sugerir Próximo Membro</strong> para receber recomendações do seu pool de gerações ativas.
          </span>
        </div>
      )}

      {/* Pokémon Picker Modal */}
      {pickerSlotIndex !== null && (
        <div className="modal-backdrop" onClick={() => setPickerSlotIndex(null)}>
          <div className="tb-picker-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <h2 className="display-font" style={{ margin: 0, fontSize: '1.05rem' }}>
                  Escolher Pokémon para o Slot {pickerSlotIndex + 1}
                </h2>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Respeitando gerações ativas: {formatEnabledGensBadge(journey.enabledGens)} ({poolDex.length} espécies)
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-sm" onClick={onOpenJourney}>
                  Alterar Gens
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setPickerSlotIndex(null)}
                  aria-label="Fechar"
                >
                  ✕
                </button>
              </div>
            </div>

            <input
              type="search"
              className="search-input"
              style={{ paddingLeft: 12 }}
              autoFocus
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Busca fuzzy: nome, #número, tipo, habilidade (Intimidate) ou função (Sweeper, Muralha)..."
            />

            <div className="tb-picker-grid">
              {pickerResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="tb-picker-card"
                  onClick={() => void addPokemonToSlot(p, pickerSlotIndex)}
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong style={{ fontSize: '0.86rem' }}>{p.name}</strong>
                      <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--accent-bright)' }}>
                        BST {p.bst}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                      {p.types.map((t) => (
                        <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />
                      ))}
                      {p.roleTag && (
                        <span style={{ fontSize: '0.66rem', color: 'var(--text-dim)', alignSelf: 'center' }}>
                          · {p.roleTag}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
              {pickerResults.length === 0 && (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 24, color: 'var(--text-dim)' }}>
                  Nenhum Pokémon encontrado nas gerações ativas ({formatEnabledGensBadge(journey.enabledGens)}).
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
