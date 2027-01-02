# CobbleDex

Pokédex, builds, times e calculadoras para **Cobblemon**, para os jogos oficiais da 3ª à 9ª geração e para hack ROMs. Funciona no navegador, como PWA sem internet, e como programa de PC que lê a tela do jogo.

Site: https://cobbledex-weld.vercel.app

## O que faz

- **Pokédex**: 1.025 Pokémon e suas formas, com fraquezas, golpes, habilidades, evolução, onde nasce, drops, montaria e chance de captura.
- **Builds**: sets dos times do Pokémon Showdown, filtrados pelo que o Cobblemon ensina. Quem não tem set competitivo recebe um montado a partir dos golpes que aprende.
- **Box e Time**: marque os Pokémon que você tem e o app simula duelos contra 30 ameaças comuns para montar o melhor time só com eles. Importa e exporta no formato do Showdown.
- **Como o time joga**: explica por que cada Pokémon está ali, quais habilidades, golpes e itens se combinam, a fraqueza comum e o que falta.
- **Plano de jogo**: mostra quem carrega o time e calcula, contra 30 ameaças, quanto cada ajuda soma (campo, Speed, boost e barreiras), a ordem de jogada, quem ainda para o carregador e quem do time responde.
- **Hypercarry**: escolha quem vai carregar, ou deixe o app escolher, e o time é montado em volta: quem liga o campo, quem levanta as barreiras e quem cobre o resto.
- **Formatos de liga**: escolha Ubers, OU, UU, RU, NU, PU, ZU, LC ou National Dex em Box e Time. O app monta o time com quem é usado de verdade naquele formato, mede contra as 30 ameaças dele e avisa o que não pode: Pokémon, golpe, item ou habilidade. As regras seguem o Pokémon Showdown; a liga do seu servidor pode mudar alguma coisa.
- **Monotype**: escolha o tipo em Box e Time e o app sugere, completa e confere o time dentro da regra.
- **Vários jogos**: troque em "Jogando". Mudam os Pokémon, golpes, itens, tabela de tipos e sets. Cada jogo tem sua Box e seus times.
- **Calculadoras**: dano (`@smogon/calc`), status e IVs, captura (fórmula e bolas copiadas do código do Cobblemon) e tipos.
- **Itens**: para que serve cada item de batalha, Mega Stones e quem dropa o quê.
- **Assistente**: entende perguntas em português, como "monta um time com minha box" ou "onde acho Larvitar?".

Nomes de golpes, habilidades, itens e tipos aparecem em inglês, com explicação em português. Dá para trocar em Ajustes.

## App de PC (Windows)

