# Benchmark: player de vídeo das Salas de Estudos

Rodada 0, 26/11/2026. Referências mundiais, o que se aplica ao Player e o que não (e por quê). Nunca copiar marca: a régua é comportamento e critério de qualidade.

**Honestidade sobre as fontes.** Esta rodada leu as páginas oficiais que a busca devolveu e o código da própria biblioteca (`@livekit/components-core`, em `node_modules`). Onde só havia material secundário (Zoom: páginas de TI de universidades) ou só blog do fornecedor (Whereby), está dito. Nada aqui foi testado em produto de terceiros; é leitura de documentação. Valores numéricos de terceiros podem ter mudado.

## Ponto de partida: o que o Player faz hoje

- Layout vem do `GridLayout` do LiveKit (`room-stage.tsx`). O `globals.css` força `.lk-participant-tile video { width:100%; height:100%; object-fit: cover }`.
- Com 1 pessoa, o `GRID_LAYOUTS` do LiveKit (`components-core`, tabela `{columns:1, rows:1}` primeiro) dá 1 tile que ocupa 100% da área. Medido: a própria imagem ocupa 89,5% da área de vídeo em 1440 x 900. É exatamente a queixa do Matheus. Não é padrão de mercado (ver abaixo); é o comportamento cru do componente, sem decisão de produto por cima.
- Com 2 ou mais: grade uniforme, todos do mesmo tamanho, recorte por `cover`.
- Foco só por pino manual ou compartilhamento de tela. Sem destaque automático por voz (decisão consciente, comentada no código).

## Referências

