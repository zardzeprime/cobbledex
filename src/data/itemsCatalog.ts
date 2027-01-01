export type HeldItemCategory =
  | 'Ofensivo'
  | 'Defensivo'
  | 'Utilidade'
  | 'Berry'
  | 'Assinatura'
  | 'Mega Pedra';

export interface HeldItemInfo {
  id: string;
  enName: string;
  ptName: string;
  spriteSlug: string;
  category: HeldItemCategory;
  effectPt: string;
  effectEn: string;
}

export const HELD_ITEMS_CATALOG: HeldItemInfo[] = [
  // Offensive staples
  {
    id: 'choiceband',
    enName: 'Choice Band',
    ptName: 'Faixa da Escolha',
    spriteSlug: 'choice-band',
    category: 'Ofensivo',
    effectPt: 'Aumenta o Ataque Físico em 1.5×, mas trava o usuário no primeiro golpe escolhido até trocar.',
    effectEn: 'Boosts Attack by 1.5×, but locks the holder into its first selected move until switching.'
  },
  {
    id: 'choicespecs',
    enName: 'Choice Specs',
    ptName: 'Lentes da Escolha',
    spriteSlug: 'choice-specs',
    category: 'Ofensivo',
    effectPt: 'Aumenta o Ataque Especial em 1.5×, mas trava o usuário no primeiro golpe escolhido até trocar.',
    effectEn: 'Boosts Special Attack by 1.5×, locking the holder into its first move until switching.'
  },
  {
    id: 'choicescarf',
    enName: 'Choice Scarf',
    ptName: 'Lenço da Escolha',
    spriteSlug: 'choice-scarf',
    category: 'Ofensivo',
    effectPt: 'Aumenta a Velocidade em 1.5×, mas trava o usuário no primeiro golpe usado até sair de campo.',
    effectEn: 'Boosts Speed by 1.5×, locking the holder into its first move until switching out.'
  },
  {
    id: 'lifeorb',
    enName: 'Life Orb',
    ptName: 'Orbe da Vida',
    spriteSlug: 'life-orb',
    category: 'Ofensivo',
    effectPt: 'Multiplica o dano de todos os golpes em 1.3× ao custo de 10% do HP máximo por ataque conectado.',
    effectEn: 'Boosts move damage by 1.3× at the cost of 10% max HP recoil per damaging hit.'
  },
  {
    id: 'expertbelt',
    enName: 'Expert Belt',
    ptName: 'Faixa de Mestre',
    spriteSlug: 'expert-belt',
    category: 'Ofensivo',
    effectPt: 'Aumenta em 1.2× o dano de golpes Super Efetivos sem recuo de HP nem restrição de golpes.',
    effectEn: 'Boosts super effective attacks by 1.2× with no recoil or move-lock drawback.'
  },
  {
    id: 'loadeddice',
    enName: 'Loaded Dice',
    ptName: 'Dado Carregado',
    spriteSlug: 'loaded-dice',
    category: 'Ofensivo',
    effectPt: 'Golpes multi-hit (2–5 vezes) sempre acertam 4 ou 5 vezes; melhora consistência de Scale Shot e Icicle Spear.',
    effectEn: 'Multi-hit moves (2–5 hits) always strike 4–5 times for reliable high damage.'
  },
  {
    id: 'weaknesspolicy',
    enName: 'Weakness Policy',
    ptName: 'Seguro de Fraqueza',
    spriteSlug: 'weakness-policy',
    category: 'Ofensivo',
    effectPt: 'Uso único: ao sofrer um golpe Super Efetivo, aumenta Atk e SpA em +2 estágios (+100%).',
    effectEn: 'Single-use: raises Attack and Special Attack by +2 stages when hit by a super effective move.'
  },
  {
    id: 'boosterenergy',
    enName: 'Booster Energy',
    ptName: 'Energia Impulsionadora',
    spriteSlug: 'booster-energy',
    category: 'Ofensivo',
    effectPt: 'Uso único: ativa Protosynthesis ou Quark Drive imediatamente (+30% maior stat, ou +50% em Spe).',
    effectEn: 'Single-use: activates Protosynthesis or Quark Drive immediately (+30% highest stat, +50% Speed).'
  },
  {
    id: 'flameorb',
    enName: 'Flame Orb',
    ptName: 'Orbe Ardente',
    spriteSlug: 'flame-orb',
    category: 'Ofensivo',
    effectPt: 'Aplica Queimadura ao usuário no fim do turno. Sinergia clássica com Guts (+50% Atk), Marvel Scale e Facade.',
    effectEn: 'Inflicts Burn at end of turn. Classic trigger for Guts, Flare Boost, and Facade.'
  },
  {
    id: 'toxicorb',
    enName: 'Toxic Orb',
    ptName: 'Orbe Tóxico',
    spriteSlug: 'toxic-orb',
    category: 'Defensivo',
    effectPt: 'Aplica Envenenamento Grave no fim do turno. Ideal com Poison Heal (cura 12,5% HP/turno) ou Toxic Boost.',
    effectEn: 'Badly poisons the holder at end of turn. Pairs with Poison Heal (12.5% HP/turn) or Toxic Boost.'
  },
  {
    id: 'muscleband',
    enName: 'Muscle Band',
    ptName: 'Faixa Muscular',
    spriteSlug: 'muscle-band',
    category: 'Ofensivo',
    effectPt: 'Aumenta o poder de todos os golpes Físicos em 1.1× sem penalidades.',
    effectEn: 'Increases the power of Physical moves by 1.1× with no drawback.'
  },
  {
    id: 'wiseglasses',
    enName: 'Wise Glasses',
    ptName: 'Óculos Sábios',
    spriteSlug: 'wise-glasses',
    category: 'Ofensivo',
    effectPt: 'Aumenta o poder de todos os golpes Especiais em 1.1× sem penalidades.',
    effectEn: 'Increases the power of Special moves by 1.1× with no drawback.'
  },
  {
    id: 'scopelens',
    enName: 'Scope Lens',
    ptName: 'Lente de Mira',
    spriteSlug: 'scope-lens',
    category: 'Ofensivo',
    effectPt: 'Aumenta a taxa de acerto crítico em +1 estágio (excelente com Super Luck ou Sniper).',
    effectEn: 'Raises critical-hit ratio by +1 stage (synergizes with Super Luck and Sniper).'
  },
  {
    id: 'razorclaw',
    enName: 'Razor Claw',
    ptName: 'Garra Navalha',
    spriteSlug: 'razor-claw',
    category: 'Ofensivo',
    effectPt: 'Eleva a chance de golpe crítico em +1 estágio (também evolui Sneasel à noite).',
    effectEn: 'Raises critical-hit ratio by +1 stage (also evolves Sneasel at night).'
  },
  {
    id: 'throatspray',
    enName: 'Throat Spray',
    ptName: 'Spray de Garganta',
    spriteSlug: 'throat-spray',
    category: 'Ofensivo',
    effectPt: 'Uso único: eleva SpA em +1 estágio após usar um golpe sonoro (Hyper Voice, Torch Song, Bug Buzz).',
    effectEn: 'Single-use: raises SpA by +1 stage after using a sound-based move.'
  },
  {
    id: 'punchingglove',
    enName: 'Punching Glove',
    ptName: 'Luva de Boxe',
    spriteSlug: 'punching-glove',
    category: 'Ofensivo',
    effectPt: 'Aumenta golpes de soco em 1.1× e impede efeitos de contato (como Rocky Helmet e Flame Body).',
    effectEn: 'Boosts punching moves by 1.1× and prevents contact effects like Rocky Helmet.'
  },
  {
    id: 'widelens',
    enName: 'Wide Lens',
    ptName: 'Lente Ampla',
    spriteSlug: 'wide-lens',
    category: 'Ofensivo',
    effectPt: 'Aumenta a precisão de todos os golpes em 1.1× (ótimo para Population Bomb, Triple Axel e Hydro Pump).',
    effectEn: 'Boosts move accuracy by 1.1× (great for Population Bomb, Triple Axel, and Focus Blast).'
  },

  // Defensive staples
  {
    id: 'leftovers',
    enName: 'Leftovers',
    ptName: 'Sobras',
    spriteSlug: 'leftovers',
    category: 'Defensivo',
    effectPt: 'Recupera 1/16 (6,25%) do HP máximo ao final de cada turno. Padrão ouro para tanks e bulky attackers.',
    effectEn: 'Restores 1/16 (6.25%) of max HP at the end of every turn. Premier item for bulky Pokémon.'
  },
  {
    id: 'heavydutyboots',
    enName: 'Heavy-Duty Boots',
    ptName: 'Botas Grossas',
    spriteSlug: 'heavy-duty-boots',
    category: 'Defensivo',
    effectPt: 'Anula completamente o dano e efeitos de entry hazards (Stealth Rock, Spikes, Toxic Spikes e Sticky Web).',
    effectEn: 'Grants full immunity to entry hazards (Stealth Rock, Spikes, Toxic Spikes, Sticky Web) on switch-in.'
  },
  {
    id: 'rockyhelmet',
    enName: 'Rocky Helmet',
    ptName: 'Capacete Rochoso',
    spriteSlug: 'rocky-helmet',
    category: 'Defensivo',
    effectPt: 'Causa 1/6 (16,7%) de dano ao HP máximo de atacantes que acertarem golpes de contato físico.',
    effectEn: 'Deals 1/6 (16.7%) max HP damage to foes making physical contact with the holder.'
  },
  {
    id: 'eviolite',
    enName: 'Eviolite',
    ptName: 'Eviolita',
    spriteSlug: 'eviolite',
    category: 'Defensivo',
    effectPt: 'Multiplica Defesa e Defesa Especial por 1.5× se o Pokémon ainda puder evoluir (ex.: Porygon2, Dusclops, Chansey).',
    effectEn: 'Multiplies Defense and Special Defense by 1.5× if the holder can still evolve.'
  },
  {
    id: 'assaultvest',
    enName: 'Assault Vest',
    ptName: 'Colete de Assalto',
    spriteSlug: 'assault-vest',
    category: 'Defensivo',
    effectPt: 'Multiplica a Defesa Especial por 1.5×, mas impede o usuário de selecionar golpes de categoria Status.',
    effectEn: 'Boosts Special Defense by 1.5×, but prevents the holder from using Status moves.'
  },
  {
    id: 'blacksludge',
    enName: 'Black Sludge',
    ptName: 'Lodo Negro',
    spriteSlug: 'black-sludge',
    category: 'Defensivo',
    effectPt: 'Cura 1/16 (6,25%) HP/turno em Pokémon Venenosos; causa 1/8 de dano em outros tipos (pune Trick).',
    effectEn: 'Restores 1/16 max HP per turn to Poison types; damages non-Poison holders by 1/8 HP.'
  },
  {
    id: 'focussash',
    enName: 'Focus Sash',
    ptName: 'Cinta de Foco',
    spriteSlug: 'focus-sash',
    category: 'Defensivo',
    effectPt: 'Uso único: com HP cheio, garante sobreviver a qualquer golpe letal com 1 HP restante.',
    effectEn: 'Single-use: at full HP, guarantees surviving an otherwise fatal hit with 1 HP.'
  },
  {
    id: 'airballoon',
    enName: 'Air Balloon',
    ptName: 'Balão de Ar',
    spriteSlug: 'air-balloon',
    category: 'Defensivo',
    effectPt: 'Concede imunidade temporária a golpes Terrestres até o usuário sofrer qualquer golpe de dano.',
    effectEn: 'Grants Ground immunity until popped by any damaging attack.'
  },
  {
    id: 'covertcloak',
    enName: 'Covert Cloak',
    ptName: 'Manto Oculto',
    spriteSlug: 'covert-cloak',
    category: 'Defensivo',
    effectPt: 'Bloqueia efeitos secundários de ataques inimigos (como recuo de Fake Out, quedas de stat e Salt Cure).',
    effectEn: 'Blocks secondary effects of opposing attacks (Fake Out flinch, stat drops, Salt Cure).'
  },
  {
    id: 'clearamulet',
    enName: 'Clear Amulet',
    ptName: 'Amuleto Límpido',
    spriteSlug: 'clear-amulet',
    category: 'Utilidade',
    effectPt: 'Impede que adversários reduzam os atributos do usuário (anula Intimidate, Parting Shot e Icy Wind).',
    effectEn: 'Prevents opponents from lowering the holder’s stats (blocks Intimidate and Parting Shot).'
  },
  {
    id: 'safetygoggles',
    enName: 'Safety Goggles',
    ptName: 'Óculos de Proteção',
    spriteSlug: 'safety-goggles',
    category: 'Utilidade',
    effectPt: 'Imunidade a golpes de pó/esporo (Spore, Sleep Powder, Rage Powder) e dano de tempestade de areia.',
    effectEn: 'Immunity to powder moves (Spore, Sleep Powder) and Sandstorm weather damage.'
  },
  {
    id: 'shellbell',
    enName: 'Shell Bell',
    ptName: 'Sino Concha',
    spriteSlug: 'shell-bell',
    category: 'Defensivo',
    effectPt: 'Cura 1/8 (12,5%) do dano causado ao oponente em cada ataque. Muito forte contra chefes/raids PvE.',
    effectEn: 'Heals 1/8 (12.5%) of damage dealt to the target. Great sustain in boss battles.'
  },
  {
    id: 'whiteherb',
    enName: 'White Herb',
    ptName: 'Erva Branca',
    spriteSlug: 'white-herb',
    category: 'Utilidade',
    effectPt: 'Uso único: restaura instantaneamente qualquer stat reduzido (combo clássico com Shell Smash e Close Combat).',
    effectEn: 'Single-use: immediately restores lowered stats (classic combo with Shell Smash).'
  },
  {
    id: 'mentalherb',
    enName: 'Mental Herb',
    ptName: 'Erva Mental',
    spriteSlug: 'mental-herb',
    category: 'Utilidade',
    effectPt: 'Uso único: cura Taunt, Encore, Torment, Disable e Infatuation — salva Hazard Setters e Trick Room.',
    effectEn: 'Single-use: cures Taunt, Encore, Disable, and Torment once.'
  },
  {
    id: 'lightclay',
    enName: 'Light Clay',
    ptName: 'Argila Luminosa',
    spriteSlug: 'light-clay',
    category: 'Utilidade',
    effectPt: 'Estende a duração de Reflect, Light Screen e Aurora Veil de 5 para 8 turnos.',
    effectEn: 'Extends Reflect, Light Screen, and Aurora Veil duration from 5 to 8 turns.'
  },
  {
    id: 'kingsrock',
    enName: "King's Rock",
    ptName: 'Pedra do Rei',
    spriteSlug: 'kings-rock',
    category: 'Utilidade',
    effectPt: 'Adiciona 10% de chance de flinch em golpes sem efeito secundário (também evolui Poliwhirl/Slowpoke).',
    effectEn: 'Adds a 10% flinch chance to damaging moves without secondary effects.'
  },
  {
    id: 'damprock',
    enName: 'Damp Rock',
    ptName: 'Rocha Úmida',
    spriteSlug: 'damp-rock',
    category: 'Utilidade',
    effectPt: 'Estende a duração de Chuva (Drizzle / Rain Dance) de 5 para 8 turnos.',
    effectEn: 'Extends Rain duration (Drizzle / Rain Dance) from 5 to 8 turns.'
  },
  {
    id: 'heatrock',
    enName: 'Heat Rock',
    ptName: 'Rocha Ardente',
    spriteSlug: 'heat-rock',
    category: 'Utilidade',
    effectPt: 'Estende a duração de Sol Intenso (Drought / Sunny Day) de 5 para 8 turnos.',
    effectEn: 'Extends Harsh Sunlight (Drought / Sunny Day) from 5 to 8 turns.'
  },
  {
    id: 'smoothrock',
    enName: 'Smooth Rock',
    ptName: 'Rocha Lisa',
    spriteSlug: 'smooth-rock',
    category: 'Utilidade',
    effectPt: 'Estende a duração de Tempestade de Areia (Sand Stream / Sandstorm) de 5 para 8 turnos.',
    effectEn: 'Extends Sandstorm duration from 5 to 8 turns.'
  },
  {
    id: 'icyrock',
    enName: 'Icy Rock',
    ptName: 'Rocha Gelada',
    spriteSlug: 'icy-rock',
    category: 'Utilidade',
    effectPt: 'Estende a duração de Neve (Snow Warning / Snowscape) de 5 para 8 turnos.',
    effectEn: 'Extends Snow duration from 5 to 8 turns.'
  },

  // Berries
  {
    id: 'sitrusberry',
    enName: 'Sitrus Berry',
    ptName: 'Fruta Sitrus',
    spriteSlug: 'sitrus-berry',
    category: 'Berry',
    effectPt: 'Uso único: restaura 25% do HP máximo assim que o Pokémon cair para 50% de HP ou menos.',
    effectEn: 'Single-use: restores 25% max HP when the holder drops to 50% HP or below.'
  },
  {
    id: 'lumberry',
    enName: 'Lum Berry',
    ptName: 'Fruta Lum',
    spriteSlug: 'lum-berry',
    category: 'Berry',
    effectPt: 'Uso único: cura automaticamente qualquer condição de status (Sono, Queimadura, Paralisia, Veneno, Confusão).',
    effectEn: 'Single-use: cures any major status condition or confusion immediately.'
  },
  {
    id: 'yacheberry',
    enName: 'Yache Berry',
    ptName: 'Fruta Yache',
    spriteSlug: 'yache-berry',
    category: 'Berry',
    effectPt: 'Uso único: reduz pela metade o dano de um golpe de Gelo Super Efetivo (salva Dragões 4× fracos a Gelo).',
    effectEn: 'Single-use: halves damage from one super effective Ice attack.'
  },
  {
    id: 'shucaberry',
    enName: 'Shuca Berry',
    ptName: 'Fruta Shuca',
    spriteSlug: 'shuca-berry',
    category: 'Berry',
    effectPt: 'Uso único: reduz pela metade o dano de um golpe Terrestre Super Efetivo.',
    effectEn: 'Single-use: halves damage from one super effective Ground attack.'
  },
  {
    id: 'occaberry',
    enName: 'Occa Berry',
    ptName: 'Fruta Occa',
    spriteSlug: 'occa-berry',
    category: 'Berry',
    effectPt: 'Uso único: reduz pela metade o dano de um golpe de Fogo Super Efetivo (ótimo em Metálico/Inseto).',
    effectEn: 'Single-use: halves damage from one super effective Fire attack.'
  },
  {
    id: 'chopleberry',
    enName: 'Chople Berry',
    ptName: 'Fruta Chople',
    spriteSlug: 'chople-berry',
    category: 'Berry',
    effectPt: 'Uso único: reduz pela metade o dano de um golpe Lutador Super Efetivo.',
    effectEn: 'Single-use: halves damage from one super effective Fighting attack.'
  },

  // Signature / Form Items
  {
    id: 'lightball',
    enName: 'Light Ball',
    ptName: 'Bola de Luz',
    spriteSlug: 'light-ball',
    category: 'Assinatura',
    effectPt: 'Exclusivo de Pikachu: dobra (2.0×) Ataque Físico e Ataque Especial em batalha.',
    effectEn: 'Pikachu exclusive: doubles (2.0×) both Attack and Special Attack.'
  },
  {
    id: 'thickclub',
    enName: 'Thick Club',
    ptName: 'Osso Grosso',
    spriteSlug: 'thick-club',
    category: 'Assinatura',
    effectPt: 'Exclusivo de Cubone e Marowak: dobra (2.0×) o Ataque Físico.',
    effectEn: 'Cubone / Marowak exclusive: doubles (2.0×) Attack.'
  },
  {
    id: 'blueorb',
    enName: 'Blue Orb',
    ptName: 'Orbe Azul',
    spriteSlug: 'blue-orb',
    category: 'Assinatura',
    effectPt: 'Ativa a Reversão Primal de Kyogre ao entrar em campo, evocando Chuva Primordial.',
    effectEn: 'Triggers Primal Reversion for Kyogre upon entering battle.'
  },
  {
    id: 'redorb',
    enName: 'Red Orb',
    ptName: 'Orbe Vermelho',
    spriteSlug: 'red-orb',
    category: 'Assinatura',
    effectPt: 'Ativa a Reversão Primal de Groudon ao entrar em campo, evocando Sol Primordial (anula Água).',
    effectEn: 'Triggers Primal Reversion for Groudon upon entering battle.'
  },
  {
    id: 'rustedsword',
    enName: 'Rusted Sword',
    ptName: 'Espada Enferrujada',
    spriteSlug: 'rusted-sword',
    category: 'Assinatura',
    effectPt: 'Transforma Zacian em Zacian Crowned Sword (Fada/Metálico) e libera Behemoth Blade.',
    effectEn: 'Transforms Zacian into Crowned Sword form and unlocks Behemoth Blade.'
  },
  {
    id: 'rustedshield',
    enName: 'Rusted Shield',
    ptName: 'Escudo Enferrujado',
    spriteSlug: 'rusted-shield',
    category: 'Assinatura',
    effectPt: 'Transforma Zamazenta em Zamazenta Crowned Shield (Lutador/Metálico) e libera Behemoth Bash.',
    effectEn: 'Transforms Zamazenta into Crowned Shield form and unlocks Behemoth Bash.'
  },
  {
    id: 'griseouscore',
    enName: 'Griseous Core',
    ptName: 'Núcleo Cinzento',
    spriteSlug: 'griseous-orb',
    category: 'Assinatura',
    effectPt: 'Mantém Giratina na Forma Origem (Levitate) e amplifica golpes Dragão e Fantasma em 1.2×.',
    effectEn: 'Changes Giratina to Origin Forme and boosts Dragon and Ghost moves by 1.2×.'
  },
  {
    id: 'adamantcrystal',
    enName: 'Adamant Crystal',
    ptName: 'Cristal Adamante',
    spriteSlug: 'adamant-orb',
    category: 'Assinatura',
    effectPt: 'Mantém Dialga na Forma Origem e amplifica golpes Dragão e Metálico em 1.2×.',
    effectEn: 'Changes Dialga to Origin Forme and boosts Dragon and Steel moves by 1.2×.'
  },
  {
    id: 'lustrousglobe',
    enName: 'Lustrous Globe',
    ptName: 'Globo Lustroso',
    spriteSlug: 'lustrous-orb',
    category: 'Assinatura',
    effectPt: 'Mantém Palkia na Forma Origem e amplifica golpes Água e Dragão em 1.2×.',
    effectEn: 'Changes Palkia to Origin Forme and boosts Water and Dragon moves by 1.2×.'
  },
  {
    id: 'wellspringmask',
    enName: 'Wellspring Mask',
    ptName: 'Máscara da Nascente',
    spriteSlug: 'wellspring-mask',
    category: 'Assinatura',
    effectPt: 'Concede forma Água/Planta a Ogerpon, habilidade Water Absorb e +20% de dano em todos os golpes.',
    effectEn: 'Grants Ogerpon Grass/Water typing, Water Absorb, and a 1.2× boost to all attacks.'
  },
  {
    id: 'hearthflamemask',
    enName: 'Hearthflame Mask',
    ptName: 'Máscara da Fornalha',
    spriteSlug: 'hearthflame-mask',
    category: 'Assinatura',
    effectPt: 'Concede forma Fogo/Planta a Ogerpon, habilidade Mold Breaker e +20% de dano em todos os golpes.',
    effectEn: 'Grants Ogerpon Grass/Fire typing, Mold Breaker, and a 1.2× boost to all attacks.'
  },
  {
    id: 'cornerstonemask',
    enName: 'Cornerstone Mask',
    ptName: 'Máscara da Pedra Angular',
    spriteSlug: 'cornerstone-mask',
    category: 'Assinatura',
    effectPt: 'Concede forma Pedra/Planta a Ogerpon, habilidade Sturdy e +20% de dano em todos os golpes.',
    effectEn: 'Grants Ogerpon Grass/Rock typing, Sturdy, and a 1.2× boost to all attacks.'
  },
  { id: 'silkscarf', enName: 'Silk Scarf', ptName: 'Lenço de Seda', spriteSlug: 'silk-scarf', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Normal.', effectEn: '' },
  { id: 'charcoal', enName: 'Charcoal', ptName: 'Carvão', spriteSlug: 'charcoal', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Fire.', effectEn: '' },
  { id: 'mysticwater', enName: 'Mystic Water', ptName: 'Água Mística', spriteSlug: 'mystic-water', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Water.', effectEn: '' },
  { id: 'magnet', enName: 'Magnet', ptName: 'Ímã', spriteSlug: 'magnet', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Electric.', effectEn: '' },
  { id: 'miracleseed', enName: 'Miracle Seed', ptName: 'Semente Milagrosa', spriteSlug: 'miracle-seed', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Grass.', effectEn: '' },
  { id: 'nevermeltice', enName: 'Never-Melt Ice', ptName: 'Gelo Eterno', spriteSlug: 'never-melt-ice', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Ice.', effectEn: '' },
  { id: 'blackbelt', enName: 'Black Belt', ptName: 'Faixa Preta', spriteSlug: 'black-belt', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Fighting.', effectEn: '' },
  { id: 'poisonbarb', enName: 'Poison Barb', ptName: 'Farpa Venenosa', spriteSlug: 'poison-barb', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Poison.', effectEn: '' },
  { id: 'softsand', enName: 'Soft Sand', ptName: 'Areia Macia', spriteSlug: 'soft-sand', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Ground.', effectEn: '' },
  { id: 'sharpbeak', enName: 'Sharp Beak', ptName: 'Bico Afiado', spriteSlug: 'sharp-beak', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Flying.', effectEn: '' },
  { id: 'twistedspoon', enName: 'Twisted Spoon', ptName: 'Colher Torta', spriteSlug: 'twisted-spoon', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Psychic.', effectEn: '' },
  { id: 'silverpowder', enName: 'Silver Powder', ptName: 'Pó de Prata', spriteSlug: 'silver-powder', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Bug.', effectEn: '' },
  { id: 'hardstone', enName: 'Hard Stone', ptName: 'Pedra Dura', spriteSlug: 'hard-stone', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Rock.', effectEn: '' },
  { id: 'spelltag', enName: 'Spell Tag', ptName: 'Talismã', spriteSlug: 'spell-tag', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Ghost.', effectEn: '' },
  { id: 'dragonfang', enName: 'Dragon Fang', ptName: 'Presa de Dragão', spriteSlug: 'dragon-fang', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Dragon.', effectEn: '' },
  { id: 'blackglasses', enName: 'Black Glasses', ptName: 'Óculos Escuros', spriteSlug: 'black-glasses', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Dark.', effectEn: '' },
  { id: 'metalcoat', enName: 'Metal Coat', ptName: 'Revestimento Metálico', spriteSlug: 'metal-coat', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Steel.', effectEn: '' },
  { id: 'fairyfeather', enName: 'Fairy Feather', ptName: 'Pena de Fada', spriteSlug: 'fairy-feather', category: 'Ofensivo', effectPt: '+20% no dano dos golpes do tipo Fairy.', effectEn: '' },
  { id: 'passhoberry', enName: 'Passho Berry', ptName: 'Baga Passho', spriteSlug: 'passho-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Water (uso único).', effectEn: '' },
  { id: 'wacanberry', enName: 'Wacan Berry', ptName: 'Baga Wacan', spriteSlug: 'wacan-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Electric (uso único).', effectEn: '' },
  { id: 'rindoberry', enName: 'Rindo Berry', ptName: 'Baga Rindo', spriteSlug: 'rindo-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Grass (uso único).', effectEn: '' },
  { id: 'kebiaberry', enName: 'Kebia Berry', ptName: 'Baga Kebia', spriteSlug: 'kebia-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Poison (uso único).', effectEn: '' },
  { id: 'cobaberry', enName: 'Coba Berry', ptName: 'Baga Coba', spriteSlug: 'coba-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Flying (uso único).', effectEn: '' },
  { id: 'payapaberry', enName: 'Payapa Berry', ptName: 'Baga Payapa', spriteSlug: 'payapa-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Psychic (uso único).', effectEn: '' },
  { id: 'tangaberry', enName: 'Tanga Berry', ptName: 'Baga Tanga', spriteSlug: 'tanga-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Bug (uso único).', effectEn: '' },
  { id: 'chartiberry', enName: 'Charti Berry', ptName: 'Baga Charti', spriteSlug: 'charti-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Rock (uso único).', effectEn: '' },
  { id: 'kasibberry', enName: 'Kasib Berry', ptName: 'Baga Kasib', spriteSlug: 'kasib-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Ghost (uso único).', effectEn: '' },
  { id: 'habanberry', enName: 'Haban Berry', ptName: 'Baga Haban', spriteSlug: 'haban-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Dragon (uso único).', effectEn: '' },
  { id: 'colburberry', enName: 'Colbur Berry', ptName: 'Baga Colbur', spriteSlug: 'colbur-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Dark (uso único).', effectEn: '' },
  { id: 'babiriberry', enName: 'Babiri Berry', ptName: 'Baga Babiri', spriteSlug: 'babiri-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Steel (uso único).', effectEn: '' },
  { id: 'roseliberry', enName: 'Roseli Berry', ptName: 'Baga Roseli', spriteSlug: 'roseli-berry', category: 'Berry', effectPt: 'Corta pela metade um golpe super efetivo do tipo Fairy (uso único).', effectEn: '' },
  { id: 'chestoberry', enName: 'Chesto Berry', ptName: 'Baga Chesto', spriteSlug: 'chesto-berry', category: 'Berry', effectPt: 'Acorda o usuário na hora. Combo clássico com Rest.', effectEn: '' },
  { id: 'powerherb', enName: 'Power Herb', ptName: 'Erva Poderosa', spriteSlug: 'power-herb', category: 'Utilidade', effectPt: 'Golpes que carregam um turno (Meteor Beam, Solar Beam) saem na hora, uma vez.', effectEn: '' },
  { id: 'souldew', enName: 'Soul Dew', ptName: 'Orvalho da Alma', spriteSlug: 'soul-dew', category: 'Assinatura', effectPt: 'Latios e Latias: +20% em golpes Psychic e Dragon.', effectEn: '' },
  { id: 'flyinggem', enName: 'Flying Gem', ptName: 'Joia Voadora', spriteSlug: 'flying-gem', category: 'Ofensivo', effectPt: '+30% no primeiro golpe Flying; depois some, dobrando Acrobatics.', effectEn: '' },
  { id: 'kingsrock', enName: "King's Rock", ptName: 'Pedra do Rei', spriteSlug: 'kings-rock', category: 'Utilidade', effectPt: '10% de chance de fazer o alvo recuar (flinch) a cada golpe.', effectEn: '' },
  { id: 'terrainextender', enName: 'Terrain Extender', ptName: 'Extensor de Terreno', spriteSlug: 'terrain-extender', category: 'Utilidade', effectPt: 'Terrains duram 8 turnos em vez de 5.', effectEn: '' },
  { id: 'ejectbutton', enName: 'Eject Button', ptName: 'Botão de Ejeção', spriteSlug: 'eject-button', category: 'Utilidade', effectPt: 'Ao levar um golpe, troca imediatamente por um aliado.', effectEn: '' },
  { id: 'redcard', enName: 'Red Card', ptName: 'Cartão Vermelho', spriteSlug: 'red-card', category: 'Utilidade', effectPt: 'Quem te acerta é forçado a trocar.', effectEn: '' },
  { id: 'stickybarb', enName: 'Sticky Barb', ptName: 'Farpa Grudenta', spriteSlug: 'sticky-barb', category: 'Utilidade', effectPt: 'Tira HP por turno e gruda em quem encostar; bom com Magic Guard ou Trick.', effectEn: '' },
];

const ITEM_BY_KEY = new Map<string, HeldItemInfo>();
for (const item of HELD_ITEMS_CATALOG) {
  ITEM_BY_KEY.set(item.id, item);
  ITEM_BY_KEY.set(toItemKey(item.enName), item);
  ITEM_BY_KEY.set(toItemKey(item.ptName), item);
}

export function toItemKey(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function getItemSpriteUrl(spriteSlug: string): string {
  return `/sprites/items/${spriteSlug}.png`;
}

export function resolveHeldItem(rawNameOrId: string, customReason?: string): HeldItemInfo {
  const cleaned = String(rawNameOrId || '').replace(/\s*\([^)]*\)\s*/g, '').trim();
  const key = toItemKey(cleaned);
  const exact = ITEM_BY_KEY.get(key);
  if (exact) return exact;

  // Dynamic Mega Stone or Z-Crystal resolver
  const slug = cleaned
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const isMegaStone = /ite(\s+[xyz])?$/i.test(cleaned);
  return {
    id: key || 'item',
    enName: cleaned || 'Held Item',
    ptName: cleaned || 'Item Segurado',
    spriteSlug: slug || 'leftovers',
    category: isMegaStone ? 'Mega Pedra' : 'Assinatura',
    effectPt:
      customReason ||
      (isMegaStone
        ? 'Mega Pedra específica que permite a Mega Evolução em batalha no Cobblemon/Cobbleverse.'
        : 'Item segurável de batalha com efeito específico para esta espécie.'),
    effectEn:
      isMegaStone
        ? 'Species-specific Mega Stone enabling Mega Evolution in battle.'
        : 'Held battle item with species-specific synergy.'
  };
}

/**
 * Splits compound item suggestions like "Rocky Helmet / Leftovers" into individual HeldItemInfo chips.
 */
export function resolveHeldItemsList(rawNameOrId: string, customReason?: string): HeldItemInfo[] {
  const parts = String(rawNameOrId || '')
    .split(/\s*\/\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return [];
  return parts.map((p) => resolveHeldItem(p, customReason));
}