Baixe em [Releases](https://github.com/zardzeprime/cobbledex/releases/latest).

| Tecla | O que faz |
| --- | --- |
| `F6` | Liga a Pokédex de campo: mire num Pokémon selvagem e veja se vale a pena pegar |
| `F9` | Lê a tela: batalha, PC, resumo do Pokémon ou o time na lateral |
| `F8` | Troca de Pokémon ou de forma no painel, sem precisar do mouse |
| `F7` | Guarda na Box o que foi lido |
| `F10` | Mostra ou esconde o painel por cima do jogo |

O painel muda conforme a tela aberta no Cobblemon:

- **Batalha**: fraquezas do adversário e quem usar. A forma regional é reconhecida pela cor do retrato; quando não dá para ter certeza, ele pergunta.
- **PC ou resumo**: nível, forma, natureza, habilidade e golpes do Pokémon selecionado, se ele já está no seu time ou na Box, e o que trocar para chegar na build sugerida.
- **Pokémon na mira**: nota competitiva de S a D (pelo que ele vira evoluindo), papel, quantas ameaças comuns ele vence, o que acrescenta ao seu time e o que conferir depois de capturar. IV, natureza e habilidade de um selvagem não são enviados pelo servidor ao seu PC, então nem um mod de cliente mostraria.
- **Andando pelo mundo**: os 6 do time na lateral, com um botão para guardar todos.
- **Sábio**: comenta em voz alta batalhas, encontros, capturas e lendários, com dicas calculadas, texto da Pokédex e piadas. Liga em Ajustes, sem IA, internet ou custo. Na batalha, compara o seu Pokémon (à esquerda) com o do adversário (à direita) e diz quem leva vantagem. Acompanha a vida dos dois, para de falar quando a luta acaba e explica os itens que você ganha. Aprende o retrato de quem já viu e os apelidos do seu PC, para reconhecer sem depender do nome. `F4` conta o relatório da sessão.
- **Golpes da batalha**: com o menu de golpes aberto, o app lê os quatro na tela, mostra quanto cada um tira do adversário e o Sábio diz qual usar e qual não faz efeito. Golpe bloqueado ou sem PP fica de fora.
- **Discussão de builds**: ao mudar um golpe, item ou Pokémon do time, o Sábio mostra o que melhora e o que piora contra 30 ameaças comuns, diz se o golpe cabe melhor em outra vaga e quem ajudaria dois do time ao mesmo tempo. No assistente dá para perguntar, por exemplo, "e se eu usar Luster Purge no Latios?".
- **Voz do Sábio**: a do Windows ou a Alex, mais natural. A Alex é baixada uma vez pelos Ajustes (350 MB), roda no próprio PC e usa cerca de 525 MB de memória enquanto fala.

Os outros Pokémon da grade do PC não têm nome na tela, então é preciso selecionar cada um. Pacotes de textura que redesenham essas telas impedem o reconhecimento delas; a batalha continua funcionando pelo texto.

- **Não é mod.** Só olha a imagem da tela, como um print, e, com o Sábio ligado, lê o registro do Minecraft (`latest.log`), ignorando a conversa dos jogadores. Não abre nem altera o Minecraft, e a imagem não sai do PC.
- **Use o jogo em janela maximizada ou sem borda.** Em tela cheia exclusiva o painel não aparece por cima.
- **Gasta pouco parado.** Sem o modo "Ler sozinho", ele só trabalha quando você aperta F9. O leitor sai da memória após 45 s, e fechar a janela deixa só o ícone perto do relógio.
- **Outros jogos**: em emulador ou placa de captura, o F9 varre a tela toda atrás do nome e do nível. Não reconhece Pokémon com apelido.
- O instalador não tem assinatura digital, então o Windows avisa que o editor é desconhecido.
- Confira se o seu servidor permite ferramentas de consulta durante batalhas contra outros jogadores.

### O que é a "IA"

O assistente é um sistema especialista: regras, dados do jogo e simulação de batalha, rodando localmente. Por isso responde na hora e não inventa. A leitura da tela usa o Tesseract, um reconhecedor de texto por rede neural, também local.

Para conversa livre, ligue em Ajustes um modelo do [Ollama](https://ollama.com) instalado no seu PC. É opcional e usa bem mais memória.

## Desenvolvimento

Requer Node 22.12 ou mais novo.

```bash
npm install
npm run dev        # site
npm run desktop    # app de PC
npm test
npm run dist:win   # gera os .exe em release/
```

O workflow `.github/workflows/desktop.yml` testa e gera os `.exe` no Windows a cada push. Na `main`, publica em Releases a versão do `package.json` que ainda não existir: suba a versão para lançar outra.

### Onde fica cada coisa

- `src/brain/`: builds, duelos, montagem de time, assistente e interpretação da tela. Sem interface, coberto por `tests/`.
- `src/views/`: as telas.
- `desktop/`: janelas, atalhos, captura e OCR do app de PC.
- `public/data/`: dados gerados.

### Atualizar os dados

Nesta ordem, porque cada passo usa o anterior:

```bash
npm run build:data
node scripts/build-extras.mjs <pasta random-battles do pokemon-showdown> <pasta com en_us.json e pt_br.json do Cobblemon>
node scripts/build-games.mjs <pasta do pacote npm pokemon-showdown>
npm run build:sprites
```

## Créditos

[Cobblemon](https://cobblemon.com), [Cobbleverse (Lumyverse)](https://www.lumyverse.com/cobbleverse/), [Pokémon Showdown](https://pokemonshowdown.com), [PokéAPI](https://pokeapi.co) e [Tesseract.js](https://github.com/naptha/tesseract.js). Voz Alex: [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), com [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) e [eSpeak NG](https://github.com/espeak-ng/espeak-ng).

Projeto de fã, sem ligação com Nintendo, Creatures, GAME FREAK, Mojang ou Cobblemon.

### Atualização

A partir da 4.4.1, o app instalado avisa quando sai versão nova e se atualiza com um clique em **Atualizar agora**. Time, Box e ajustes ficam guardados. A versão portátil abre a página de download.
