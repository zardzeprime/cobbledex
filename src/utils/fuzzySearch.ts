import { TYPE_META } from '../data/typesChart';
import type { DexIndexItem } from '../types/pokemon';

export function normalizeSearch(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Fast bounded Levenshtein distance (early exits if distance > maxDist)
 * for typo-tolerant Pokédex search (e.g. "charzard" -> "charizard", "garchmp" -> "garchomp").
 */
function boundedEditDistance(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[b.length];
}

function isOrderedSubsequence(needle: string, haystack: string): boolean {
  if (needle.length < 3 || needle.length > haystack.length) return false;
  let ni = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack.charCodeAt(hi) === needle.charCodeAt(ni)) ni++;
  }
  return ni === needle.length;
}

/**
 * Scores how strongly a Pokémon matches a user query across:
 * - Dex # (e.g., "25", "#006", "0445")
 * - Name (exact, prefix, substring, typo-tolerant Levenshtein <= 2, subsequence)
 * - Alternate forms (e.g., "mega", "hisui", "galar", "armored")
 * - Elemental types in PT-BR & EN (e.g., "fogo", "fire", "dragao", "steel")
 * - Abilities in PT-BR & EN (e.g., "intimidate", "levitate", "levitacao")
 * - Competitive role (e.g., "sweeper", "muralha", "wallbreaker", "suporte")
 * - Minecraft biomes & drops (e.g., "nether", "ender pearl", "perola")
 * Returns 0 if no match; higher score = stronger relevance.
 */
export function fuzzyScorePokemon(p: DexIndexItem, rawQuery: string): number {
  const q = normalizeSearch(rawQuery);
  if (!q) return 1;

  const numStr = String(p.id);
  const padded = numStr.padStart(4, '0');
  const qNum = q.replace(/^#/, '');

  // Numeric Dex ID lookup
  if (/^\d+$/.test(qNum)) {
    const trimmedNum = qNum.replace(/^0+/, '') || '0';
    if (numStr === trimmedNum) return 1000;
    if (padded.includes(qNum) || numStr.startsWith(trimmedNum)) return 850;
  }

  const nameNorm = normalizeSearch(p.name);

  // Exact / prefix / substring on name
  if (nameNorm === q) return 980;
  if (nameNorm.startsWith(q)) return 900 - (nameNorm.length - q.length);
  if (nameNorm.includes(q)) return 760;

  // Support multi-word queries (e.g. "mega charizard", "fogo voador", "sweeper dragao")
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    const allTypes = p.allTypes?.length ? p.allTypes : p.types;
    const typeCorpus = allTypes.map((t) => `${t} ${normalizeSearch(TYPE_META[t].pt)}`).join(' ');
    const fullCorpus = [
      nameNorm,
      numStr,
      typeCorpus,
      normalizeSearch(p.formSearch || ''),
      normalizeSearch(p.abilitySearch || ''),
      normalizeSearch(p.roleTag || ''),
      normalizeSearch(p.biomeSearch || ''),
      normalizeSearch(p.dropSearch || '')
    ].join(' ');

    const allMatch = tokens.every((tk) => fullCorpus.includes(tk));
    if (allMatch) return 680;
  }

  // Elemental types (PT-BR or EN)
  const searchTypes = p.allTypes?.length ? p.allTypes : p.types;
  for (const t of searchTypes) {
    const pt = normalizeSearch(TYPE_META[t].pt);
    if (t === q || pt === q) return 640;
    if (q.length >= 3 && (t.startsWith(q) || pt.startsWith(q))) return 560;
  }

  // Alternate forms (Mega, Hisui, Alola, etc.)
  if (p.formSearch && normalizeSearch(p.formSearch).includes(q)) return 610;

  // Abilities (PT-BR & EN)
  if (p.abilitySearch && normalizeSearch(p.abilitySearch).includes(q)) return 540;

  // Competitive role (Sweeper, Muralha, Wallbreaker, Suporte, Pivot)
  if (p.roleTag && normalizeSearch(p.roleTag).includes(q)) return 500;

  // Biomes & Minecraft Drops
  if (p.biomeSearch && normalizeSearch(p.biomeSearch).includes(q)) return 440;
  if (p.dropSearch && normalizeSearch(p.dropSearch).includes(q)) return 420;

  // Typo-tolerant fuzzy match on Pokémon name (only for queries >= 3 chars)
  if (q.length >= 3 && tokens.length === 1) {
    const maxDist = q.length >= 6 ? 2 : 1;
    const dist = boundedEditDistance(q, nameNorm, maxDist);
    if (dist <= maxDist) return 520 - dist * 70;

    // Also compare against prefix of name of similar length (e.g. "garchmp" vs "garchomp")
    if (nameNorm.length > q.length) {
      const prefixDist = boundedEditDistance(q, nameNorm.slice(0, q.length + 1), 1);
      if (prefixDist <= 1) return 460;
    }

    // Compact ordered subsequence (e.g. "grchmp" -> "garchomp")
    if (q.length >= 4 && isOrderedSubsequence(q, nameNorm)) {
      return 390;
    }
  }

  return 0;
}
