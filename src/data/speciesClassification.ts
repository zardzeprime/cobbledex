export type SpeciesClassId =
  | 'mythical'
  | 'ultra_beast'
  | 'paradox'
  | 'legendary'
  | 'sub_legendary'
  | 'pseudo_legendary'
  | 'fossil'
  | 'starter'
  | 'common';

export interface SpeciesClassificationMeta {
  id: SpeciesClassId;
  labelPt: string;
  labelEn: string;
  color: string;
  bg: string;
  border: string;
  bstRange: string;
  rarityLabel: string;
  summaryPt: string;
  summaryEn: string;
  cobbleverseNote: string;
}

export const SPECIES_CLASSIFICATIONS: Record<SpeciesClassId, SpeciesClassificationMeta> = {
  mythical: {
    id: 'mythical',
    labelPt: 'Mítico',
    labelEn: 'Mythical',
    color: '#f472b6',
    bg: 'rgba(244, 114, 182, 0.14)',
    border: 'rgba(244, 114, 182, 0.45)',
    bstRange: '600 BST (base)',
    rarityLabel: 'Ultra-Raro / Evento',
    summaryPt:
      'Espécies lendárias extremamente raras ligadas a eventos e mitos. Costumam ter 600 de BST equilibrado ou mecânicas únicas e golpes exclusivos.',
    summaryEn:
      'Event-tier rare legendary species with signature moves, unique typings, or balanced 600 BST profiles.',
    cobbleverseNote:
      'No Cobbleverse, Míticos geralmente exigem estruturas específicas, altares ou eventos de invocação.'
  },
  ultra_beast: {
    id: 'ultra_beast',
    labelPt: 'Ultra Beast',
    labelEn: 'Ultra Beast',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.14)',
    border: 'rgba(192, 132, 252, 0.45)',
    bstRange: '570 BST (extremo)',
    rarityLabel: 'Ultra-Raro / Dimensional',
    summaryPt:
      'Criaturas de outra dimensão com status altamente polarizados (muito altos em 1–2 atributos) e a habilidade Beast Boost, que amplifica o maior stat a cada nocaute.',
    summaryEn:
      'Extradimensional species with heavily minmaxed stats and Beast Boost snowballs.',
    cobbleverseNote:
      'Aparecem em condições dimensionais ou biomas específicos do End/Ultra Space no modpack.'
  },
  paradox: {
    id: 'paradox',
    labelPt: 'Paradoxo',
    labelEn: 'Paradox',
    color: '#2dd4bf',
    bg: 'rgba(45, 212, 191, 0.14)',
    border: 'rgba(45, 212, 191, 0.45)',
    bstRange: '570–590 BST',
    rarityLabel: 'Ultra-Raro / Temporal',
    summaryPt:
      'Formas ancestrais ou futuristas de altíssimo impacto competitivo. Ativam Protosynthesis ou Quark Drive com Booster Energy, Sol ou Terreno Elétrico.',
    summaryEn:
      'Ancient or futuristic powerhouse species powered by Protosynthesis or Quark Drive.',
    cobbleverseNote:
      'Excelentes para late-game e batalhas difíceis; verifique o bioma ou guia especial na aba Spawn.'
  },
  legendary: {
    id: 'legendary',
    labelPt: 'Lendário',
    labelEn: 'Legendary',
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.14)',
    border: 'rgba(251, 191, 36, 0.48)',
    bstRange: '660–720 BST',
    rarityLabel: 'Lendário Principal (Restricted)',
    summaryPt:
      'Lendários de capa ou divindades centrais com o maior teto de poder da franquia (660+ BST). Dominam chefes PvE, raids e formatos Ubers/Restricted.',
    summaryEn:
      'Box-art and restricted legendaries representing the highest base stat ceiling in Pokémon (660+ BST).',
    cobbleverseNote:
      'No Cobbleverse, possuem taxa de captura mínima (geralmente 3) e exigem estruturas ou itens raros de invocação.'
  },
  sub_legendary: {
    id: 'sub_legendary',
    labelPt: 'Sub-Lendário',
    labelEn: 'Sub-Legendary',
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.14)',
    border: 'rgba(251, 146, 60, 0.45)',
    bstRange: '570–600 BST',
    rarityLabel: 'Lendário Menor (Legal em OU/VGC)',
    summaryPt:
      'Lendários de trios, guardiões e espíritos (como Zapdos, Latios, Heatran, Landorus e Tapus). Têm 570–600 BST e costumam ser liberados no competitivo padrão.',
    summaryEn:
      'Trio and guardian legendaries (570–600 BST) widely legal across standard competitive formats.',
    cobbleverseNote:
      'Muito fortes em times de campanha avançada e PvP sem quebrar regras de banimento de Lendários Restritos.'
  },
  pseudo_legendary: {
    id: 'pseudo_legendary',
    labelPt: 'Pseudo-Lendário',
    labelEn: 'Pseudo-Legendary',
    color: '#60a5fa',
    bg: 'rgba(96, 165, 250, 0.15)',
    border: 'rgba(96, 165, 250, 0.45)',
    bstRange: '600 BST (forma final)',
    rarityLabel: 'Raro / Evolução Tardia',
    summaryPt:
      'Linha evolutiva de 3 estágios cuja forma final atinge exatamente 600 BST (ex.: Dragonite, Tyranitar, Garchomp, Metagross, Dragapult). Evolui tarde (Nv. 48–64), mas entrega poder de elite.',
    summaryEn:
      '3-stage evolutionary lines whose final stage reaches exactly 600 BST with late-game evolution milestones.',
    cobbleverseNote:
      'Atenção ao Level Cap da jornada: formas intermediárias podem exigir Eviolite até o cap liberar a evolução final.'
  },
  fossil: {
    id: 'fossil',
    labelPt: 'Fóssil',
    labelEn: 'Fossil',
    color: '#d6bc8b',
    bg: 'rgba(214, 188, 139, 0.15)',
    border: 'rgba(214, 188, 139, 0.45)',
    bstRange: '495–525 BST (final)',
    rarityLabel: 'Restaurável / Pré-Histórico',
    summaryPt:
      'Espécies pré-históricas ressuscitadas a partir de fósseis. Muitas possuem tipagem Pedra ofensiva, habilidades de clima (Swift Swim, Sand Rush) ou sinergias únicas.',
    summaryEn:
      'Prehistoric species revived from fossils, often featuring strong offensive Rock typings or weather abilities.',
    cobbleverseNote:
      'No Cobblemon, fósseis são escavados em sítios arqueológicos / blocos suspeitos e revividos na Máquina de Fósseis.'
  },
  starter: {
    id: 'starter',
    labelPt: 'Inicial',
    labelEn: 'Starter',
    color: '#34d399',
    bg: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.45)',
    bstRange: '525–535 BST (final)',
    rarityLabel: 'Parceiro de Jornada',
    summaryPt:
      'Linha evolutiva de Pokémon Inicial (Planta, Fogo ou Água). Curva de evolução confiável (Nv. 16 e Nv. 32–36), ótimo BST final e Hidden Abilities muito fortes.',
    summaryEn:
      'Regional starter evolutionary line with reliable early/mid-game power spikes and strong Hidden Abilities.',
    cobbleverseNote:
      'Além da escolha inicial, iniciais selvagens costumam aparecer como Ultra-Rare nos seus biomas nativos.'
  },
  common: {
    id: 'common',
    labelPt: 'Comum',
    labelEn: 'Standard',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.34)',
    bstRange: '200–555 BST',
    rarityLabel: 'Espécie Regular',
    summaryPt:
      'Espécie regular da Pokédex selvagem. Inclui desde pilares iniciais de rota até excelentes especialistas competitivos com habilidades, evoluções por item ou formas regionais.',
    summaryEn:
      'Standard wild species spanning early-route staples to high-impact competitive specialists.',
    cobbleverseNote:
      'Consulte a aba Spawn para conferir a raridade exata (Comum, Incomum, Raro ou Ultra-Raro) no Minecraft.'
  }
};

