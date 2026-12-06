import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const SCRATCH = process.env.COBBLEDEX_SOURCES_DIR || path.join(ROOT, '.sources');
const COBBLEMON_DATA = path.join(SCRATCH, 'cobblemon-repo', 'common', 'src', 'main', 'resources', 'data', 'cobblemon');
const SHOWDOWN_DIR = path.join(SCRATCH, 'showdown');
const LUMY_DOCS_PATH = path.join(SCRATCH, 'lumyverse', 'wp-docs.json');
const LUMY_SPAWNS_HTML = path.join(SCRATCH, 'lumyverse', 'all-spawns-raw.html');
const OUT_DATA = path.join(ROOT, 'public', 'data');
const OUT_CHUNKS = path.join(OUT_DATA, 'chunks');

fs.mkdirSync(OUT_CHUNKS, { recursive: true });

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function toId(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function titleCase(str) {
  return String(str || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function walkJson(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJson(p));
    else if (entry.name.endsWith('.json')) out.push(p);
  }
  return out;
}

function getGeneration(num) {
  if (num <= 151) return 1;
  if (num <= 251) return 2;
  if (num <= 386) return 3;
  if (num <= 493) return 4;
  if (num <= 649) return 5;
  if (num <= 721) return 6;
  if (num <= 809) return 7;
  if (num <= 905) return 8;
  return 9;
}

// Parse Showdown TS text files (abilities.ts, moves.ts) without needing TS compiler
function parseShowdownTextTs(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const map = {};
  const entryRegex = /^\t(?:"([^"]+)"|([a-z0-9]+)):\s*\{([\s\S]*?)^\t\},/gm;
  let m;
  while ((m = entryRegex.exec(raw)) !== null) {
    const id = m[1] || m[2];
    const body = m[3];
    const nameMatch = body.match(/^\t\tname:\s*"([^"]+)"/m);
    const shortMatch = body.match(/^\t\tshortDesc:\s*"((?:\\.|[^"\\])*)"/m);
    const descMatch = body.match(/^\t\tdesc:\s*"((?:\\.|[^"\\])*)"/m);
    const unesc = (s) => (s ? s.replace(/\\"/g, '"').replace(/\\n/g, ' ') : '');
    map[id] = {
      name: nameMatch ? unesc(nameMatch[1]) : titleCase(id),
      shortDesc: unesc(shortMatch?.[1] || descMatch?.[1] || '')
    };
  }
  return map;
}

