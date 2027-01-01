// Como escrever um nome inglês para a voz em português ler direito. Vale só para a fala; a legenda não muda.
const SPECIAL = {
  pikachu: 'Picatchu', raichu: 'Raitchu', pichu: 'Pitchu', eevee: 'Ívi', charizard: 'Tcharizárd', charmander: 'Tcharmânder', charmeleon: 'Tcharmílion', garchomp: 'Gartchômp', gible: 'Guíbou', gabite: 'Gabáiti',
  sableye: 'Seibolái', mamoswine: 'Mamossuáin', slowpoke: 'Slôupouk', slowbro: 'Slôubrou', slowking: 'Slôuquing', dragonite: 'Dragonáiti', dratini: 'Dratíni', gyarados: 'Guiarados', magikarp: 'Médjicarp',
  gengar: 'Guêngar', mewtwo: 'Miutchú', mew: 'Miú', lucario: 'Lucário', greninja: 'Greníndja', rayquaza: 'Reiquaza', zeraora: 'Zeraóra', kartana: 'Cartana', buzzwole: 'Bâzuol', 'type: null': 'Táipi Nâl',
  silvally: 'Silváli', genesect: 'Djénessect', metagross: 'Metagróss', tyranitar: 'Tairânitar', salamence: 'Sálamens', hydreigon: 'Haidráigon', umbreon: 'Âmbrion', sylveon: 'Sílvion', espeon: 'Éspion', jolteon: 'Djôltion',
  flareon: 'Flérion', vaporeon: 'Vapórion', leafeon: 'Lífion', glaceon: 'Gleíssion', snorlax: 'Snórlax', jigglypuff: 'Djíglipâf', meowth: 'Miáuf', psyduck: 'Saidâk', arceus: 'Árceus', lugia: 'Lúguia', zygarde: 'Záigard', giratina: 'Guiratina'
};
// do mais específico para o mais geral
const RULES = [[/tch/g, 'tch'], [/(?<!t)ch/g, 'tch'], [/sh/g, 'X'], [/ph/g, 'f'], [/th/g, 't'], [/ck/g, 'k'], [/ee|ea(?=[^u])/g, 'i'], [/oo/g, 'u'], [/igh/g, 'ai'], [/aw/g, 'ó'], [/ow/g, 'ou'], [/wh?/g, 'u'], [/j/g, 'dj'], [/y(?=[aeiou])/g, 'i'], [/y/g, 'i'], [/X/g, 'ch']];

const flat = (s) => s.toLowerCase();
function sayName(name) {
  const own = SPECIAL[flat(name)];
  if (own) return own;
  const out = RULES.reduce((s, [a, b]) => s.replace(a, b), flat(name));
  return out.charAt(0).toUpperCase() + out.slice(1);
}
/** Recebe todos os nomes e devolve a função que troca os que aparecem num texto. */
function speller(names) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sorted = [...new Set([...names, 'Ultra Beast', 'Ultra Ball', 'Quick Ball', 'Dusk Ball'])].filter((n) => /[a-z]/i.test(n)).sort((a, b) => b.length - a.length);
  const extra = { 'ultra beast': 'Ultra Bíst', 'ultra ball': 'Ultra Ból', 'quick ball': 'Cuík Ból', 'dusk ball': 'Dâsk Ból' };
  const re = new RegExp(`(?<![\\p{L}\\d])(${sorted.map(esc).join('|')})(?![\\p{L}\\d])`, 'gu');
  return (text) => text.replace(re, (n) => extra[flat(n)] || sayName(n));
}
module.exports = { sayName, speller };
