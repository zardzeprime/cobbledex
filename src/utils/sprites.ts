import type { SpriteMode } from '../data/dataStore';

export interface SpriteCandidate {
  url: string;
  source: 'Cobblemon' | 'Showdown' | 'PokéAPI';
}

export interface SpriteQuery {
  dexId: number;
  cobblemonSlug: string;
  showdownSlug: string;
  shiny?: boolean;
  isBaseForm?: boolean;
  mode?: SpriteMode;
}

/**
 * Builds an ordered fallback chain of sprite URLs.
 * - Normal mode prioritizes official Cobblemon voxel renders from cobblemon.tools,
 *   automatically falling back to Pokémon Showdown HOME/Dex and PokéAPI official sprites.
 * - Shiny mode uses verified Shiny sprites from Pokémon Showdown HOME & PokéAPI
 *   (since cobblemon.tools currently serves normal textures only).
 */
export function buildSpriteChain(q: SpriteQuery): SpriteCandidate[] {
  const { dexId, cobblemonSlug, showdownSlug, shiny = false, isBaseForm = true, mode = 'cobblemon' } = q;
  const list: SpriteCandidate[] = [];
  const seen = new Set<string>();

  const add = (url: string, source: SpriteCandidate['source']) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    list.push({ url, source });
  };

  const cobbleUrl = `https://cobblemon.tools/pokedex/pokemon/${cobblemonSlug}/sprite.png`;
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
    // Shiny sprites: Showdown HOME Shiny -> PokéAPI HOME Shiny (base) -> Showdown Dex/Gen5 Shiny -> PokéAPI Artwork/Pixel
    if (mode === 'pixel') {
      add(sdGen5, 'Showdown');
      if (isBaseForm) add(pokeapiPixel, 'PokéAPI');
      add(sdHome, 'Showdown');
    } else {
      add(sdHome, 'Showdown');
      if (isBaseForm) add(pokeapiHome, 'PokéAPI');
      add(sdDex, 'Showdown');
      if (isBaseForm) add(pokeapiArt, 'PokéAPI');
      add(sdGen5, 'Showdown');
      if (isBaseForm) add(pokeapiPixel, 'PokéAPI');
    }
    // Ultimate non-shiny fallback if an exotic Mega/form lacks a shiny sprite
    add(`https://play.pokemonshowdown.com/sprites/home/${showdownSlug}.png`, 'Showdown');
    add(cobbleUrl, 'Cobblemon');
    return list;
  }

  if (mode === 'cobblemon') {
    add(cobbleUrl, 'Cobblemon');
    add(sdHome, 'Showdown');
    if (isBaseForm) add(pokeapiArt, 'PokéAPI');
    add(sdDex, 'Showdown');
    if (isBaseForm) add(pokeapiHome, 'PokéAPI');
    add(sdGen5, 'Showdown');
    if (isBaseForm) add(pokeapiPixel, 'PokéAPI');
    // Final safety fallback for custom Cobbleverse forms (e.g. Armored Mewtwo / Shadow Lugia)
    if (!isBaseForm) {
      add(pokeapiHome, 'PokéAPI');
      add(pokeapiArt, 'PokéAPI');
    }
  } else if (mode === 'official') {
    if (isBaseForm) add(pokeapiArt, 'PokéAPI');
    add(sdHome, 'Showdown');
    if (isBaseForm) add(pokeapiHome, 'PokéAPI');
    add(cobbleUrl, 'Cobblemon');
    add(sdDex, 'Showdown');
    add(sdGen5, 'Showdown');
    if (!isBaseForm) add(pokeapiArt, 'PokéAPI');
  } else {
    // pixel
    add(sdGen5, 'Showdown');
    if (isBaseForm) add(pokeapiPixel, 'PokéAPI');
    add(sdDex, 'Showdown');
    add(cobbleUrl, 'Cobblemon');
    add(sdHome, 'Showdown');
    if (!isBaseForm) add(pokeapiPixel, 'PokéAPI');
  }

  return list;
}
