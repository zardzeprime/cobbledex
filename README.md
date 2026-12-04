# CobbleDex

Pokédex PWA instalável, ultraleve, rápida e offline, inspirada na **Cobblepedia** e voltada para jogadores de **Cobblemon** e do modpack **Cobbleverse**.

## Principais Recursos

- **PWA Instalável & Ultraleve (PC e Celular):** `manifest.json` completo com ícones em múltiplos tamanhos (`72px` a `512px`, `maskable` e `apple-touch-icon`), abertura em janela dedicada (`display: standalone`), Service Worker com cache inteligente em camadas e baixo consumo de RAM para rodar ao lado do Minecraft.
- **Funcionamento Offline Completo:** índice mestre, biomas e chunks por geração (1.025 Pokémon) podem ser salvos no cache com 1 clique no botão **Baixar Offline**.
- **Busca Instantânea & Filtros Ágeis:** pesquise por **nome**, **número** (`#0006`), **tipo** (PT/EN) ou **bioma do Minecraft** (ex.: `Selva`, `Deep Dark`, `Basalt`, `The End`), além de filtros por Geração, Raridade, Mega Evoluções, Formas Regionais, Lendários/Míticos, Iniciais e Favoritos.
- **Sprites com Prioridade Cobblemon + Fallback Automático:** prioriza os sprites/renders oficiais do Cobblemon (`cobblemon.tools`) e faz fallback automático para Pokémon Showdown HOME/Dex e PokéAPI (incluindo versões Shiny e formas especiais).
- **Seletor Completo de Variantes:** alterne entre Normal, ✨ Shiny, Formas Regionais (Alola, Galar, Hisui, Paldea), Mega Evoluções (incluindo Megas do Cobbleverse), Formas Especiais/Gmax e simulação de **Tera Type**.
- **Ficha Completa:** status base com barras visuais, habilidades (incluindo Ocultas/HA com simulação defensiva), tabela de fraquezas e resistências (4× / 2× / 0.5× / 0.25× / 0×), tamanhos mínimo e máximo (XXS–XXL em metros e blocos do Minecraft) e linha evolutiva completa do Cobblemon/Cobbleverse (nível exato, pedras/itens, Linking Cord, amizade ≥ 160, horário, bioma e condições especiais).
- **Aba de Ataques Completa:** separada por **Nível**, **Evolução**, **TM**, **Egg Moves** e **Tutor/Especial**, com busca e filtros por Tipo e Categoria (Físico, Especial, Status) + marcação STAB.
- **Aba de Spawn Estilo Cobblepedia:** combina os arquivos oficiais de spawn do Cobblemon com a tabela oficial e guias de Lendários/Míticos/Formas Especiais da Wiki do Cobbleverse (incluindo comandos `/locate structure` copiáveis e drops no Minecraft).
- **Otimização & Competitivo Automático:** gera build competitiva ideal para qualquer Pokémon e variante — melhores golpes reais, Item Segurado (ou Mega Stone), Nature, distribuição de EVs (com projeção Nv. 50 / Nv. 100), Habilidade, recomendações de Tera Type (Ofensivo e Defensivo), análise de cobertura contra fraquezas e exportação 1-clique para Pokémon Showdown.

## Desenvolvimento Local

```bash
npm install
npm run dev
```

## Build de Produção

```bash
npm run build
npm run preview
```

## Deploy na Vercel

O projeto já inclui `vercel.json` com rewrites SPA e headers otimizados para Service Worker, `manifest.json` e chunks de dados. Basta conectar este repositório na [Vercel](https://vercel.com) com framework **Vite**.

## Fontes & Créditos

- [Cobblemon Wiki & Repositório Oficial](https://wiki.cobblemon.com/)
- [Cobbleverse Wiki (Lumyverse)](https://www.lumyverse.com/cobbleverse/)
- [PokéAPI](https://pokeapi.co/) & [Pokémon Showdown](https://play.pokemonshowdown.com/)

> Projeto independente feito por fãs. Pokémon é marca registrada da Nintendo / Creatures Inc. / GAME FREAK inc. Minecraft é marca registrada da Mojang AB.