export interface ClassificationFlags {
  isLegendary?: boolean;
  isSubLegendary?: boolean;
  isMythical?: boolean;
  isParadox?: boolean;
  isUltraBeast?: boolean;
  isStarter?: boolean;
  isFossil?: boolean;
  isPseudoLegendary?: boolean;
}

export function getSpeciesClassifications(p: ClassificationFlags): SpeciesClassificationMeta[] {
  const badges: SpeciesClassificationMeta[] = [];

  if (p.isMythical) badges.push(SPECIES_CLASSIFICATIONS.mythical);
  if (p.isUltraBeast) badges.push(SPECIES_CLASSIFICATIONS.ultra_beast);
  if (p.isParadox) badges.push(SPECIES_CLASSIFICATIONS.paradox);

  if (p.isSubLegendary) {
    badges.push(SPECIES_CLASSIFICATIONS.sub_legendary);
  } else if (p.isLegendary && !p.isMythical) {
    badges.push(SPECIES_CLASSIFICATIONS.legendary);
  }

  if (p.isPseudoLegendary) badges.push(SPECIES_CLASSIFICATIONS.pseudo_legendary);
  if (p.isFossil) badges.push(SPECIES_CLASSIFICATIONS.fossil);
  if (p.isStarter) badges.push(SPECIES_CLASSIFICATIONS.starter);

  if (badges.length === 0) {
    badges.push(SPECIES_CLASSIFICATIONS.common);
  }

  return badges;
}
