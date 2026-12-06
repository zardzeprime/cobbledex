import type { ActiveVariant, PokemonDetail } from '../types/pokemon';

export function buildVariantsList(pokemon: PokemonDetail): ActiveVariant[] {
  const base: ActiveVariant = {
    key: 'base',
    label: 'Normal',
    category: 'base',
    types: pokemon.types,
    stats: pokemon.stats,
    bst: pokemon.bst,
    abilities: pokemon.abilities,
    heightM: pokemon.size.heightM,
    weightKg: pokemon.size.weightKg,
    baseScale: pokemon.size.baseScale,
    hitboxH: pokemon.size.hitboxH,
    minM: pokemon.size.minM,
    maxM: pokemon.size.maxM,
    minBlocks: pokemon.size.minBlocks,
    maxBlocks: pokemon.size.maxBlocks,
    cobblemonSlug: pokemon.slug,
    showdownSlug: pokemon.slug,
    moves: pokemon.moves,
    drops: pokemon.drops
  };

  const formVariants: ActiveVariant[] = pokemon.forms.map((f) => {
    const bst = f.stats.reduce((a, b) => a + b, 0);
    return {
      key: f.id,
      label: f.name,
      category: f.category,
      types: f.types,
      stats: f.stats,
      bst,
      abilities: f.abilities.length ? f.abilities : pokemon.abilities,
      heightM: f.heightM,
      weightKg: f.weightKg,
      baseScale: f.baseScale,
      hitboxH: f.hitboxH,
      minM: Number((f.heightM * 0.8).toFixed(2)),
      maxM: Number((f.heightM * 1.2).toFixed(2)),
      minBlocks: Number((f.hitboxH * 0.8).toFixed(2)),
      maxBlocks: Number((f.hitboxH * 1.2).toFixed(2)),
      cobblemonSlug: f.cobblemonSlug,
      showdownSlug: f.showdownSlug,
      moves: f.moves || pokemon.moves,
      drops: f.drops?.length ? f.drops : pokemon.drops
    };
  });

  return [base, ...formVariants];
}

export function formatDexNum(id: number): string {
  return `#${String(id).padStart(4, '0')}`;
}

export const RARITY_META: Record<string, { label: string; cls: string }> = {
  common: { label: 'Comum', cls: 'rarity-common' },
  uncommon: { label: 'Incomum', cls: 'rarity-uncommon' },
  rare: { label: 'Raro', cls: 'rarity-rare' },
  'ultra-rare': { label: 'Ultra-Raro', cls: 'rarity-ultra' }
};
