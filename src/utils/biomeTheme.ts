export type BiomePedestalKind =
  | 'grass'
  | 'nether'
  | 'end'
  | 'water'
  | 'snow'
  | 'desert'
  | 'badlands'
  | 'sculk'
  | 'stone'
  | 'mycelium'
  | 'swamp';

export function getBiomePedestal(biomes: string[], fallbackTypes?: string[]): BiomePedestalKind {
  const joined = (biomes || []).join(' ').toLowerCase();
  if (/the end|end\b/.test(joined)) return 'end';
  if (/nether|basalt|crimson|warped/.test(joined)) return 'nether';
  if (/deep dark|sculk/.test(joined)) return 'sculk';
  if (/neve|gelo|snow|ice|frozen/.test(joined)) return 'snow';
  if (/badlands|mesa/.test(joined)) return 'badlands';
  if (/deserto|desert/.test(joined)) return 'desert';
  if (/cogumelo|mushroom/.test(joined)) return 'mycelium';
  if (/oceano|rio|praia|ocean|river|beach/.test(joined)) return 'water';
  if (/pântano|pantano|sombria|swamp/.test(joined)) return 'swamp';
  if (/caverna|montanha|colina|estrutura|cave|hill|mountain/.test(joined)) return 'stone';
  if (/floresta|planície|planicie|selva|savana|taiga|overworld/.test(joined)) return 'grass';

  // Type-based fallback for evolution-only species
  const t0 = fallbackTypes?.[0] || '';
  if (t0 === 'water') return 'water';
  if (t0 === 'fire') return 'nether';
  if (t0 === 'ice') return 'snow';
  if (t0 === 'rock' || t0 === 'steel') return 'stone';
  if (t0 === 'ground') return 'desert';
  if (t0 === 'ghost' || t0 === 'dark') return 'sculk';
  if (t0 === 'psychic' || t0 === 'dragon') return 'end';
  return 'grass';
}