function loadShowdownModule(filePath, exportName) {
  const code = fs.readFileSync(filePath, 'utf8');
  const sandbox = { exports: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.exports[exportName] || {};
}

// ---------------------------------------------------------------------------
// 1. Load Showdown reference data
// ---------------------------------------------------------------------------
console.log('Loading Showdown metadata & Cobblemon PT-BR translations...');
const sdDex = JSON.parse(fs.readFileSync(path.join(SHOWDOWN_DIR, 'pokedex.json'), 'utf8'));
const sdMoves = JSON.parse(fs.readFileSync(path.join(SHOWDOWN_DIR, 'moves.json'), 'utf8'));
const sdAbilities = loadShowdownModule(path.join(SHOWDOWN_DIR, 'abilities.js'), 'BattleAbilities');
const textMoves = parseShowdownTextTs(path.join(SHOWDOWN_DIR, 'text-moves.ts'));
const textAbilities = parseShowdownTextTs(path.join(SHOWDOWN_DIR, 'text-abilities.ts'));

const ptLangPath = path.join(SCRATCH, 'cobblemon-pt_br.json');
const enLangPath = path.join(SCRATCH, 'cobblemon-en_us.json');
const mcPtPath = path.join(SCRATCH, 'minecraft-pt_br.json');
const cobblePt = fs.existsSync(ptLangPath) ? JSON.parse(fs.readFileSync(ptLangPath, 'utf8')) : {};
const cobbleEn = fs.existsSync(enLangPath) ? JSON.parse(fs.readFileSync(enLangPath, 'utf8')) : {};
const mcPt = fs.existsSync(mcPtPath) ? JSON.parse(fs.readFileSync(mcPtPath, 'utf8')) : {};

function lookupPtItemName(raw) {
  if (!raw) return '';
  const str = String(raw).replace(/^#/, '');
  const slug = str.replace(/^[a-z0-9_]+:/, '');
  if (str.startsWith('minecraft:')) {
    return mcPt[`item.minecraft.${slug}`] || mcPt[`block.minecraft.${slug}`] || '';
  }
  if (str.startsWith('cobblemon:')) {
    return cobblePt[`item.cobblemon.${slug}`] || cobblePt[`block.cobblemon.${slug}`] || '';
  }
  return (
    cobblePt[`item.cobblemon.${slug}`] ||
    cobblePt[`block.cobblemon.${slug}`] ||
    mcPt[`item.minecraft.${slug}`] ||
    mcPt[`block.minecraft.${slug}`] ||
    ''
  );
}

// Build compact moves-db.json & abilities-db.json (official Cobblemon PT-BR names & descriptions + EN alias for Showdown/search!)
// Move tuple: [ptName, typeLower, catChar ('P'|'S'|'T'), basePower, accuracy (0=always), pp, priority, shortDescPt, enName]
const movesDb = {};
for (const [id, mv] of Object.entries(sdMoves)) {
  const cat = mv.category === 'Physical' ? 'P' : mv.category === 'Special' ? 'S' : 'T';
  const acc = mv.accuracy === true ? 0 : Number(mv.accuracy || 0);
  const enName = mv.name || titleCase(id);
  const ptName = cobblePt[`cobblemon.move.${id}`] || enName;
  const desc = cobblePt[`cobblemon.move.${id}.desc`] || textMoves[id]?.shortDesc || mv.shortDesc || '';
  movesDb[id] = [
    ptName,
    (mv.type || 'normal').toLowerCase(),
    cat,
    Number(mv.basePower || 0),
    acc,
    Number(mv.pp || 0),
    Number(mv.priority || 0),
    desc,
    enName
  ];
}

// Ability tuple: [ptName, shortDescPt, rating, enName]
const abilitiesDb = {};
for (const [id, ab] of Object.entries(sdAbilities)) {
  const enName = ab.name || titleCase(id);
  const ptName = cobblePt[`cobblemon.ability.${id}`] || enName;
  const desc = cobblePt[`cobblemon.ability.${id}.desc`] || textAbilities[id]?.shortDesc || '';
  abilitiesDb[id] = [ptName, desc, Number(ab.rating || 2), enName];
}

// ---------------------------------------------------------------------------
// 2. Biome dictionary (Cobblemon biome tags -> readable Portuguese & English)
// ---------------------------------------------------------------------------
const BIOME_LABELS = {
  '#cobblemon:is_overworld': 'Overworld (Geral)',
  '#cobblemon:is_forest': 'Florestas (Carvalho, Bétula, Flor)',
  '#cobblemon:is_temperate_forest': 'Floresta Temperada',
  '#cobblemon:is_birch': 'Floresta de Bétula (Birch Forest)',
  '#cobblemon:is_floral': 'Floresta de Flores / Prados',
  '#cobblemon:is_cherry_blossom': 'Bosque de Cerejeira (Cherry Grove)',
  '#cobblemon:is_plains': 'Planícies (Plains)',
  '#cobblemon:is_grassland': 'Campos & Planícies',
  '#cobblemon:is_meadow': 'Prado / Meadow',
  '#cobblemon:is_jungle': 'Selva (Jungle)',
  '#cobblemon:is_bamboo': 'Selva de Bambu (Bamboo Jungle)',
  '#cobblemon:is_savanna': 'Savana (Savanna)',
  '#cobblemon:is_taiga': 'Taiga',
  '#cobblemon:is_snowy_taiga': 'Taiga Nevada',
  '#cobblemon:is_snowy_forest': 'Floresta Nevada',
  '#cobblemon:is_snowy': 'Biomas Nevados (Snowy)',
  '#cobblemon:is_freezing': 'Biomas Congelantes (Ice / Frozen)',
  '#cobblemon:is_glacial': 'Picos Congelados / Ice Spikes',
  '#cobblemon:is_tundra': 'Tundra Nevada',
  '#cobblemon:is_desert': 'Deserto (Desert)',
  '#cobblemon:is_sandy': 'Arenoso / Deserto & Praias',
  '#cobblemon:is_arid': 'Biomas Áridos (Deserto / Badlands / Savana)',
  '#cobblemon:is_badlands': 'Badlands / Mesa',
  '#cobblemon:is_hills': 'Colinas (Windswept Hills)',
  '#cobblemon:is_mountain': 'Montanhas & Picos',
  '#cobblemon:is_peak': 'Picos Altos (Stony / Jagged Peaks)',
  '#cobblemon:is_highlands': 'Terras Altas / Montanhas',
  '#cobblemon:is_volcanic': 'Vulcânico / Picos Rochosos',
  '#cobblemon:is_swamp': 'Pântano & Manguezal (Swamp / Mangrove)',
  '#cobblemon:is_freshwater': 'Água Doce (Rios & Pântanos)',
  '#cobblemon:is_river': 'Rios (River)',
  '#cobblemon:is_beach': 'Praias (Beach)',
  '#cobblemon:is_coast': 'Costa & Praias',
  '#cobblemon:is_island': 'Ilhas & Cogumelos',
  '#cobblemon:is_mushroom': 'Ilha de Cogumelos (Mushroom Fields)',
  '#cobblemon:is_ocean': 'Oceanos',
  '#cobblemon:is_deep_ocean': 'Oceano Profundo (Deep Ocean)',
  '#cobblemon:is_warm_ocean': 'Oceano Quente (Warm Ocean)',
  '#cobblemon:is_lukewarm_ocean': 'Oceano Morno (Lukewarm Ocean)',
  '#cobblemon:is_cold_ocean': 'Oceano Frio (Cold Ocean)',
  '#cobblemon:is_frozen_ocean': 'Oceano Congelado (Frozen Ocean)',
  '#cobblemon:is_temperate_ocean': 'Oceano Temperado',
  '#cobblemon:is_cold_and_temperate_ocean': 'Oceano Frio & Temperado',
  '#cobblemon:is_spooky': 'Floresta Sombria (Dark Forest)',
  '#cobblemon:is_magical': 'Biomas Mágicos (Dark Forest / Mushroom / Cherry)',
  '#cobblemon:is_lush': 'Cavernas Exuberantes (Lush Caves)',
  '#cobblemon:is_dripstone': 'Cavernas de Espeleotema (Dripstone Caves)',
  '#cobblemon:is_deep_dark': 'Deep Dark (Profundezas)',
  '#cobblemon:is_cave': 'Cavernas / Subterrâneo',
  '#cobblemon:is_thermal': 'Térmico / Fontes Termais',
  '#cobblemon:is_sky': 'Céu / Grandes Altitudes',
  '#cobblemon:is_temperate': 'Biomas Temperados',
  '#cobblemon:is_cold': 'Biomas Frios',
  '#cobblemon:is_end': 'The End',
  '#cobblemon:is_nether': 'Nether',
  '#cobblemon:nether/is_basalt': 'Basalt Deltas (Nether)',
  '#cobblemon:nether/is_crimson': 'Crimson Forest (Nether)',
  '#cobblemon:nether/is_warped': 'Warped Forest (Nether)',
  '#cobblemon:nether/is_soul_sand': 'Soul Sand Valley (Nether)',
  '#cobblemon:nether/is_soul_fire': 'Soul Sand Valley (Nether)',
  '#cobblemon:nether/is_wasteland': 'Nether Wastes',
  '#cobblemon:nether/is_quartz': 'Nether Wastes / Basalt',
  '#cobblemon:nether/is_overgrowth': 'Crimson / Warped Forest (Nether)',
  '#cobblemon:nether/is_forest': 'Florestas do Nether',
  '#cobblemon:nether/is_fungus': 'Florestas de Fungos (Nether)',
  '#cobblemon:nether/is_mountain': 'Montanhas do Nether',
  '#cobblemon:nether/is_toxic': 'Nether Tóxico',
  '#cobblemon:nether/is_desert': 'Soul Sand / Nether Wastes',
  '#cobblemon:nether/is_frozen': 'Nether Frio',
  '#cobblemon:has_ore/ore_coal_upper': 'Montanhas / Veios de Carvão',
  '#minecraft:is_forest': 'Florestas',
  '#minecraft:is_jungle': 'Selva (Jungle)',
  '#minecraft:is_ocean': 'Oceanos',
  '#minecraft:is_deep_ocean': 'Oceano Profundo',
  '#minecraft:is_river': 'Rios',
  '#minecraft:is_beach': 'Praias',
  '#minecraft:is_mountain': 'Montanhas',
  '#minecraft:is_hill': 'Colinas',
  '#minecraft:is_taiga': 'Taiga',
  '#minecraft:is_savanna': 'Savana',
  '#minecraft:is_badlands': 'Badlands',
  '#minecraft:is_nether': 'Nether',
  '#minecraft:is_end': 'The End',
  '#minecraft:is_overworld': 'Overworld'
};

function formatBiomeName(raw) {
  if (!raw) return 'Overworld';
  if (BIOME_LABELS[raw]) return BIOME_LABELS[raw];
  const cleaned = raw
    .replace(/^#/, '')
    .replace(/^(cobblemon|minecraft|c|forge|terralith|byg|biomesoplenty|wythers):/, '')
    .replace(/^nether\//, 'Nether: ')
    .replace(/^end\//, 'End: ')
    .replace(/^is_/, '');
  return titleCase(cleaned);
}

function normalizeBiomeCategory(label) {
  const s = label.toLowerCase();
  const cats = new Set();
  if (/jungle|selva|bamboo|bambu/.test(s)) cats.add('Selva');
  if (/forest|floresta|birch|bétula|oak|wood|floral|cherry|cerejeira|sakura/.test(s)) cats.add('Floresta');
  if (/spooky|dark forest|sombria|pale garden/.test(s)) cats.add('Floresta Sombria');
  if (/plains|planície|meadow|prado|campo|sunflower|grassland/.test(s)) cats.add('Planícies');
  if (/savanna|savana/.test(s)) cats.add('Savana');
  if (/taiga|spruce|pine/.test(s)) cats.add('Taiga');
  if (/snow|neve|ice|gelo|frozen|congel|glacial|tundra|cold|frio/.test(s)) cats.add('Neve & Gelo');
  if (/desert|deserto|arid|árido|sandy|sand/.test(s)) cats.add('Deserto');
  if (/badlands|mesa|eroded/.test(s)) cats.add('Badlands');
  if (/hill|colina|mountain|montanha|peak|pico|highland|cliff|volcanic|vulcân|stony|windswept/.test(s)) cats.add('Montanhas & Colinas');
  if (/swamp|pântano|mangrove|mangue|marsh/.test(s)) cats.add('Pântano');
  if (/river|rio|freshwater|água doce|lake/.test(s)) cats.add('Rios');
  if (/beach|praia|coast|costa|shore/.test(s)) cats.add('Praias');
  if (/ocean|oceano|sea|mar|coral/.test(s)) cats.add('Oceanos');
  if (/cave|caverna|lush|dripstone|underground|subterr|amethyst/.test(s)) cats.add('Cavernas');
  if (/deep dark|ancient city|sculk/.test(s)) cats.add('Deep Dark');
  if (/mushroom|cogumelo|magical|mágico/.test(s)) cats.add('Ilha de Cogumelos');
  if (/nether|basalt|crimson|warped|soul sand/.test(s)) cats.add('Nether');
  if (/the end|end\b|end highland|end island|end midland|end barren/.test(s)) cats.add('The End');
  if (/structure|estrutura|tower|temple|shrine|village|mansion|stronghold|monument|trial|ruin|fossil|city/.test(s)) cats.add('Estruturas');
  if (cats.size === 0 && /overworld/.test(s)) cats.add('Overworld (Geral)');
  return [...cats];
}

// ---------------------------------------------------------------------------
// 3. Parse Lumyverse Cobbleverse Wiki Data
// ---------------------------------------------------------------------------
console.log('Parsing Cobbleverse wiki tables and guides...');
const wpDocs = JSON.parse(fs.readFileSync(LUMY_DOCS_PATH, 'utf8'));

// 3a. All Pokémon Spawn in COBBLEVERSE (lossless HTML <tr>/<td> parser)
const cobbleverseSpawnsByNum = {};
const stripCell = (html) =>
  html
    .replace(/<br\s*\/?>/gi, ', ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8217;/g, "'")
    .replace(/&#8211;/g, '-')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/,\s*,+/g, ',')
    .replace(/^,\s*|,\s*$/g, '')
    .trim();

const rawSpawnsHtml = fs.existsSync(LUMY_SPAWNS_HTML) ? fs.readFileSync(LUMY_SPAWNS_HTML, 'utf8') : '';
for (const trMatch of rawSpawnsHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
  const cells = [...trMatch[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => stripCell(m[1]));
  if (cells.length < 4) continue;
  const numMatch = cells[0].match(/#(\d+)/);
  if (!numMatch) continue;
  let num = parseInt(numMatch[1], 10);
  if (num === 631 && /durant/i.test(cells[1] || '')) num = 632;
  if (!num || num < 1 || num > 1025) continue;
  cobbleverseSpawnsByNum[num] = {
    model: cells[2] || '',
    spawn: cells[3] || '',
    rarity: cells[4] || '',
    condition: cells[5] || '',
    formsNote: cells[6] || ''
  };
}
console.log('Cobbleverse spawn rows parsed (HTML):', Object.keys(cobbleverseSpawnsByNum).length);

// 3b. Legendary & Mythical Cobbleverse guides
const legContent = wpDocs['how-to-catch-all-legendary-mythical-pokemon']?.content || '';
const LEGENDARY_HEADING_TO_NUMS = {
  MEW: [151],
  MEWTWO: [150],
  'ARMORED MEWTWO': [150],
  'HO-OH': [250],
  LUGIA: [249],
  'SHADOW LUGIA': [249],
  CELEBI: [251],
  KYOGRE: [382],
  GROUDON: [383],
  RAYQUAZA: [384],
  'LATIAS & LATIOS': [380, 381],
  JIRACHI: [385],
  DEOXYS: [386],
  'LEGENDARY TITANS': [377, 378, 379, 894, 895],
  'PALKIA & DIALGA': [483, 484],
  GIRATINA: [487],
  'LAKE GUARDIANS': [480, 481, 482],
  REGIGIGAS: [486],
  CRESSELIA: [488],
  HEATRAN: [485],
  ARCEUS: [493],
  DARKRAI: [491],
  'MANAPHY & PHIONE': [489, 490],
  SHAYMIN: [492]
};

const cobbleverseGuidesByNum = {};
{
  const lines = legContent.split('\n').map((l) => l.trim()).filter(Boolean);
  let curHeading = null;
  let curLines = [];
  const flush = () => {
    if (!curHeading || !LEGENDARY_HEADING_TO_NUMS[curHeading]) return;
    const cleaned = curLines
      .filter((l) => !/^click here/i.test(l) && !/^to find out where/i.test(l) && !/^shadow mewtwo$/i.test(l))
      .slice(0, 14);
    const locateCmds = cleaned.flatMap((l) => [...l.matchAll(/(\/(?:locate|execute|function)[^;\n]+)/g)].map((x) => x[1].trim()));
    for (const num of LEGENDARY_HEADING_TO_NUMS[curHeading]) {
      if (!cobbleverseGuidesByNum[num]) cobbleverseGuidesByNum[num] = [];
      cobbleverseGuidesByNum[num].push({
        title: `Cobbleverse: ${titleCase(curHeading.toLowerCase())}`,
        steps: cleaned,
        commands: [...new Set(locateCmds)]
      });
    }
  };
  for (const line of lines) {
    if (LEGENDARY_HEADING_TO_NUMS[line]) {
      flush();
      curHeading = line;
      curLines = [];
    } else if (line === 'SHADOW MEWTWO') {
      flush();
      curHeading = null;
      curLines = [];
    } else if (curHeading) {
      curLines.push(line);
    }
  }
  flush();
}

// Add Legendary Beasts note (Raikou 243, Entei 244, Suicune 245) from Ho-Oh guide
for (const beastNum of [243, 244, 245]) {
  cobbleverseGuidesByNum[beastNum] = [
    {
      title: 'Cobbleverse: Feras Lendárias (Johto)',
      steps: [
        'Ative o datapack de Johto derrotando o Campeão de Kanto (ou usando /function setup:johto).',
        'Spawna como Ultra-Rare nos arredores da Burned Tower (próximo a Birch Forests).',
        'Use o PokéNav para rastrear o spawn ao redor da torre.'
      ],
      commands: ['/locate structure cobbleverse:burned_tower']
    }
  ];
}

// 3c. Special Pokémon Forms Cobbleverse guide
const specialFormsGuides = {
  658: {
    title: 'Cobbleverse: Ash-Greninja (Battle Bond)',
    steps: [
      'Encontre a Casa do Ash (Ash\'s House) em biomas de Planícies (Plains).',
      'Pegue o Ash\'s Cap na gaveta do quarto do Ash.',
      'Com Amizade 255 no Greninja, clique com o botão direito nele segurando o Ash\'s Cap.',
      'Em batalha, ao nocautear um oponente com ataque de dano, transforma-se em Ash-Greninja (habilidade Battle Bond).'
    ],
    commands: []
  },
  25: {
    title: 'Cobbleverse: Ash\'s Pikachu',
    steps: [
      'Equipe o item Rage Candy no inventário cosmético do Pikachu.',
      'Segurando Pikashunium Z, pode usar o Z-Move exclusivo 10,000,000 Volt Thunderbolt.'
    ],
    commands: []
  },
  800: {
    title: 'Cobbleverse: Ultra Necrozma',
    steps: [
      'Equipe um Z-Ring e crie o Solarizer (Solgaleo) ou Lunarizer (Lunala).',
      'Clique com o botão direito em Solgaleo/Lunala para carregar o item e depois em Necrozma para fundi-los.',
      'Dê o item Ultranecrozium Z ao Necrozma fundido para ativar Ultra Burst em batalha.'
    ],
    commands: []
  },
  718: {
    title: 'Cobbleverse: Zygarde (10%, 50%, 100% & Mega)',
    steps: [
      'Crie o Zygarde Cube e a Reassembly Unit, depois colete Zygarde Cells e Cores.',
      '9 Cells + 1 Core = 10% (Aura Break) | 49 Cells + 1 Core = 50% (Aura Break) | 95 Cells + 5 Cores = 50% (Power Construct).',
      'A forma Complete (100%) ativa em batalha quando Power Construct fica abaixo de 50% de HP.',
      'Para Mega Zygarde: use Power Construct + Zygardite + Mega Bracelet e Mega Evolua após atingir a forma Complete (100%).'
    ],
    commands: []
  },
  670: {
    title: 'Cobbleverse: Eternal Floette & Mega Floette',
    steps: [
      'Crie a Floettite, equipe um Mega Bracelet e leve a Eternal Floette ao nível 50.',
      'Ela aprende Light of Ruin para utilizar em sua forma Mega.'
    ],
    commands: []
  }
};
for (const [numStr, guide] of Object.entries(specialFormsGuides)) {
  const num = Number(numStr);
  if (!cobbleverseGuidesByNum[num]) cobbleverseGuidesByNum[num] = [];
  cobbleverseGuidesByNum[num].push(guide);
}

// ---------------------------------------------------------------------------
// 4. Parse Cobblemon Spawn Pool World JSONs (1,591 files)
// ---------------------------------------------------------------------------
console.log('Parsing Cobblemon spawn_pool_world files...');
const cobblemonSpawnsBySpecies = {};
const spawnFiles = walkJson(path.join(COBBLEMON_DATA, 'spawn_pool_world'));

const TIME_LABELS = {
  day: 'Dia',
  night: 'Noite',
  dawn: 'Amanhecer',
  dusk: 'Anoitecer',
  morning: 'Manhã',
  afternoon: 'Tarde',
  midnight: 'Meia-noite',
  noon: 'Meio-dia',
  twilight: 'Crepúsculo',
  any: 'Qualquer'
};

const POS_LABELS = {
  grounded: 'Solo (Terrestre)',
  submerged: 'Submerso (Água)',
  surface: 'Superfície da Água',
  fishing: 'Pesca (Poké Rod)',
  seafloor: 'Fundo do Mar',
  lava: 'Lava'
};

function formatItemId(raw) {
  if (!raw) return '';
  const pt = lookupPtItemName(raw);
  if (pt) return pt;
  const cleaned = String(raw).replace(/^(cobblemon|minecraft|mega_showdown):/, '').replace(/^#/, '');
  return titleCase(cleaned);
}

function formatEnglishItemId(raw) {
  if (!raw) return '';
  const cleaned = String(raw).replace(/^(cobblemon|minecraft|mega_showdown):/, '').replace(/^#/, '');
  return titleCase(cleaned);
}

for (const f of spawnFiles) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    continue;
  }
  if (data.enabled === false) continue;
  for (const s of data.spawns || []) {
    if (!s.pokemon) continue;
    const parts = s.pokemon.trim().split(/\s+/);
    const spKey = toId(parts[0]);
    const formHint = parts.slice(1).join(' ');
    const cond = s.condition || {};
    const anti = s.anticondition || {};

    const rawBiomes = Array.isArray(cond.biomes) ? cond.biomes : [];
    const biomes = rawBiomes.map(formatBiomeName);
    const biomeTags = rawBiomes;

    const weather =
      cond.isThundering === true
        ? 'Tempestade'
        : cond.isRaining === true
        ? 'Chuva'
        : cond.isRaining === false
        ? 'Tempo Limpo'
        : 'Qualquer';

    const time = cond.timeRange ? TIME_LABELS[String(cond.timeRange).toLowerCase()] || titleCase(cond.timeRange) : 'Qualquer';

    const extras = [];
    if (cond.minY !== undefined || cond.maxY !== undefined) {
      if (cond.minY !== undefined && cond.maxY !== undefined) extras.push(`Altura Y: ${cond.minY} a ${cond.maxY}`);
      else if (cond.minY !== undefined) extras.push(`Altura Y ≥ ${cond.minY}`);
      else extras.push(`Altura Y ≤ ${cond.maxY}`);
    }
    if (cond.canSeeSky === true) extras.push('Céu aberto obrigatório');
    if (cond.canSeeSky === false) extras.push('Subterrâneo / Sem céu aberto');
    if (cond.minSkyLight !== undefined || cond.maxSkyLight !== undefined) {
      extras.push(`Luz do céu: ${cond.minSkyLight ?? 0}–${cond.maxSkyLight ?? 15}`);
    }
    if (cond.minLight !== undefined || cond.maxLight !== undefined) {
      extras.push(`Luz de bloco: ${cond.minLight ?? 0}–${cond.maxLight ?? 15}`);
    }
    if (cond.moonPhase !== undefined) extras.push(`Fase da Lua: ${cond.moonPhase}`);
    if (cond.minLureLevel !== undefined) extras.push(`Isca/Lure ≥ Nv.${cond.minLureLevel}`);
    if (cond.bait) extras.push(`Isca: ${formatItemId(cond.bait)}`);
    if (cond.rodType) extras.push(`Vara: ${formatItemId(cond.rodType)}`);
    if (cond.isSlimeChunk) extras.push('Slime Chunk');
    if (Array.isArray(cond.structures) && cond.structures.length) {
      extras.push(`Estrutura: ${cond.structures.map(formatItemId).join(', ')}`);
    }
    if (Array.isArray(cond.neededNearbyBlocks) && cond.neededNearbyBlocks.length) {
      const blocks = cond.neededNearbyBlocks.slice(0, 4).map(formatItemId).join(', ');
      extras.push(`Blocos próximos: ${blocks}`);
    }
    if (Array.isArray(cond.neededBaseBlocks) && cond.neededBaseBlocks.length) {
      const blocks = cond.neededBaseBlocks.slice(0, 3).map(formatItemId).join(', ');
      extras.push(`Bloco base: ${blocks}`);
    }
    if (Array.isArray(s.presets) && s.presets.length) {
      const notable = s.presets.filter((p) => p !== 'natural');
      if (notable.length) extras.push(`Preset: ${notable.map(titleCase).join(', ')}`);
    }
    if (Array.isArray(anti.biomes) && anti.biomes.length) {
      extras.push(`Exceto: ${anti.biomes.slice(0, 3).map(formatBiomeName).join(', ')}`);
    }

    if (!cobblemonSpawnsBySpecies[spKey]) cobblemonSpawnsBySpecies[spKey] = [];
    cobblemonSpawnsBySpecies[spKey].push({
      id: s.id || '',
      form: formHint || undefined,
      bucket: s.bucket || 'common',
      level: s.level || '5-30',
      weight: Number(s.weight || 0),
      context: POS_LABELS[s.spawnablePositionType] || titleCase(s.spawnablePositionType || 'grounded'),
      biomes: biomes.length ? biomes : ['Overworld (Geral)'],
      biomeTags,
      time,
      weather,
      extras
    });
  }
}

// ---------------------------------------------------------------------------
// 5. Parse all 1,025 Cobblemon Species JSONs + Merge Showdown Forms
// ---------------------------------------------------------------------------
console.log('Loading all 1,025 Cobblemon species...');
const speciesFiles = walkJson(path.join(COBBLEMON_DATA, 'species'));
const rawSpeciesByNum = new Map();
const rawSpeciesByKey = new Map();

for (const f of speciesFiles) {
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  const num = Number(data.nationalPokedexNumber);
  if (!num || num < 1 || num > 1025) continue;
  const key = toId(data.name);
  rawSpeciesByNum.set(num, { ...data, _key: key });
  rawSpeciesByKey.set(key, { ...data, _key: key });
}

// Map Showdown entries by num so we can merge any Mega/Regional/Special forms missing in Cobblemon
const sdByNum = new Map();
for (const [sdKey, entry] of Object.entries(sdDex)) {
  const num = Number(entry.num);
  if (!num || num < 1 || num > 1025) continue;
  if (entry.isNonstandard === 'CAP') continue;
  if (!sdByNum.has(num)) sdByNum.set(num, []);
  sdByNum.get(num).push({ sdKey, ...entry });
}

// Pre-compute evolution-learned moves from pre-evolutions' `learnableMoves`
const evoMovesByTargetKey = {};
function registerEvoMoves(evos) {
  for (const evo of evos || []) {
    const targetKey = toId(String(evo.result || '').split(/\s+/)[0]);
    if (!targetKey) continue;
    for (const mv of evo.learnableMoves || []) {
      const mvId = toId(mv);
      if (!evoMovesByTargetKey[targetKey]) evoMovesByTargetKey[targetKey] = new Set();
      evoMovesByTargetKey[targetKey].add(mvId);
    }
  }
}
for (const sp of rawSpeciesByNum.values()) {
  registerEvoMoves(sp.evolutions);
  for (const fm of sp.forms || []) registerEvoMoves(fm.evolutions);
}

const TYPE_PT = {
  normal: 'Normal', fire: 'Fogo', water: 'Água', grass: 'Planta', electric: 'Elétrico',
  ice: 'Gelo', fighting: 'Lutador', poison: 'Venenoso', ground: 'Terrestre', flying: 'Voador',
  psychic: 'Psíquico', bug: 'Inseto', rock: 'Pedra', ghost: 'Fantasma', dragon: 'Dragão',
  dark: 'Sombrio', steel: 'Metálico', fairy: 'Fada'
};
const STAT_PT = {
  hp: 'HP', attack: 'Ataque', defence: 'Defesa', defense: 'Defesa',
  special_attack: 'Atq. Esp.', special_defence: 'Def. Esp.', speed: 'Velocidade'
};

// Format Cobblemon evolution requirement into clean PT-BR
function formatEvolutionCondition(evo) {
  const parts = [];
  const variant = evo.variant || 'level_up';

  if (variant === 'item_interact' && evo.requiredContext) {
    parts.push(`Usar ${formatItemId(evo.requiredContext)}`);
  } else if (variant === 'trade') {
    if (evo.requiredContext) {
      parts.push(`Troca por ${titleCase(evo.requiredContext)} (ou Cordão de Ligação)`);
    } else {
      parts.push('Troca ou Cordão de Ligação');
    }
  }

  for (const req of evo.requirements || []) {
    switch (req.variant) {
      case 'level':
        if (req.minLevel) parts.push(`Nível ${req.minLevel}`);
        break;
      case 'friendship':
        parts.push(`Amizade ≥ ${req.amount ?? 160}`);
        break;
      case 'time_range':
        parts.push(`Horário: ${TIME_LABELS[String(req.range || '').toLowerCase()] || titleCase(req.range)}`);
        break;
      case 'biome':
        if (req.biomeCondition) parts.push(`Bioma: ${formatBiomeName(req.biomeCondition)}`);
        break;
      case 'weather':
        if (req.isRaining) parts.push('Chuva');
        if (req.isThundering) parts.push('Tempestade');
        break;
      case 'held_item':
        if (req.itemCondition) parts.push(`Segurando ${formatItemId(req.itemCondition)}`);
        break;
      case 'has_move':
        if (req.move) parts.push(`Conhecer ${movesDb[toId(req.move)]?.[0] || titleCase(req.move)}`);
        break;
      case 'has_move_type':
        if (req.type) parts.push(`Golpe tipo ${TYPE_PT[String(req.type).toLowerCase()] || titleCase(req.type)}`);
        break;
      case 'use_move':
        if (req.move) parts.push(`Usar ${movesDb[toId(req.move)]?.[0] || titleCase(req.move)} ${req.amount ?? 20}×`);
        break;
      case 'stat_compare':
        parts.push(`${STAT_PT[String(req.highStat).toLowerCase()] || titleCase(req.highStat)} > ${STAT_PT[String(req.lowStat).toLowerCase()] || titleCase(req.lowStat)}`);
        break;
      case 'stat_equal':
        parts.push(`${STAT_PT[String(req.first).toLowerCase()] || titleCase(req.first)} = ${STAT_PT[String(req.second).toLowerCase()] || titleCase(req.second)}`);
        break;
      case 'moon_phase':
        parts.push(`Fase da Lua: ${titleCase(req.moonPhase || 'Cheia')}`);
        break;
      case 'blocks_traveled':
        parts.push(`Andar ${req.amount ?? 1000} blocos fora da Pokébola`);
        break;
      case 'party_member':
        if (req.target) parts.push(`Com ${titleCase(req.target)} no time`);
        break;
      case 'defeat':
        if (req.target) parts.push(`Derrotar ${req.amount ?? 3}× ${titleCase(req.target)}`);
        break;
      case 'properties':
        if (req.target) {
          const t = String(req.target).toLowerCase();
          if (t.includes('female')) parts.push('Fêmea');
          else if (t.includes('male')) parts.push('Macho');
          else parts.push(titleCase(req.target));
        }
        break;
      case 'structure':
        if (req.structureCondition) parts.push(`Na estrutura ${formatItemId(req.structureCondition)}`);
        break;
      case 'property_range':
        if (req.feature) parts.push(`${titleCase(req.feature)} (${req.range || ''})`);
        break;
      default:
        break;
    }
  }

  if (!parts.length) {
    parts.push(variant === 'level_up' ? 'Subir de nível' : titleCase(variant));
  }
  return parts.join(' + ');
}

function parseAbilities(rawList) {
  const result = [];
  const seen = new Set();
  for (const a of rawList || []) {
    const str = String(a);
    const hidden = str.startsWith('h:');
    const id = toId(hidden ? str.slice(2) : str);
    if (!id || seen.has(id + hidden)) continue;
    seen.add(id + hidden);
    result.push({ id, hidden });
  }
  return result;
}

function parseCobblemonMoves(rawMoves, extraEvoMovesSet) {
  const levelUp = [];
  const evolution = [];
  const tm = [];
  const egg = [];
  const tutor = [];

  const seenLvl = new Set();
  const seenEvo = new Set();
  const seenTm = new Set();
  const seenEgg = new Set();
  const seenTutor = new Set();

  for (const evoMv of extraEvoMovesSet || []) {
    if (movesDb[evoMv] && !seenEvo.has(evoMv)) {
      seenEvo.add(evoMv);
      evolution.push(evoMv);
    }
  }

  for (const entry of rawMoves || []) {
    const idx = entry.indexOf(':');
    if (idx < 0) continue;
    const prefix = entry.slice(0, idx).toLowerCase();
    const moveId = toId(entry.slice(idx + 1));
    if (!moveId || !movesDb[moveId]) continue;

    if (/^\d+$/.test(prefix)) {
      const lvl = parseInt(prefix, 10);
      if (lvl === 0) {
        if (!seenEvo.has(moveId)) {
          seenEvo.add(moveId);
          evolution.push(moveId);
        }
      } else {
        const key = `${lvl}:${moveId}`;
        if (!seenLvl.has(key)) {
          seenLvl.add(key);
          levelUp.push([lvl, moveId]);
        }
      }
    } else if (prefix === 'tm') {
      if (!seenTm.has(moveId)) {
        seenTm.add(moveId);
        tm.push(moveId);
      }
    } else if (prefix === 'egg') {
      if (!seenEgg.has(moveId)) {
        seenEgg.add(moveId);
        egg.push(moveId);
      }
    } else if (prefix === 'tutor' || prefix === 'special' || prefix === 'form_change') {
      if (!seenTutor.has(moveId)) {
        seenTutor.add(moveId);
        tutor.push(moveId);
      }
    }
  }

  levelUp.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
  evolution.sort();
  tm.sort();
  egg.sort();
  tutor.sort();

  return { levelUp, evolution, tm, egg, tutor };
}

function classifyForm(formName, labels = []) {
  const n = String(formName || '').toLowerCase();
  const lbls = (labels || []).map((x) => String(x).toLowerCase());
  if (n.includes('mega') || n.includes('primal') || lbls.includes('mega')) return 'mega';
  if (n.includes('gmax') || lbls.includes('gmax')) return 'gmax';
  if (
    /alola|galar|hisui|paldea/.test(n) ||
    lbls.some((l) => /alolan|galarian|hisuian|paldean/.test(l))
  ) {
    return 'regional';
  }
  return 'special';
}

function normalizeFormSpriteSlugs(baseKey, formName) {
  const rawForm = String(formName || '').toLowerCase().trim();
  // Cobblemon.tools style: charizard-mega-x, growlithe-hisui, gengar-mega
  const cobbleForm = rawForm
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  // Showdown HOME sprite style: charizard-megax, growlithe-hisui, urshifu-rapidstrike
  const sdForm = rawForm
    .replace(/^mega[-\s]?x$/i, 'megax')
    .replace(/^mega[-\s]?y$/i, 'megay')
    .replace(/^mega[-\s]?z$/i, 'megaz')
    .replace(/^paldea[-\s]combat$/i, 'paldeacombat')
    .replace(/^paldea[-\s]blaze$/i, 'paldeablaze')
    .replace(/^paldea[-\s]aqua$/i, 'paldeaaqua')
    .replace(/^rapid[-\s]strike$/i, 'rapidstrike')
    .replace(/^dusk[-\s]mane$/i, 'duskmane')
    .replace(/^dawn[-\s]wings$/i, 'dawnwings')
    .replace(/^ice[-\s]rider$/i, 'ice')
    .replace(/^shadow[-\s]rider$/i, 'shadow')
    .replace(/^low[-\s]key$/i, 'lowkey')
    .replace(/^noice[-\s]face$/i, 'noice')
    .replace(/^hangry[-\s]mode$/i, 'hangry')
    .replace(/^roaming$/i, 'roaming')
    .replace(/^wellspring$/i, 'wellspring')
    .replace(/^hearthflame$/i, 'hearthflame')
    .replace(/^cornerstone$/i, 'cornerstone')
    .replace(/^terastal$/i, 'terastal')
    .replace(/^stellar$/i, 'stellar')
    .replace(/[^a-z0-9]/g, '');

  return {
    cobblemonSlug: cobbleForm ? `${baseKey}-${cobbleForm}` : baseKey,
    showdownSlug: sdForm ? `${baseKey}-${sdForm}` : baseKey
  };
}

function statsObjToArray(s, fallback) {
  if (!s) return fallback;
  return [
    Number(s.hp ?? fallback[0]),
    Number(s.attack ?? s.atk ?? fallback[1]),
    Number(s.defence ?? s.def ?? fallback[2]),
    Number(s.special_attack ?? s.spa ?? fallback[3]),
    Number(s.special_defence ?? s.spd ?? fallback[4]),
    Number(s.speed ?? s.spe ?? fallback[5])
  ];
}

// Compute evolution family trees across all 1,025 Pokémon
function buildEvolutionTreeFor(num) {
  const sp = rawSpeciesByNum.get(num);
  if (!sp) return [];

  // Walk upward to root preEvolution
  let root = sp;
  const visitedUp = new Set([root._key]);
  while (root.preEvolution) {
    const parentKey = toId(String(root.preEvolution).split(/\s+/)[0]);
    const parent = rawSpeciesByKey.get(parentKey);
    if (!parent || visitedUp.has(parent._key)) break;
    visitedUp.add(parent._key);
    root = parent;
  }

  // BFS downward collecting edges (species + regional form evolutions)
  const visited = new Set();
  const buildNode = (speciesObj, stage = 0) => {
    if (!speciesObj || visited.has(speciesObj._key)) return null;
    visited.add(speciesObj._key);

    const children = [];
    const seenChild = new Set();

    const collectEvos = (evos, fromFormName) => {
      for (const evo of evos || []) {
        const resParts = String(evo.result || '').trim().split(/\s+/);
        const childKey = toId(resParts[0]);
        const targetFormHint = resParts.slice(1).join(' ');
        const childSp = rawSpeciesByKey.get(childKey);
        if (!childSp) continue;
        const cond = formatEvolutionCondition(evo);
        const edgeKey = `${childKey}|${targetFormHint}|${fromFormName || ''}|${cond}`;
        if (seenChild.has(edgeKey)) continue;
        seenChild.add(edgeKey);

        const nextNode = visited.has(childSp._key)
          ? {
              id: childSp.nationalPokedexNumber,
              slug: childSp._key,
              name: childSp.name,
              formHint: targetFormHint || undefined,
              fromForm: fromFormName || undefined,
              condition: cond,
              children: []
            }
          : {
              ...buildNode(childSp, stage + 1),
              formHint: targetFormHint || undefined,
              fromForm: fromFormName || undefined,
              condition: cond
            };
        children.push(nextNode);
      }
    };

    collectEvos(speciesObj.evolutions, null);
    for (const fm of speciesObj.forms || []) {
      if (fm.evolutions?.length) {
        collectEvos(fm.evolutions, fm.name);
      }
    }

    return {
      id: speciesObj.nationalPokedexNumber,
      slug: speciesObj._key,
      name: speciesObj.name,
      children
    };
  };

  const tree = buildNode(root, 0);
  return tree ? [tree] : [];
}

// ---------------------------------------------------------------------------
// 6. Compile Master Index + Generation Chunks
// ---------------------------------------------------------------------------
const STARTER_IDS = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 9,
  152, 153, 154, 155, 156, 157, 158, 159, 160,
  252, 253, 254, 255, 256, 257, 258, 259, 260,
  387, 388, 389, 390, 391, 392, 393, 394, 395,
  495, 496, 497, 498, 499, 500, 501, 502, 503,
  650, 651, 652, 653, 654, 655, 656, 657, 658,
  722, 723, 724, 725, 726, 727, 728, 729, 730,
  810, 811, 812, 813, 814, 815, 816, 817, 818,
  906, 907, 908, 909, 910, 911, 912, 913, 914
]);

const FOSSIL_IDS = new Set([
  138, 139, 140, 141, 142,
  345, 346, 347, 348,
  408, 409, 410, 411,
  564, 565, 566, 567,
  696, 697, 698, 699,
  880, 881, 882, 883
]);

const PSEUDO_LEGENDARY_IDS = new Set([
  147, 148, 149,
  246, 247, 248,
  371, 372, 373, 374, 375, 376,
  443, 444, 445,
  633, 634, 635,
  704, 705, 706,
  782, 783, 784,
  885, 886, 887,
  996, 997, 998
]);

const SUB_LEGENDARY_IDS = new Set([
  144, 145, 146,
  243, 244, 245,
  377, 378, 379, 380, 381,
  480, 481, 482, 485, 486, 488,
  638, 639, 640, 641, 642, 645,
  772, 773, 785, 786, 787, 788,
  891, 892, 894, 895, 896, 897, 905,
  1001, 1002, 1003, 1004, 1014, 1015, 1016, 1017
]);

function computeQuickRoleTag(stats, abilities) {
  const [hp, atk, def, spa, spd, spe] = stats;
  const hasPower = abilities.some((a) => a.id === 'hugepower' || a.id === 'purepower');
  const effAtk = hasPower ? atk * 1.85 : atk;
  const maxOff = Math.max(effAtk, spa);
  const totalBulk = hp + def + spd;
  if (maxOff >= 95 || (maxOff >= 80 && spe >= 90) || maxOff >= totalBulk * 0.36) {
    if (Math.abs(effAtk - spa) <= 10 && effAtk >= 95 && spa >= 95 && spe >= 85) {
      return 'Atacante Misto';
    }
    if (effAtk >= spa) {
      return spe >= 85 ? 'Sweeper Físico' : 'Wallbreaker Físico';
    }
    return spe >= 85 ? 'Sweeper Especial' : 'Wallbreaker Especial';
  }
  if (spe >= 95) return 'Suporte / Pivot';
  return def >= spd ? 'Muralha Física' : 'Muralha Especial';
}

const dexIndex = [];
const chunksByGen = { 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {}, 7: {}, 8: {}, 9: {} };
const biomeCounts = {};

const RARITY_ORDER = { common: 1, uncommon: 2, rare: 3, 'ultra-rare': 4 };

function normalizeRarity(str) {
  const s = String(str || '').toLowerCase();
  if (s.includes('ultra')) return 'ultra-rare';
  if (s.includes('rare') && !s.includes('uncommon')) return 'rare';
  if (s.includes('uncommon')) return 'uncommon';
  if (s.includes('common')) return 'common';
  return '';
}

const SKIP_FORM_RE = /^(totem|cosplay|original|hoenn|sinnoh|unova|kalos|alola-cap|partner|world|rock-star|belle|pop-star|phd|libre|starter|gmax-?.*|busted|gulping|gorging|hangry|noice|school|zen|ash)?$/i;

for (let num = 1; num <= 1025; num++) {
  const sp = rawSpeciesByNum.get(num);
  if (!sp) continue;

  const key = sp._key;
  const gen = getGeneration(num);
  const baseTypes = [sp.primaryType, sp.secondaryType].filter(Boolean).map((t) => t.toLowerCase());
  const baseStats = statsObjToArray(sp.baseStats, [50, 50, 50, 50, 50, 50]);
  const bst = baseStats.reduce((a, b) => a + b, 0);
  const baseAbilities = parseAbilities(sp.abilities);
  const baseScale = Number(sp.baseScale ?? 1);
  const heightM = Number(((sp.height ?? 10) / 10).toFixed(2));
  const weightKg = Number(((sp.weight ?? 100) / 10).toFixed(1));
  const hitboxH = Number(((sp.hitbox?.height ?? Math.max(0.6, heightM)) * baseScale).toFixed(2));
  const hitboxW = Number(((sp.hitbox?.width ?? 0.8) * baseScale).toFixed(2));

  // Labels (legendary / sub-legendary / mythical / ultra_beast / paradox / fossil / pseudo-legendary)
  const labels = (sp.labels || []).map((l) => String(l).toLowerCase());
  const isSubLegendary = SUB_LEGENDARY_IDS.has(num);
  const isLegendary = labels.includes('legendary') || labels.includes('restricted') || isSubLegendary;
  const isMythical = labels.includes('mythical');
  const isParadox = labels.includes('paradox');
  const isUltraBeast = labels.includes('ultra_beast');
  const isFossil = FOSSIL_IDS.has(num);
  const isPseudoLegendary = PSEUDO_LEGENDARY_IDS.has(num);
  const isStarter = STARTER_IDS.has(num);
  const isFinalStage = !(sp.evolutions && sp.evolutions.length > 0);

  // Forms: combine Cobblemon forms + Showdown forms (Megas, Regional, Primal, Gmax, Special)
  const formsMap = new Map();

  for (const fm of sp.forms || []) {
    if (!fm.name) continue;
    const fmKey = toId(fm.name);
    if (!fmKey || fmKey === 'normal' || fmKey === 'standard') continue;
    const category = classifyForm(fm.name, fm.labels);
    const fmTypes = [fm.primaryType || sp.primaryType, fm.secondaryType !== undefined ? fm.secondaryType : (fm.primaryType ? undefined : sp.secondaryType)]
      .filter(Boolean)
      .map((t) => t.toLowerCase());
    const fmStats = statsObjToArray(fm.baseStats, baseStats);
    const fmAbilities = fm.abilities?.length ? parseAbilities(fm.abilities) : baseAbilities;
    const fmScale = Number(fm.baseScale ?? baseScale);
    const fmHeightM = fm.height ? Number((fm.height / 10).toFixed(2)) : heightM;
    const fmWeightKg = fm.weight ? Number((fm.weight / 10).toFixed(1)) : weightKg;
    const fmHitH = Number(((fm.hitbox?.height ?? sp.hitbox?.height ?? fmHeightM) * fmScale).toFixed(2));
    const slugs = normalizeFormSpriteSlugs(key, fm.name);

    const formObj = {
      id: fmKey,
      name: fm.name,
      category,
      types: fmTypes.length ? fmTypes : baseTypes,
      stats: fmStats,
      abilities: fmAbilities,
      heightM: fmHeightM,
      weightKg: fmWeightKg,
      baseScale: fmScale,
      hitboxH: fmHitH,
      cobblemonSlug: slugs.cobblemonSlug,
      showdownSlug: slugs.showdownSlug
    };

    if (fm.moves?.length) {
      formObj.moves = parseCobblemonMoves(fm.moves, evoMovesByTargetKey[key]);
    }

    formsMap.set(fmKey, formObj);
  }

  // Merge Showdown forms (picks up all Mega Evolutions including Legends Z-A Megas, Primal, Ultra, Ash-Greninja, etc.)
  const sdEntries = sdByNum.get(num) || [];
  for (const sd of sdEntries) {
    if (!sd.forme) continue;
    const formeName = sd.forme;
    const fmKey = toId(formeName);
    // Keep Pikachu Cap/Cosplay/Ash, Spiky-eared Pichu, Totem, Xerneas-Neutral & all Mega/Regional/Gmax forms
    if (num === 666 || num === 669 || num === 671 || num === 676 || num === 774 || num === 869 || num === 978) {
      // Pure color/cosmetic variants without stat/type differences (skip unless Eternal/Core/Mega)
      if (!/eternal|mega|core|meteor/i.test(formeName)) continue;
    }

    const existing = formsMap.get(fmKey);
    const sdStats = statsObjToArray(sd.baseStats, baseStats);
    const sdTypes = (sd.types || []).map((t) => t.toLowerCase());
    const sdAbList = [];
    if (sd.abilities) {
      for (const [slot, abName] of Object.entries(sd.abilities)) {
        const abId = toId(abName);
        if (abId) sdAbList.push({ id: abId, hidden: slot === 'H' });
      }
    }
    const category = classifyForm(formeName, []);
    const slugs = normalizeFormSpriteSlugs(key, formeName);
    // Showdown sprite slug directly from Showdown key for exact accuracy
    const sdExactSprite = sd.name
      .toLowerCase()
      .replace(/['’.:]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-mega-x$/, '-megax')
      .replace(/-mega-y$/, '-megay')
      .replace(/-mega-z$/, '-megaz')
      .replace(/-rapid-strike$/, '-rapidstrike')
      .replace(/-dusk-mane$/, '-duskmane')
      .replace(/-dawn-wings$/, '-dawnwings')
      .replace(/-paldea-combat$/, '-paldeacombat')
      .replace(/-paldea-blaze$/, '-paldeablaze')
      .replace(/-paldea-aqua$/, '-paldeaaqua')
      .replace(/^mr-mime/, 'mrmime')
      .replace(/^mime-jr/, 'mimejr')
      .replace(/^mr-rime/, 'mrrime')
      .replace(/^ho-oh/, 'hooh')
      .replace(/^porygon-z/, 'porygonz')
      .replace(/^type-null/, 'typenull')
      .replace(/^tapu-/, 'tapu')
      .replace(/^nidoran-f/, 'nidoranf')
      .replace(/^nidoran-m/, 'nidoranm');

    if (existing) {
      // Enrich missing stats/abilities/showdownSlug from Showdown
      if (existing.stats.every((v, i) => v === baseStats[i]) && sdStats.some((v, i) => v !== baseStats[i])) {
        existing.stats = sdStats;
      }
      if (!existing.abilities.length && sdAbList.length) existing.abilities = sdAbList;
      existing.showdownSlug = sdExactSprite;
    } else {
      // Only add Showdown form if it's Mega/Primal/Regional/Gmax OR has different stats/types/abilities (or Ash-Pikachu / Eternal Floette)
      const isMeaningful =
        category === 'mega' ||
        category === 'regional' ||
        category === 'gmax' ||
        sdTypes.join(',') !== baseTypes.join(',') ||
        sdStats.some((v, i) => v !== baseStats[i]) ||
        num === 25 ||
        num === 172 ||
        num === 716 ||
        /totem/i.test(formeName) ||
        (num === 670 && fmKey === 'eternal');

      if (!isMeaningful) continue;

      formsMap.set(fmKey, {
        id: fmKey,
        name: formeName,
        category,
        types: sdTypes.length ? sdTypes : baseTypes,
        stats: sdStats,
        abilities: sdAbList.length ? sdAbList : baseAbilities,
        heightM: sd.heightm ? Number(sd.heightm.toFixed(2)) : heightM,
        weightKg: sd.weightkg ? Number(sd.weightkg.toFixed(1)) : weightKg,
        baseScale,
        hitboxH: sd.heightm ? Number(sd.heightm.toFixed(2)) : hitboxH,
        cobblemonSlug: slugs.cobblemonSlug,
        showdownSlug: sdExactSprite
      });
    }
  }

  // Add iconic Cobbleverse exclusive forms documented in the Lumyverse wiki
  if (num === 150 && !formsMap.has('armored')) {
    formsMap.set('armored', {
      id: 'armored',
      name: 'Armored',
      category: 'special',
      types: ['psychic'],
      stats: [106, 110, 120, 154, 120, 130],
      abilities: [{ id: 'pressure', hidden: false }, { id: 'unnerve', hidden: true }],
      heightM: 2.0,
      weightKg: 152.0,
      baseScale,
      hitboxH,
      cobblemonSlug: 'mewtwo-armored',
      showdownSlug: 'mewtwo'
    });
  }
  if (num === 249 && !formsMap.has('shadow')) {
    formsMap.set('shadow', {
      id: 'shadow',
      name: 'Shadow',
      category: 'special',
      types: ['psychic', 'flying'],
      stats: [106, 90, 130, 90, 154, 110],
      abilities: [{ id: 'pressure', hidden: false }, { id: 'multiscale', hidden: true }],
      heightM: 5.2,
      weightKg: 216.0,
      baseScale,
      hitboxH,
      cobblemonSlug: 'lugia-shadow',
      showdownSlug: 'lugia'
    });
  }

  const forms = [...formsMap.values()].sort((a, b) => {
    const order = { regional: 1, mega: 2, special: 3, gmax: 4 };
    return (order[a.category] || 5) - (order[b.category] || 5) || a.name.localeCompare(b.name);
  });

  // Spawns: Combine Cobblemon spawns + Cobbleverse wiki row + Cobbleverse legendary/special guide
  const cobbleSpawns = cobblemonSpawnsBySpecies[key] || [];
  const cvRow = cobbleverseSpawnsByNum[num] || null;
  const cvGuides = cobbleverseGuidesByNum[num] || [];

  // Derive top rarity & normalized biome categories for instant search/filtering
  const biomeSet = new Set();
  const biomeSearchText = new Set();
  let bestRarity = '';

  for (const s of cobbleSpawns) {
    const r = normalizeRarity(s.bucket);
    if (r && (!bestRarity || (RARITY_ORDER[r] || 9) < (RARITY_ORDER[bestRarity] || 9))) {
      bestRarity = r;
    }
    for (const b of s.biomes) {
      biomeSearchText.add(b);
      for (const cat of normalizeBiomeCategory(b)) biomeSet.add(cat);
    }
  }
  if (cvRow) {
    const r = normalizeRarity(cvRow.rarity);
    if (!bestRarity && r) bestRarity = r;
    if (cvRow.spawn) {
      biomeSearchText.add(cvRow.spawn);
      for (const cat of normalizeBiomeCategory(cvRow.spawn)) biomeSet.add(cat);
    }
    if (cvRow.condition) {
      biomeSearchText.add(cvRow.condition);
      for (const cat of normalizeBiomeCategory(cvRow.condition)) biomeSet.add(cat);
    }
    if (cvRow.formsNote) {
      biomeSearchText.add(cvRow.formsNote);
      for (const cat of normalizeBiomeCategory(cvRow.formsNote)) biomeSet.add(cat);
    }
  }
  if (cvGuides.length) {
    biomeSet.add('Estruturas');
    if (!bestRarity) bestRarity = 'ultra-rare';
  }
  if (!bestRarity) {
    bestRarity = isLegendary || isMythical ? 'ultra-rare' : 'rare';
  }

  const biomeCats = [...biomeSet].sort();
  for (const bc of biomeCats) {
    biomeCounts[bc] = (biomeCounts[bc] || 0) + 1;
  }

  // Drops (rich Minecraft + Cobblemon loot table with itemId, mod namespace, PT-BR name & max rolls)
  const parseDrops = (rawDrops) => {
    const entries = (rawDrops?.entries || [])
      .filter((d) => d.item)
      .map((d) => {
        const rawId = String(d.item);
        const mod = rawId.startsWith('minecraft:') ? 'minecraft' : rawId.startsWith('cobblemon:') ? 'cobblemon' : 'mod';
        const ptItem = lookupPtItemName(rawId);
        const enItem = formatEnglishItemId(rawId);
        return {
          itemId: rawId,
          item: enItem,
          ptName: ptItem || enItem,
          mod,
          qty: d.quantityRange ? String(d.quantityRange) : '1',
          chance: d.percentage ? `${d.percentage}%` : '100%'
        };
      });
    return {
      amount: Number(rawDrops?.amount || entries.length || 0),
      entries
    };
  };

  const parsedDrops = parseDrops(sp.drops);
  const drops = parsedDrops.entries;
  const dropsAmount = parsedDrops.amount;

  // Also capture regional/alternate form drops if present in Cobblemon species JSON
  for (const fm of sp.forms || []) {
    if (!fm.name || !fm.drops?.entries?.length) continue;
    const fmKey = toId(fm.name);
    const targetForm = forms.find((f) => f.id === fmKey);
    if (targetForm) {
      targetForm.drops = parseDrops(fm.drops).entries;
    }
  }

  // Official Cobblemon Pokédex flavor text (PT-BR with EN fallback)
  const pokedexDesc = (sp.pokedex || [])
    .map((pk) => cobblePt[pk] || cobbleEn[pk] || '')
    .filter(Boolean)
    .join(' ');

  // Riding (Cobblemon 1.7/1.8 Mount Stats: AIR / LAND / LIQUID)
  const RIDE_STYLE_PT = {
    'cobblemon:air/bird': 'Voo (Ave / Planador)',
    'cobblemon:air/hover': 'Voo (Flutuante)',
    'cobblemon:air/jet': 'Voo (Jato)',
    'cobblemon:air/rocket': 'Voo (Foguete)',
    'cobblemon:land/horse': 'Terra (Galope)',
    'cobblemon:land/vehicle': 'Terra (Veículo)',
    'cobblemon:liquid/boat': 'Água (Superfície)',
    'cobblemon:liquid/dolphin': 'Água (Mergulho)',
    'cobblemon:liquid/submarine': 'Água (Submarino)'
  };
  let riding = null;
  if (sp.riding?.behaviours && Object.keys(sp.riding.behaviours).length > 0) {
    const modes = Object.entries(sp.riding.behaviours).map(([modeKey, cfg]) => ({
      mode: modeKey,
      style: RIDE_STYLE_PT[cfg.key] || titleCase(String(cfg.key || modeKey).replace(/^cobblemon:/, '')),
      stats: cfg.stats || {}
    }));
    riding = {
      seats: Array.isArray(sp.riding.seats) ? sp.riding.seats.length : 1,
      modes
    };
  }

  // Minecraft In-Game Behaviour (sleep, fire/lava immunity, swimming, flying, herd, combat)
  const beh = sp.behaviour || {};
  const mov = beh.moving || {};
  const swim = mov.swim || {};
  const rest = beh.resting || {};
  const herd = beh.herd || {};
  const combat = beh.combat || {};
  const behaviour = {
    fireImmune: Boolean(beh.fireImmune),
    canFly: Boolean(mov.fly?.canFly),
    canBreatheUnderwater: Boolean(swim.canBreatheUnderwater),
    canWalkOnWater: Boolean(swim.canWalkOnWater),
    canSwimInLava: Boolean(swim.canSwimInLava),
    canWalkOnLava: Boolean(swim.canWalkOnLava),
    avoidsWater: Boolean(swim.avoidsWater),
    canSleep: Boolean(rest.canSleep),
    willSleepOnBed: Boolean(rest.willSleepOnBed),
    sleepLight: rest.light ? String(rest.light) : undefined,
    herdMax: Number(herd.maxSize || 0),
    willDefendOwner: Boolean(combat.willDefendOwner),
    willDefendSelf: Boolean(combat.willDefendSelf),
    willFlee: Boolean(combat.willFlee)
  };
  const shoulderMountable = Boolean(sp.shoulderMountable);
  const lightLevel = Number(sp.lightingData?.lightLevel || 0);
  const baseExp = Number(sp.baseExperienceYield || 0);

  // Moves
  const moves = parseCobblemonMoves(sp.moves, evoMovesByTargetKey[key]);

  // Evolution chain
  const evoChain = buildEvolutionTreeFor(num);

  // Sizes (Min XXS 0.80x / Base 1.00x / Max XXL 1.20x in Cobblemon Size Variations)
  const size = {
    heightM,
    weightKg,
    baseScale,
    hitboxH,
    hitboxW,
    minM: Number((heightM * 0.8).toFixed(2)),
    maxM: Number((heightM * 1.2).toFixed(2)),
    minBlocks: Number((hitboxH * 0.8).toFixed(2)),
    maxBlocks: Number((hitboxH * 1.2).toFixed(2))
  };

  // Collect all alternate form types & form search aliases for instant search
  const allTypesSet = new Set(baseTypes);
  const formSearchTokens = new Set();
  const formList = [];
  for (const f of forms) {
    for (const ft of f.types || []) allTypesSet.add(ft);
    formList.push([f.id, f.name]);
    const fn = f.name.toLowerCase();
    formSearchTokens.add(f.name);
    if (f.category === 'mega') formSearchTokens.add('mega');
    if (f.category === 'gmax') { formSearchTokens.add('gmax'); formSearchTokens.add('gigantamax'); }
    if (/alola/.test(fn)) { formSearchTokens.add('alola'); formSearchTokens.add('alolan'); }
    if (/galar/.test(fn)) { formSearchTokens.add('galar'); formSearchTokens.add('galarian'); }
    if (/hisui/.test(fn)) { formSearchTokens.add('hisui'); formSearchTokens.add('hisuian'); }
    if (/paldea/.test(fn)) { formSearchTokens.add('paldea'); formSearchTokens.add('paldean'); }
    if (/primal/.test(fn)) formSearchTokens.add('primal');
    if (/armored/.test(fn)) formSearchTokens.add('armored');
    if (/shadow/.test(fn)) formSearchTokens.add('shadow');
  }

  const dropSearchTokens = new Set();
  for (const d of drops) {
    dropSearchTokens.add(d.item);
    if (d.ptName) dropSearchTokens.add(d.ptName);
  }
  const rideModes = riding ? riding.modes.map((m) => m.mode) : [];

  // Ability search tokens (PT-BR + EN) & competitive role tag for fuzzy search & Team Builder
  const allAbIdsSet = new Set(baseAbilities.map((a) => a.id));
  for (const f of forms) {
    for (const fa of f.abilities || []) allAbIdsSet.add(fa.id);
  }
  const abilityIds = baseAbilities.map((a) => a.id);
  const abilitySearchTokens = new Set();
  for (const abId of allAbIdsSet) {
    const info = abilitiesDb[abId];
    if (info) {
      if (info[0]) abilitySearchTokens.add(info[0]);
      if (info[3]) abilitySearchTokens.add(info[3]);
    } else {
      abilitySearchTokens.add(abId);
    }
  }
  const roleTag = computeQuickRoleTag(baseStats, baseAbilities);

  // Index entry (ultra-compact for fast boot & low RAM)
  dexIndex.push({
    id: num,
    slug: key,
    name: sp.name,
    types: baseTypes,
    allTypes: [...allTypesSet],
    stats: baseStats,
    bst,
    gen,
    rarity: bestRarity,
    biomes: biomeCats,
    biomeSearch: [...biomeSearchText].join(' ').slice(0, 180),
    formSearch: [...formSearchTokens].join(' '),
    formList,
    dropSearch: [...dropSearchTokens].join(' '),
    dropCount: drops.length,
    abilityIds,
    abilitySearch: [...abilitySearchTokens].join(' '),
    roleTag,
    isFinalStage,
    rideable: Boolean(riding),
    rideModes,
    shoulderMountable,
    lightLevel,
    hasMega: forms.some((f) => f.category === 'mega'),
    hasRegional: forms.some((f) => f.category === 'regional'),
    hasSpecial: forms.some((f) => f.category === 'special' || f.category === 'gmax'),
    isLegendary,
    isSubLegendary,
    isMythical,
    isParadox,
    isUltraBeast,
    isStarter,
    isFossil,
    isPseudoLegendary,
    implemented: Boolean(sp.implemented),
    modelSource: cvRow?.model || (sp.implemented ? 'Cobblemon' : 'Cobbleverse')
  });

  // Full detail object in per-generation chunk
  chunksByGen[gen][num] = {
    id: num,
    slug: key,
    name: sp.name,
    gen,
    pokedexDesc,
    types: baseTypes,
    stats: baseStats,
    bst,
    abilities: baseAbilities,
    size,
    catchRate: Number(sp.catchRate ?? 45),
    baseFriendship: Number(sp.baseFriendship ?? 50),
    baseExp,
    maleRatio: sp.maleRatio ?? 0.5,
    eggGroups: (sp.eggGroups || []).map(titleCase),
    eggCycles: Number(sp.eggCycles ?? 20),
    evYield: sp.evYield || {},
    experienceGroup: titleCase(sp.experienceGroup || 'medium_fast'),
    implemented: Boolean(sp.implemented),
    modelSource: cvRow?.model || (sp.implemented ? 'Cobblemon' : 'Cobbleverse'),
    isLegendary,
    isSubLegendary,
    isMythical,
    isParadox,
    isUltraBeast,
    isStarter,
    isFossil,
    isPseudoLegendary,
    isFinalStage,
    roleTag,
    shoulderMountable,
    lightLevel,
    riding,
    behaviour,
    forms,
    evolutions: evoChain,
    moves,
    spawns: cobbleSpawns,
    cobbleverseSpawn: cvRow,
    cobbleverseGuides: cvGuides,
    dropsAmount,
    drops
  };
}

// Write output files
fs.writeFileSync(path.join(OUT_DATA, 'dex-index.json'), JSON.stringify(dexIndex));
fs.writeFileSync(path.join(OUT_DATA, 'moves-db.json'), JSON.stringify(movesDb));
fs.writeFileSync(path.join(OUT_DATA, 'abilities-db.json'), JSON.stringify(abilitiesDb));

const biomesDb = Object.entries(biomeCounts)
  .map(([name, count]) => ({ name, count }))
  .sort((a, b) => b.count - a.count);
fs.writeFileSync(path.join(OUT_DATA, 'biomes-db.json'), JSON.stringify(biomesDb));

let totalChunkBytes = 0;
for (let g = 1; g <= 9; g++) {
  const json = JSON.stringify(chunksByGen[g]);
  totalChunkBytes += Buffer.byteLength(json);
  fs.writeFileSync(path.join(OUT_CHUNKS, `gen-${g}.json`), json);
}

const kb = (p) => (fs.statSync(p).size / 1024).toFixed(1) + ' KB';
console.log('\n=== COBBLEDEX DATA BUILD COMPLETE ===');
console.log('Total Pokémon:', dexIndex.length);
console.log('With Mega:', dexIndex.filter((p) => p.hasMega).length);
console.log('With Regional:', dexIndex.filter((p) => p.hasRegional).length);
console.log('With Special/Gmax:', dexIndex.filter((p) => p.hasSpecial).length);
console.log('Biomes cataloged:', biomesDb.length);
console.log('dex-index.json:', kb(path.join(OUT_DATA, 'dex-index.json')));
console.log('moves-db.json:', kb(path.join(OUT_DATA, 'moves-db.json')));
console.log('abilities-db.json:', kb(path.join(OUT_DATA, 'abilities-db.json')));
console.log('All 9 gen chunks total (raw):', (totalChunkBytes / 1024).toFixed(1), 'KB');