### 1. Google Meet
Fonte: [Ajuda do Meet, "ver pessoas"](https://support.google.com/meet/answer/9292748), [Layouts dinâmicos e tiles dinâmicos](https://support.google.com/meet/answer/15929512), [Workspace Updates, mar/2025](https://workspaceupdates.googleblog.com/2025/03/dynamic-layouts-for-google-meet.html).
- Layouts: Auto (dinâmico), Tiled (legado), Spotlight, Sidebar. A escolha persiste nas reuniões seguintes. Auto mostra 9 tiles por padrão.
- Sozinho (ou em 1 a 1): a autovisualização vira uma imagem **flutuante pequena no canto inferior direito**; entra na grade quando alguém chega ou quando há apresentação. Dá para arrastar, minimizar e alternar flutuante/grade, e a escolha é lembrada.
- O layout novo usa tiles em retrato e pode recortar; o Tiled (legado) existe porque "recorta menos".
- **Aplica:** autovisualização pequena quando está só; preferência lembrada; layout que muda com número de pessoas e com apresentação. **Não aplica:** a lista de 4 layouts escolhíveis (decisão de produto, e a sala é pequena); tiles dinâmicos por detecção de rosto (custo alto, fornecedor).

### 2. Zoom
Fonte secundária: guias de TI de universidades (ex.: [OU IT Support](https://itsupport.ou.edu/TDClient/34/OKC/KB/Article/3149/Adjusting-Your-Zoom-Video-Layout-During-a-Virtual-Meeting?SIDs=3320)); o artigo oficial tentado devolveu outro assunto (requisitos do Zoom Rooms). Tratar os números como indicativos.
- Galeria até 49 por tela no desktop conforme o hardware (o limite é escolha do usuário), páginas com setas; no celular o limite é bem menor (16 citado).
- **Ocultar autovisualização** por tile ("Hide Self View"), sem afetar o que os outros veem; restaurável no menu Exibição.
- Visão de orador: até 4 oradores ampliados com gente suficiente. Spotlight é ação do anfitrião.
- **Aplica:** poder esconder a si mesmo (fadiga de vídeo) e paginação com limite por dispositivo; foco que o anfitrião define serve à reunião com condução (CS falando). **Não aplica:** 49 por tela (sala do Player tem teto de capacidade bem menor; hoje 4 a 30).

### 3. Gather
Fonte: [Overview of Spatial Audio & Video](https://support.gather.town/hc/en-us/articles/15909782743444), [User Settings](https://support.gather.town/hc/en-us/articles/15909782678292), [Changing Your Video View](https://support.gather.town/hc/en-us/articles/15909774354580). Os resultados não trouxeram a página de spotlight; não afirmo nada sobre ela.
- Vídeo e áudio por proximidade: ficam mais nítidos ao chegar perto, somem ao afastar. A pessoa **sozinha vê o mapa**, não uma câmera gigante de si.
- Há configuração em Audio/Video para **ocultar a própria imagem em todas as vistas** ("Hide My Self-View").
- Guias de universidades relatam lentidão em conversas com mais de 20 pessoas (indicativo, fonte secundária).
- **Aplica:** é o produto-irmão da Vila (a Antessala e o mapa já cumprem o papel de "sozinho = mundo, não espelho"); autovisualização oculta como preferência. **Não aplica:** proximidade espacial dentro do Player (a sala é uma conversa, a proximidade é do mapa).

### 4. Around
Fonte: [TechCrunch, 2020](https://techcrunch.com/2020/03/18/around-video-calling/), [central de ajuda](https://aroundco.freshdesk.com/support/solutions/articles/69000819288-how-to-use-around-for-collaboration). Produto descontinuado como app independente; vale como referência de desenho, não de mercado.
- Rostos pequenos, circulares, flutuantes, feitos para **não tomar a tela** de quem trabalha em outra coisa; enquadramento automático no rosto.
- Autovisualização ocultável por clique direito.
- **Aplica:** o princípio "o vídeo serve à conversa, não domina a tela" e o enquadramento que evita rosto cortado (relevante para o recorte por `cover`). **Não aplica:** janela flutuante sobre outros apps (o Player vive num iframe).

### 5. Whereby
Fonte: blog do fornecedor ([fadiga de vídeo](https://whereby.com/blog/combat-video-fatigue/), [novidades jun/2021](https://whereby.com/blog/product-updates-june-2021/)) e [comparativo do Embedded](https://docs.whereby.com/further-resources/faq-and-troubleshooting/whereby-embedded-feature-comparison). Conteúdo é promocional; os resultados de ajuda oficial de layout não apareceram.
- Grade inteligente que se ajusta ao dispositivo e ao tipo de reunião; **compartilhamento vira destaque automático**; autovisualização pode ser recolhida, com atalho para "espiar".
- Para o SDK embutido, o próprio fornecedor lista "ocultar autovisualização" e a grade dinâmica como recursos, e diz que quem usa o SDK monta grade/spotlight com CSS. Ou seja: **layout decente num player embutido é trabalho de quem embute**, não vem de graça. É o nosso caso.
- **Aplica:** destaque automático ao compartilhar (o Player já faz) e recolher a autovisualização. **Não aplica:** nada de marca ou de fluxo de sala com link.

### 6. Discord (voz, vídeo e Stage)
Fonte: [Stage Channels FAQ](https://support.discord.com/hc/articles/1500005513722), [blog: vídeo e compartilhamento em Stage](https://discord.com/blog/introducing-video-screen-share-text-chat-support-for-stage-channels), pedidos de recurso na comunidade de suporte. Não achei artigo oficial dos layouts grade/foco do canal de voz; os relatos são de usuários.
- Stage separa **oradores** (no topo, até 5 com vídeo, 1 compartilhamento) de **plateia** (lista, muda). Capacidade com vídeo: 50 na base, mais em servidor impulsionado.
- Pedidos recorrentes: tile maior para quem tem vídeo do que para quem não tem; foco e grade com chat aberto.
- **Aplica:** é o modelo certo para a **reunião com condução** (CS falando, muitos ouvindo): oradores em destaque, plateia compacta. Quem está sem câmera não deve ocupar tile do tamanho de quem tem. **Não aplica:** hierarquia de permissões de servidor.

### 7. LiveKit Meet e componentes (referência técnica)
Fonte: [docs de assinatura de mídia (adaptive stream)](https://docs.livekit.io/transport/media/subscribe/), [GridLayout](https://docs.livekit.io/reference/components/react/component/gridlayout/), repositório `livekit-examples/meet` (só descrito por resultados de busca; o código não foi aberto nesta rodada), [discussão da comunidade sobre reuniões grandes](https://community.livekit.io/t/large-meeting-performance-issue-70-participants-with-cameras-on/1702); e o código local `@livekit/components-core` (`GRID_LAYOUTS`).
- `GridLayout` escolhe colunas por quantidade e por **largura mínima do container** (tabela 1x1, 1x2, 2x1, 2x2 a partir de 560 px, 3x3 a partir de 700 px, 4x4 a partir de 960 px, até 5x5). Pagina e mantém a ordem estável (`useVisualStableUpdate`). Não sabe nada de autovisualização: sozinho, 1x1 cheio.
- **`adaptiveStream`**: o cliente pede ao servidor a camada simulcast que cabe no tamanho do elemento e pausa o que está oculto. A documentação diz que escala para sessões muito grandes. **`dynacast`**: o publicador deixa de enviar camadas que ninguém assina. O Meet de referência liga os dois; a comunidade lembra que, com codecs SVC (VP9, AV1), o dynacast só pausa o fluxo inteiro, não camadas.
- O Player hoje **não liga nenhum dos dois** (`grep adaptiveStream|dynacast|simulcast src` volta vazio). Em 8 tiles de ~350 x 360 px, cada assinante recebe a camada máxima de cada publicador. Medido: um fluxo recebido em 1280x720 por tile (ver `medicao-r0`).
- **Aplica:** ligar adaptiveStream e dynacast (não mexe no áudio calibrado); manter o `GridLayout` mas decidir o 1 e o foco por cima. **Não aplica:** SVC/AV1 (decisão de fornecedor e de CPU), gravação, transmissão.

## O que o benchmark responde

| Pergunta | Como os melhores fazem | Player hoje |
|---|---|---|
| Sozinho | Meet: autovisualização flutuante pequena. Gather: o mapa, não a câmera. Opção de ocultar em Zoom, Around, Whereby, Gather | Autovisualização a 89,5% da área, sem opção de recolher |
| 2 pessoas | Meet: 1 grande + a minha pequena (1 a 1). Zoom: 2 lado a lado | 2 colunas iguais; `cover` recorta ~47% de cada imagem em tela larga |
| 3 a 9 | Grade com recorte controlado; página até ~9 (Meet) | Grade 2x2 / 3x3 do LiveKit; recorte por `cover` |
| 10+ | Paginação, só os falantes na primeira página (Meet/Zoom); rede adaptativa | Paginação do LiveKit; sem adaptiveStream |
| Quem fala | Destaque visual e reordenação estável; Discord Stage: oradores no topo | Anel de falante do LiveKit; sem reordenação por voz decidida |
| Compartilhar tela | Vira foco automático (Whereby, Meet, Zoom) | Auto-pino já existe (bom); verificar carrossel e retorno |
| Controles | Barra inferior, nomes acessíveis, "mais" em telas pequenas | 7 botões de 32 a 40 px, nome só em `title` |
| Celular | Layout próprio, alvos de toque ≥ 44 pt (HIG) ou ≥ 24 px (WCAG 2.5.8, AA) | Mesma barra do desktop; chat invisível abaixo de 1024 px |
| Estados vazios | Mensagem curta de que está só e como convidar | Nenhum; a pessoa vê a própria imagem |
| Rede ruim | Qualidade adaptativa, indicador de conexão, retorno automático | Indicador de conexão do tile existe; aviso de reconexão só no cabeçalho, oculto em iframe |
| Entrada | Pré-visualização com dispositivos e medidor | Preview com câmera e seletor; sem medidor (decisão de UI, ficou com o Matheus na rodada anterior) |
| Saída | Imediata, sem confirmação, sem prender a pessoa | Imediata (rodada anterior) |

## Fora de escopo declarado
Gravação, legendas ao vivo, reações, levantar a mão, planos de fundo virtuais: cada um é produto novo e, em parte, fornecedor ou custo recorrente. O contrato social do Player ("este encontro não é gravado") os desencoraja.

## Adendo (rodada 1, P1b): tamanho da própria imagem sozinho e em dupla

Pergunta do Matheus: o 3% da janelinha é o padrão dos outros players? Busca refeita, só em páginas de ajuda e guias; nenhuma fonte dá tamanho em pixels.

- **Meet.** A Ajuda do Meet ([ver pessoas](https://support.google.com/meet/answer/9292748)) diz que, numa reunião de **2 pessoas**, a própria imagem aparece como **janela flutuante no canto inferior direito**, que se arrasta e se minimiza; com a terceira pessoa ou uma apresentação ela entra na grade. A preferência é lembrada nas reuniões seguintes. **Sozinho**: a ajuda não descreve. A correção importa: o benchmark da rodada 0 escreveu "sozinho (ou em 1 a 1)", e a fonte só sustenta o caso de 2 pessoas.
- **Zoom.** Guia de universidade ([UNCA](https://kb.unca.edu/kb/zoom-video-display-layouts), secundário): com você e mais uma pessoa, a sua imagem fica menor no topo e a da outra abaixo. **Sozinho**: sem fonte; o guia só cita o botão de tela cheia "se você está sozinho", o que sugere que a imagem própria ocupa a janela. Há "ocultar autovisualização" (já citado acima).
- **Gather.** Sozinho vê o mapa; há opção de ocultar a própria imagem (fontes acima). Nada sobre tamanho.
- **Conclusão.** Nenhuma fonte confirma imagem pequena para quem está sozinho; o que está documentado é flutuante pequena **a dois** (Meet). Para sozinho, minha impressão de uso (não verificada em fonte) é que Meet e Zoom mostram a própria imagem grande, porque não há mais nada para mostrar. Por isso a decisão passou a ser: sozinho, cartão médio (480 px) com a espera ao lado; a dois ou mais, flutuante de 320 px (140 px em 390). Os pixels exatos são escolha do Player, não cópia de terceiro.
