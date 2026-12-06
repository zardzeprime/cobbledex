import type { SpriteMode } from '../data/dataStore';

export interface SpriteCandidate {
  url: string;
  source: 'Cobblemon' | 'Showdown' | 'PokéAPI';
  animated?: boolean;
}

export interface SpriteQuery {
  dexId: number;
  cobblemonSlug: string;
  showdownSlug: string;
  shiny?: boolean;
  isBaseForm?: boolean;
  implemented?: boolean;
  mode?: SpriteMode;
}

/**
 * Builds an ordered fallback chain of sprite URLs with zero broken images:
 * - 'cobblemon': Official Cobblemon 3D voxel render (when base non-shiny & implemented),
 *   gracefully falling back to Showdown HOME & PokéAPI Official Artwork.
 * - 'official': High-definition Official Artwork / HOME render (great for esports cards).
 * - 'animated': Pokémon Showdown animated battle sprites (ani / ani-shiny GIFs) with
 *   Gen 5 classic sprite & HOME fallback for Gen 9 / Legends Z-A custom Megas.
 */
export function buildSpriteChain(q: SpriteQuery): SpriteCandidate[] {
  const {
    dexId,
    cobblemonSlug,
    showdownSlug,
    shiny = false,
    isBaseForm = true,
    implemented = true,
    mode = 'cobblemon'
  } = q;
  const list: SpriteCandidate[] = [];
  const seen = new Set<string>();

  const add = (url: string, source: SpriteCandidate['source'], animated = false) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    list.push({ url, source, animated });
  };

  const canUseCobbleTools = isBaseForm && !shiny && implemented;
  const cobbleUrl = `https://cobblemon.tools/pokedex/pokemon/${cobblemonSlug}/sprite.png`;

  const sdAni = shiny
    ? `https://play.pokemonshowdown.com/sprites/ani-shiny/${showdownSlug}.gif`
    : `https://play.pokemonshowdown.com/sprites/ani/${showdownSlug}.gif`;
  const sdHome = shiny
    ? `https://play.pokemonshowdown.com/sprites/home-shiny/${showdownSlug}.png`
    : `https://play.pokemonshowdown.com/sprites/home/${showdownSlug}.png`;
  const sdDex = shiny
    ? `https://play.pokemonshowdown.com/sprites/dex-shiny/${showdownSlug}.png`
    : `https://play.pokemonshowdown.com/sprites/dex/${showdownSlug}.png`;
  const sdGen5 = shiny
    ? `https://play.pokemonshowdown.com/sprites/gen5-shiny/${showdownSlug}.png`
    : `https://play.pokemonshowdown.com/sprites/gen5/${showdownSlug}.png`;

  const pokeapiHome = shiny
    ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/shiny/${dexId}.png`
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/${dexId}.png`;
  const pokeapiArt = shiny
    ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${dexId}.png`
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dexId}.png`;
  const pokeapiPixel = shiny
    ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${dexId}.png`
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dexId}.png`;

  if (shiny) {
    if (mode === 'animated') {
      add(sdAni, 'Showdown', true);
      add(sdGen5, 'Showdown');
      if (isBaseForm) add(pokeapiPixel, 'PokéAPI');
      add(sdHome, 'Showdown');
      if (isBaseForm) add(pokeapiHome, 'PokéAPI');
    } else if (mode === 'official') {
      if (isBaseForm) add(pokeapiArt, 'PokéAPI');
      add(sdHome, 'Showdown');
      if (isBaseForm) add(pokeapiHome, 'PokéAPI');
      add(sdDex, 'Showdown');
      add(sdGen5, 'Showdown');
    } else {
      add(sdHome, 'Showdown');
      if (isBaseForm) add(pokeapiHome, 'PokéAPI');
      add(sdDex, 'Showdown');
      if (isBaseForm) add(pokeapiArt, 'PokéAPI');
      add(sdGen5, 'Showdown');
      if (isBaseForm) add(pokeapiPixel, 'PokéAPI');
    }
    // Ultimate safety fallback if an exotic Mega/custom form lacks a shiny sprite
    add(`https://play.pokemonshowdown.com/sprites/home/${showdownSlug}.png`, 'Showdown');
    add(pokeapiHome, 'PokéAPI');
    add(pokeapiArt, 'PokéAPI');
    return list;
  }

  if (mode === 'cobblemon') {
    if (canUseCobbleTools) add(cobbleUrl, 'Cobblemon');
    add(sdHome, 'Showdown');
    if (isBaseForm) add(pokeapiArt, 'PokéAPI');
    add(sdDex, 'Showdown');
    if (isBaseForm) add(pokeapiHome, 'PokéAPI');
    add(sdGen5, 'Showdown');
    if (isBaseForm) add(pokeapiPixel, 'PokéAPI');
    if (!isBaseForm) {
      add(pokeapiHome, 'PokéAPI');
      add(pokeapiArt, 'PokéAPI');
    }
  } else if (mode === 'official') {
    if (isBaseForm) add(pokeapiArt, 'PokéAPI');
    add(sdHome, 'Showdown');
    if (isBaseForm) add(pokeapiHome, 'PokéAPI');
    if (canUseCobbleTools) add(cobbleUrl, 'Cobblemon');
    add(sdDex, 'Showdown');
    add(sdGen5, 'Showdown');
    if (!isBaseForm) add(pokeapiArt, 'PokéAPI');
  } else {
    // animated (Showdown Ani GIF -> Gen5 Classic -> PokéAPI Pixel -> HOME)
    add(sdAni, 'Showdown', true);
    add(sdGen5, 'Showdown');
    if (isBaseForm) add(pokeapiPixel, 'PokéAPI');
    add(sdDex, 'Showdown');
    add(sdHome, 'Showdown');
    if (isBaseForm) add(pokeapiArt, 'PokéAPI');
    if (!isBaseForm) add(pokeapiPixel, 'PokéAPI');
  }

  return list;
}
