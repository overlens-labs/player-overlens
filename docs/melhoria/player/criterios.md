# Critérios: player de vídeo das Salas de Estudos

Status: em vigor (2026-11-27); D1 decidida pelo Matheus em 27/11 (LAY-01 com régua nova); D2 e D3 com veto aberto
Refutação da rodada 0 aplicada em 27/11/2026 (ver `refutacao-r0.md`). Lições em `caderno.md`.
Escopo: o Player (`player-overlens`, branch `melhoria/player-r1` a partir de `melhoria/entrada-saida-sala`, não publicado). Consumidor: iframe nas Salas da area-secreta (`area-secreta-vila/src/components/study-group/player-embed.tsx`) e uso solo em `/s/[sessionId]`.
Evidência de base: `medicao-r0/medicao.json` e `medicao-r0/capturas/` (harness `scripts/harness/medir-player.mjs`), `benchmark.md`, código com `arquivo:linha`.

## Lentes (troca registrada)

A skill `/melhoria` parte de lentes de busca. Para um player de vídeo, as três primeiras (Encontrabilidade, Relevância, Tolerância), Velocidade, Experiência/UX e Fundação para IA saem; ficam Marca e voz e Acesso e segurança, e entram:

| Lente | Pergunta |
|---|---|
| Layout e foco | O tamanho e a posição de cada pessoa servem à conversa para 1, 2, 3 a 4, 5 a 9 e 10+, e a tela compartilhada e quem fala ganham destaque sem ping-pong? |
| Entrada e saída | Da pré-visualização até a chamada e de volta ao mundo, a pessoa sabe o que está acontecendo, rápido, e nunca fica presa? |
| Controles e estados | O que está reconectando ou acabando está sempre visível, inclusive dentro do iframe, e a chamada volta sozinha? |
| Qualidade de mídia e rede | Cada pessoa recebe o vídeo do tamanho que mostra? |
| Celular e acessibilidade | Funciona em 390 px em pé, com toque e teclado, com nomes e estados acessíveis? |
| Marca e voz | Preto como base, acentos em microdose, Inter e Outfit, registro funcional, zero travessão em texto visível? |
| Acesso e segurança | Token, presença, iframe: quem entra em qual sala, e o que vaza em URL ou log? |
| Robustez | Aba oculta, heartbeat, Safari e presença coerentes com a realidade? |

Fonte da verdade: `CLAUDE.md` da raiz (marca), `docs/melhoria/entrada-saida-2026-11-26.md` (contrato postMessage), `area-secreta-vila/src/lib/access-tier.ts` (tiers), cuidados passados pela sessão do Player (abaixo).

## Travas desta área (valem para qualquer executor)

- Auth em iframe: `#at=&rt=` no hash, `_bearerCache` + `sessionStorage`, Bearer nas APIs. **Nunca navegar o iframe para fora**; avisar com `player:leave`.
- `POST /token` = entrar na sala (`joinRoom` atômico). Troca de sala **não** chama `/leave`. Aba oculta **não** é saída. Heartbeat de 30 s.
- `roomOptions` de áudio (mono, 16 kHz, speech, AEC, DTX, RED) foram calibradas contra eco: **não mexer sem teste**. Mudanças de vídeo (adaptiveStream, dynacast, layout) não tocam `audioCaptureDefaults` nem `publishDefaults.audioPreset`.
- O nome da sala dentro do iframe é do host (`player-embed.tsx:153`); o Player esconde o próprio cabeçalho em iframe de propósito. Não duplicar.
- Gancho de teste no código do produto (ex.: expor a `Room` para o harness chamar `simulateScenario`) só atrás de flag que não existe em produção (`NODE_ENV !== 'production'` ou variável própria), e o executor diz onde ficou.
- `env.ts` exige todas as variáveis. Não commitar `env.local`.
- Sem testes automatizados; `eslint` quebrado na `main`. A verificação é `npx tsc --noEmit`, `next build` e o harness.
- Nada de push, merge ou deploy sem o Matheus.

## Decisões padrão (adotadas para não travar a rodada; veto do Matheus aberto)

**D1. Sozinho e a dois (vale para LAY-01). Decidida pelo Matheus em 27/11/2026** (achou 3% "radical" e aprovou o meio-termo; substitui os 240 px / 112 px / 8% da versão anterior). **Sozinho:** a própria imagem é um **cartão de ~480 px de largura em 1440 (12 a 15% da área de vídeo)** e de **~35% da altura da área de vídeo em 390**, acima do estado de espera. **Com 2 ou mais:** janela **flutuante** no canto inferior direito, **~320 px de largura em 1440 e ~140 px em 390**. Nos dois casos **recolhível** a um botão (preferência lembrada no dispositivo, leitura e escrita em `try/catch`, padrão "aberta" se o armazenamento falhar). Sozinho, a área principal mostra um **estado de espera útil**: frase curta de que a sala está pronta e só você está nela, o prompt-âncora em destaque e quais outras salas têm gente agora (dado que o Player já busca em `/counts`). "Próximo encontro" entra só se houver fonte barata (o Player não tem a agenda hoje; não conta para a nota). Com 2 pessoas, a outra ocupa a área e você segue flutuante; a partir de 3, a autovisualização entra na grade. Câmera desligada: a janela flutuante mostra a inicial ou a silhueta pequena, nunca um tile cheio.

**D2. Celular em pé (vale para CEL-01 e LAY-02 em 390).** Uma coluna de tiles 16:9 (recorte controlado), até 3 outras pessoas por tela com **rolagem vertical** em vez de setas de página, autovisualização flutuante pequena (D1). Barra com 4 alvos principais de pelo menos 44 x 44 px (microfone, câmera, chat, Sair) e o resto (compartilhar, Códice, ajustes) num botão "Mais". Chat como folha que cobre a área de vídeo, com fechar ao alcance do polegar. Compartilhar tela continua sumindo onde não há `getDisplayMedia`.

**D3. Convidado do evento e tier só conteúdo (vale para SEG-01).** O Player espelha a regra da area-secreta: só entra nas Salas quem é da comunidade, `isCommunityTier(tier)` (`area-secreta-vila/src/lib/access-tier.ts:20-22`), ou seja, **nega token a `evento*` e a `conteudo`**. Hoje a area-secreta já não deixa nenhum dos dois chegar a `/salas-de-estudos` (o middleware confina `evento*` a perfil, notificações e área do evento, `middleware.ts:138`, e `conteudo` às rotas de conteúdo, `middleware.ts:126`), mas o Player aceita os dois porque só olha `status` (`token/route.ts:26-37`). Recusa com 403 e motivo próprio (`reason: 'tier'`) e mensagem no registro funcional.

**Fora das decisões padrão (pauta do Matheus, não é critério):** encolher quem está com a câmera desligada. O benchmark (Discord) sugere, mas o contrato do preview ("pode ligar sua câmera quando sentir que é hora") faz da câmera desligada um estado legítimo; dar a ela um tile menor é uma decisão sobre o contrato social, não de layout.

## Jornadas reais (nenhum critério vence uma jornada)

**J1. Entrar sozinho e esperar alguém.** Quem chega primeiro ou fica só (a Vila e a Antessala levam muita gente a uma sala vazia). Precisa: ver que a sala está pronta, ter o prompt-âncora à vista, não ser engolido pela própria imagem. Hoje: a própria imagem ocupa 89,5% da área de vídeo em 1440 (1408 x 736 px) e 81% em 390; não há mensagem de que está só (`room-stage.tsx:203`, `globals.css:99-104`). É a queixa original. Critério: LAY-01.

**J2. Entrar numa sala com 2, 5, 10 pessoas.** Precisa: rostos reconhecíveis, nada cortado, ordem estável, quem fala identificável. Hoje: com 2, as duas imagens recebem 700 x 736 px em 1440 e o `cover` corta 46,5% de cada. Com 4 e 8 pessoas a grade funciona em 1440 (recorte 7 a 8%). Em 390 só 2 tiles aparecem por página, com "1 of 2" em inglês sobreposto ao tile (captura `standalone-390-n4.png`). Sem teste com 10+ (o harness vai a 8). Critérios: LAY-01 (N=2), LAY-02, LAY-03, MID-01.

**J3. Câmera desligada vs ligada.** Precisa: a pessoa saber o próprio estado sem depender de cor; a própria silhueta não tomar a tela. Hoje: com a própria câmera desligada e sozinho, a silhueta ocupa 89,5% (captura `standalone-camoff-1440-n1.png`); o estado do botão é só cor (`controls.tsx:196-209`, sem `aria-pressed`). O contrato do preview faz da câmera desligada o caso comum. Critérios: LAY-01, CEL-02.

**J4. Compartilhar tela.** Quem compartilha: ver o que está compartilhando, saber quando parou. Quem assiste: tela em destaque com os rostos num carrossel. Hoje: auto-pino do compartilhamento existe (`room-stage.tsx:127-145`) e `Monitor` só aparece onde há `getDisplayMedia` (some no iOS). Não medido. Critério: LAY-04.

**J5. Celular em pé (390).** Precisa: ver quem fala, alcançar mic, câmera e Sair com o polegar, abrir o chat. Hoje: 7 botões, todos com menor lado abaixo de 44 px (menor 32); o painel de chat é `hidden lg:flex` (`room-stage.tsx:220`), então **tocar em Chat não mostra nada abaixo de 1024 px** (medido: `painelVisivel: false` em 390); o selo de não lidas nunca sobe (`setChatUnread` só zera, `room-stage.tsx:156-158`). Critérios: CEL-01, CEL-02.

**J6. Safari e iOS.** Precisa: entrar sem câmera se a permissão falhar, não perder a sessão com `sessionStorage` bloqueado em iframe (ITP), `getUserMedia` com gesto direto. Hoje: tratado no código, não medido. Critério: ROB-01.

**J7. Sair, voltar e trocar de sala pelo mundo.** Precisa: Sair imediato, sem prender; voltar ao mapa; trocar de sala sem tela preta e sem presença fantasma. Hoje: `player:leave` chega ao host 72 a 75 ms depois do clique, `/leave` chamado uma vez (embed 1440 e 390). O `/leave` do descarregamento manda o JWT na URL (`?at=`, `room-stage.tsx:304`) e dispara duas vezes (`pagehide` e `beforeunload`, `room-stage.tsx:308-309`). Critérios: ES-02, SEG-02, ROB-01.

**J8. Alguém com conexão ruim.** Precisa: saber que a conexão caiu; voltar sozinho. Hoje: o aviso "A conexão caiu. Tentando de novo…" vive dentro do cabeçalho, que não é renderizado em iframe (`room-stage.tsx:166-180`): no uso real nas Salas a pessoa não vê o aviso. Sem `adaptiveStream` nem `dynacast`: em 390 com N=4, 3 fluxos 1280x720 para tiles de 358 px de largura (2,1 Mbps). Critérios: CTL-01, MID-01.

**J9. Reunião com condução (CS falando, muitos ouvindo).** Precisa: quem conduz em destaque, plateia compacta. Hoje: grade uniforme, foco só por pino manual ou compartilhamento. Papel de condutor é produto novo (teto abaixo). Critérios: LAY-03, LAY-04, MID-01.

## Critérios (14)

Convenção de nota: 10 = atende com folga e medido; 5 ou menos = falha que o Matheus notaria ou que quebra uma jornada. Nota sem evidência é zero. "Base r0" é a linha de base, já corrigida pela refutação.

Fontes de vídeo do harness são 16:9 (câmera falsa do Chromium). Celular real em pé publica 9:16; o recorte com essas fontes não é medido nesta área (ver caderno).

### Layout e foco

**PLAYER-LAY-01. Sozinho e a dois, a própria imagem tem o tamanho da decisão D1 e a espera é útil.** Régua de 27/11/2026 (decisão do Matheus, ver `revisao-r1.md`): com N=1, cartão de ~480 px de largura em 1440 ocupando 12 a 15% da área de vídeo, e ~35% da altura da área de vídeo em 390 (tolerância de 3 pontos percentuais); com N=2, janela flutuante de ~320 px em 1440 e ~140 px em 390 (tolerância de 10%); recolhe a um botão e a escolha volta depois de recarregar; com N=1 há a mensagem de espera, o prompt-âncora e as outras salas com gente; com N=3 a autovisualização entra na grade em 1440 (em 390 segue flutuante, D2). Versão anterior (240 px, 112 px, 8%) aposentada.
- Como medir: harness `--ns=1,2,3 --vps=1440,390 --modos=standalone,standalone-camoff,embed` (embed só depois do conserto do host com viewport, ver caderno); ler `autoVisualizacao.w` e `pctDaAreaDeVideo`; na captura `*-n1.png`, a mensagem e a lista de salas; clicar recolher, recarregar, conferir que voltou recolhida.
- 10: todas as faixas nas duas câmeras e nos dois viewports, mensagem e salas presentes, recolher persiste depois de recarregar, N=3 em grade. 5 ou menos: `pctDaAreaDeVideo` ≥ 0,5 com N=1, ou a própria imagem cobrindo a pessoa com quem se fala com N=2.
- Base r0: 0,895 em 1440, 0,81 em 390 (N=1); 0,445 com N=2 em 1440; sem mensagem, sem recolher. **Nota 1.**

**PLAYER-LAY-02. Recorte controlado e tile legível da grade (N ≥ 3).** Com N de 3 a 8, nenhum tile de câmera perde mais de 15% da imagem por `object-fit: cover` (média ≤ 10%), nenhum tile tem largura abaixo de 160 px ou altura abaixo de 90 px, e a soma da área dos tiles cobre pelo menos 60% da área de vídeo (impede passar trocando por `contain` com faixas pretas ou encolhendo tudo). Em 390, vale a coluna 16:9 de D2.
- Como medir: harness `--ns=3,4,8 --vps=1440,390`; ler `cropMedio`, o pior `crop` por tile, `w` e `h` do menor tile (hoje o harness grava só a área em `menorTile`: passar a gravar `w` e `h`) e a soma das áreas sobre `main`. Abrir as capturas.
- 10: média ≤ 0,10, pior ≤ 0,15, menor tile ≥ 160 x 90, cobertura ≥ 0,6, em todos os passos e viewports. 5 ou menos: algum passo com `cropMedio` ≥ 0,35.
- Base r0: 1440 N=4 0,076, N=8 0,08 (bom); 390 N=4 e N=8 0,39 com só 2 tiles por página. **Nota 3.**

**PLAYER-LAY-03. Quem fala aparece e a ordem não pula.** O falante ativo tem indicação visível que não depende só de cor do vídeo (contorno com contraste ≥ 3:1 contra o fundo ao redor do tile, `zinc-900`/preto), e, quando há mais pessoas do que cabem à vista, quem fala entra na parte visível; a ordem não muda mais de 2 vezes em 10 s num trecho de fala alternada entre 2 pessoas.
- Como medir: harness com um arquivo de fala por helper, intercalado com silêncio (hoje todos falam o mesmo arquivo ao mesmo tempo, `falando` = N, o que não prova nada); amostrar a ordem dos tiles a cada 500 ms por 30 s; ler a cor computada do contorno do tile falante e calcular o contraste. Cenário de "não cabe": 390 com N=4 (ou 1440 com N ≥ 10, se a máquina aguentar).
- 10: contorno ≥ 3:1, ≤ 2 reordenações por 10 s, falante sempre à vista. 5 ou menos: sem indicação visível ou tiles trocando de lugar a cada fala.
- Base r0: não medido (a detecção existe, a prova não). **Nota 0 até medir.**

**PLAYER-LAY-04. Compartilhamento de tela vira foco e volta.** Quando alguém compartilha, a tela ocupa pelo menos 70% da largura da área de vídeo em 1440 e as pessoas ficam num carrossel visível; ao parar, volta à grade em ≤ 1 s sem tile fantasma; quem compartilha vê que está compartilhando. Em 390, a tela ocupa a largura.
- Como medir: um helper publica uma faixa de canvas com `source: ScreenShare` pelo `livekit-client` (não depende de `getDisplayMedia`, que o Chromium sem tela não entrega); ler `modoLayout === 'foco'`, a largura do tile de foco, e o retorno depois de despublicar. O aviso de quem compartilha se confere com `getDisplayMedia` falso (`--auto-select-desktop-capture-source`) ou manualmente.
- 10: os quatro pontos medidos nos dois viewports. 5 ou menos: a tela divide a grade em partes iguais ou o retorno deixa tile fantasma.
- Base r0: não medido (o código tem o auto-pino, `room-stage.tsx:127-145`). **Nota 0 até medir.**

### Entrada e saída

**PLAYER-ES-01. A entrada é rápida e diz o que acontece.** Da página até o preview utilizável em ≤ 2 s; do clique em Entrar até o primeiro tile em ≤ 3 s; estados "Entrando…" e de erro no registro funcional, sem número de status nem texto técnico; nome real da sala no preview desde o primeiro quadro.
- Como medir: harness contra `next build && next start` (o `next dev` compila sob demanda e infla o tempo), 5 execuções, p95 de `previewMsLoad` e `msCliqueAteTile`. Erros: forçar 401, 403, 404, 409 `full`, 409 `not_yet_open`, 410 e 500 no mock e ler o texto na captura.
- 10: p95 dentro dos limites, nome real, nenhuma mensagem com status ou texto do servidor. 5 ou menos: > 6 s ou "Algo deu errado. (500: ...)".
- Base r0 (dev, uma execução, não vale como p95): preview 3,2 a 3,7 s com câmera (1,6 s sem), clique até tile 0,8 s. O erro genérico mostra status e o texto do servidor (`room-page-client.tsx:153`). **Nota 4.**

**PLAYER-ES-02. Sair é imediato e coerente com o host.** Em iframe, `player:leave` chega ao host em ≤ 300 ms após o clique, `/leave` é chamado uma vez por saída, o heartbeat para, e Voltar do preview e da tela de erro também avisam o host. A troca de sala continua sem `/leave`.
- Como medir: `--modos=embed`; ler `mensagensDoHost`, `leaveChamado` e heartbeats depois da saída; repetir saindo do preview e da tela de erro (mock 500).
- 10: ≤ 300 ms, um `/leave`, heartbeat zerado, nos três caminhos e nos dois viewports. 5 ou menos: o host nunca recebe `player:leave` em algum caminho.
- Base r0: +75 ms (1440) e +72 ms (390), `leaveChamado` = 1. Caminhos de preview e erro não medidos. **Nota 8.**
- Fora do alcance do harness (mock): "nenhuma presença reaparece nos 60 s seguintes" só se prova com sessão de teste real (ver Dados e riscos).

### Controles e estados

**PLAYER-CTL-01. Queda de conexão é avisada dentro do iframe e a chamada volta sozinha.** Quando a conexão cai, um aviso em região `role="status"` aparece em ≤ 2 s também no modo embed; a chamada volta sem ação da pessoa em ≤ 10 s e o aviso some; se a sessão tem fim agendado dentro da chamada, o aviso de fim (`copy.inCall.ending5min`/`endingGrace`) aparece. (A sessão real de hoje dura 525.600 minutos; o aviso de fim só se mede com sessão de duração curta no mock.)
- Como medir: harness chama `room.simulateScenario('full-reconnect')` e `('resume-reconnect')` (API do `livekit-client`, `Room.d.ts`), exposta por gancho só fora de produção (ver Travas); ler `reconectandoVisivel` em embed, o tempo até o aviso e até os tiles voltarem. Fim: mock com `scheduled_at` e `duration_minutes` que terminam em 6 min. O `setOffline` do Chromium não derruba o WebRTC e não serve.
- 10: aviso ≤ 2 s em embed e standalone, volta ≤ 10 s nos dois cenários, aviso de fim presente quando aplicável. 5 ou menos: reconexão invisível no uso real ou não volta sozinha.
- Base r0: o aviso está só no cabeçalho, que não existe em iframe (`room-stage.tsx:166-180`); `ending5min` e `endingGrace` sem uso fora de `copy.ts:56-57`; volta não medida. **Nota 2.**

### Qualidade de mídia e rede

**PLAYER-MID-01. Cada pessoa recebe o vídeo do tamanho que mostra.** `adaptiveStream` e `dynacast` ligados; nenhum fluxo recebido tem mais de 1,5 vez a largura (em pixels de dispositivo) do tile em que aparece, e tile fora da tela não recebe vídeo; o áudio fica como está.
- Como medir: harness lê `stats.resolucoes` por faixa e associa à largura do tile (hoje a lista não diz de quem é cada fluxo: gravar `trackSid` e largura do tile); para tiles fora da vista, delta de `bytesReceived` em 5 s ≈ 0. Medir com N=4 em 1440 e 390, onde os publicadores chegaram a 720p (com N=8 o harness fica sem CPU e os publicadores caem sozinhos, o que passaria pelo motivo errado). `git diff` do commit base em `audioCaptureDefaults` e `publishDefaults.audioPreset` vazio.
- 10: razão ≤ 1,5 em todos os fluxos, zero bytes de tile oculto, áudio inalterado. 5 ou menos: 720p para tile de ~350 px ou vídeo de tile oculto.
- Base r0: sem as opções (`grep -rn "adaptiveStream\|dynacast" src` vazio). 1440 N=4: dois fluxos 1280x720 para tiles de 700 px (razão 1,8); 390 N=4: três fluxos 1280x720 para tiles de 358 px (razão 3,6), 2,1 Mbps; 390 N=8: 7 fluxos com 2 tiles à vista. **Nota 3.**

### Celular e acessibilidade

**PLAYER-CEL-01. O celular em pé funciona de ponta a ponta (D2).** Em 390 x 844: sem rolagem horizontal; os 4 alvos principais com pelo menos 44 x 44 px e nenhum alvo abaixo de 24 x 24 (WCAG 2.5.8); chat abre como folha, se lê e fecha; com N=4, as 3 outras pessoas à vista ou por rolagem vertical, sem texto em inglês na interface.
- Como medir: harness `--vps=390`; ler o menor lado dos 4 alvos principais e de todos, `transbordaHorizontal`, `rolagemHorizontal`, `chat.painelVisivel` após tocar em Chat, `tiles` com N=4 e N=8; procurar `/\bof\b/` no texto visível; capturas.
- 10: tudo acima. 5 ou menos: chat invisível ou alvo principal abaixo de 32 px.
- Base r0: 7 de 7 alvos abaixo de 44 (menor 32); sem transbordo; `chat.painelVisivel` = false (`room-stage.tsx:220`); 2 tiles por página; "1 of 2". **Nota 3.**

**PLAYER-CEL-02. Todo controle tem nome e estado acessíveis, e opera sem mouse.** Todo botão da chamada e do preview tem nome acessível computado pelo navegador (vale `aria-label` ou texto; `title` sozinho não conta, porque não aparece no toque nem em todo leitor), os alternáveis (mic, câmera, chat, compartilhar) expõem o estado com `aria-pressed` ou rótulo que muda, há foco visível, Tab alcança Sair em ≤ 12 pressões, e o axe não acha violação `serious` ou `critical`.
- Como medir: `page.accessibility.snapshot()` ou `getByRole('button')` do Playwright para nome e `pressed`; axe injetado do `node_modules` (`axe-core` como dependência de desenvolvimento, sem custo recorrente); contar Tab até Sair. Corrigir no harness: `semNomeAcessivel` hoje ignora `title` e não é o nome computado.
- 10: todos com nome sem depender de `title`, estado exposto, axe limpo, Tab ≤ 12, nos dois viewports. 5 ou menos: estado de mic/câmera só por cor.
- Base r0: 6 de 7 botões com nome só por `title` (`controls.tsx:200`, `settings-menu.tsx:187`; Sair tem texto visível); estado só por cor (`controls.tsx:183-209`, sem `aria-pressed`); axe e Tab não rodados. **Nota 3.**

### Marca e voz

**PLAYER-MARCA-01. Preto base, registro funcional, zero travessão.** Fundo da página `#000000` (token, não `#09090b`), acentos âmbar/verde/vermelho só em estado e foco, Inter no corpo e Outfit em caixa alta nos títulos, nenhum travessão ou emoji em texto visível (inclui opções de `<select>`, `title` da aba e `aria-label`), termos proibidos do Universo Verbal fora.
- Como medir: harness lê `fundoBody`, `fonteBody`, `travessaoVisivel`; `grep -rnE "—|–|⛔" src` filtrando comentários; ler `layout.tsx` (metadata) e `copy.ts`.
- 10: `fundoBody = rgb(0, 0, 0)`, zero travessão ou emoji visível. 5 ou menos: fundo zinc-950 ou travessão em texto visível.
- Base r0: `fundoBody = rgb(9, 9, 11)` (`globals.css:4`); travessão nas opções do Krisp (`settings-menu.tsx:269-271`) e no título da aba (`layout.tsx:22`); emoji e travessão no rail (`sala-rail.tsx:67`, hoje não renderizado). **Nota 4.**

### Acesso e segurança

**PLAYER-SEG-01. Entra em cada sala quem pode, e só ela (D3).** O endpoint de token aplica a matriz: status com acesso (`ativo`, `inadimplente`, `carencia`), tier da comunidade (`isCommunityTier`: nega `evento*` e `conteudo`), sessão no modo `player`, janela de tempo e capacidade. Cada recusa tem código, `reason` e mensagem própria; nada depende só do cliente.
- Como medir: ler `token/route.ts` contra a matriz; testar com sessão real de cada perfil (RLS de verdade, sem service_role) contra uma sessão de teste. Contas `mundo-teste-N` são `equipe`/`completo`; para `evento*` e `conteudo` é preciso membro de teste com esses tiers, criado com autorização do Matheus.
- 10: matriz inteira coberta por teste com sessão, incluindo tier barrado e sala cheia. 5 ou menos: perfil sem direito recebe token.
- Base r0: checa status, modo, janela e capacidade; `grep -rn "access_tier\|member_type" src` vazio, então convidado do evento ou membro só conteúdo com status `ativo` recebe token se abrir a URL do Player (os cookies são compartilhados entre os subdomínios). **Nota 4.**

**PLAYER-SEG-02. Credencial não aparece em URL, log nem hash.** O JWT do mentorado nunca vai em query string, o hash é limpo após a leitura, o token LiveKit vive o mínimo, e nenhuma resposta de erro devolve texto interno do banco.
- Como medir: harness lê `urlsComToken` e `hashLimpoNoIframe`; `grep -rn "?at=" src`; ler `expiresIn`/`ttl`; provocar 500 no endpoint real de teste (não no mock, que devolve o que o harness manda) e ler o corpo.
- 10: `urlsComToken` vazio, hash limpo, erros sem texto interno. 5 ou menos: JWT em URL.
- Base r0: `urlsComToken` ≥ 1 em todos os cenários (`room-stage.tsx:304`, `sendBeacon` não aceita header; fica no log de acesso da Vercel); hash limpo; TTL 120 s. **Nota 5** (a regra do próprio critério põe JWT em URL em 5 ou menos; a nota 6 do rascunho estava inflada).

### Robustez

**PLAYER-ROB-01. Presença e aba coerentes com a realidade, em Chromium e em Safari.** Aba oculta não chama `/leave`; o intervalo entre heartbeats é 30 s ± 3 s enquanto na sala; descarregar a página manda uma saída (não duas); com `sessionStorage` lançando erro a sessão sobrevive; no WebKit o preview abre e "Entrar sem câmera" funciona sem `pageerror`.
- Como medir: harness grava o horário de cada heartbeat (hoje grava só a contagem, sem duração, então não prova o intervalo) numa permanência de 70 s; disparar `visibilitychange` oculto e conferir zero `/leave`; contar beacons no `pagehide`; rodar preview no `webkit` do Playwright com `sessionStorage` lançando erro.
- 10: tudo acima. 5 ou menos: aba oculta fecha presença ou WebKit trava no preview.
- Base r0: intervalo não medido; aba oculta e WebKit não medidos; dois `/leave` por descarregamento no modo standalone (`pagehide` e `beforeunload`, `room-stage.tsx:308-309`). **Nota 0 até medir.**

## Placar de base (r0, após refutação)

| Critério | Base | Lente |
|---|---|---|
| LAY-01 | 1 | Layout e foco |
| LAY-02 | 3 | Layout e foco |
| LAY-03 | 0 (não medido) | Layout e foco |
| LAY-04 | 0 (não medido) | Layout e foco |
| ES-01 | 4 | Entrada e saída |
| ES-02 | 8 | Entrada e saída |
| CTL-01 | 2 | Controles e estados |
| MID-01 | 3 | Qualidade de mídia |
| CEL-01 | 3 | Celular e acessibilidade |
| CEL-02 | 3 | Celular e acessibilidade |
| MARCA-01 | 4 | Marca e voz |
| SEG-01 | 4 | Acesso e segurança |
| SEG-02 | 5 | Acesso e segurança |
| ROB-01 | 0 (não medido) | Robustez |

Nenhum critério com 9 ou mais (0 de 14).

## Tetos estruturais (sem decisão do Matheus, não passa de)

- **LAY-01**: D1 decidida (27/11). **CEL-01**: anda sob D2; se o Matheus vetar, teto 6 até ele escolher outro desenho.
- **LAY-03 / J9 (condutor)**: papel de quem conduz é produto novo (permissão, interface). Sem decisão, o teto é o destaque por voz mais pino local; o critério não cobra condutor.
- **SEG-01**: sem membro de teste com tier `evento*` e `conteudo` e sem sessão de teste, o teste com sessão real não roda; teto 8 (código revisado e mock).
- **ES-02 (presença fantasma)**, **SEG-02 (corpo do 500 real)**: idem, dependem da sessão de teste.
- **MID-01** com SVC (VP9/AV1): fornecedor e CPU; ficamos em simulcast VP8.
- **ES-01** só vale medido contra `next build && next start`.
- **ROB-01 Safari/iOS** real precisa de aparelho; o harness cobre WebKit desktop sem mídia.
- **Fontes 9:16** (celular real publicando em pé): o harness só tem fonte 16:9; o recorte desses casos não é medido.

## Harness

`scripts/harness/medir-player.mjs`. Sobe `next dev` na porta 3011 deste worktree com o `env.local` (variável `PLAYER_ENV_FILE`, padrão `../player-overlens/env.local`), entra numa sala LiveKit **isolada** (`harness-<id>`) com 1, 2, 4 e 8 participantes fake, em 1440 e 390, nos modos `standalone`, `embed` (host simulado na origem da area-secreta, com as mensagens `player:*` registradas) e `standalone-camoff`. Saída: `medicao.json` e capturas PNG.

Defeitos conhecidos (consertar na medição da rodada 1, detalhes no caderno): `nomeDaSalaVisivel` compara com o nome LiveKit e dá sempre `false`; `semNomeAcessivel` ignora `title`; o host simulado não tem `<meta name="viewport">`, então o embed em 390 é medido num iframe de ~980 px (números de layout de `embed-390` inválidos); `heartbeats` é contagem sem duração; `menorTile` é área, não `w`/`h`; todos os helpers falam o mesmo arquivo ao mesmo tempo; `stats.resolucoes` não diz de qual tile é cada fluxo.

```
node scripts/harness/medir-player.mjs                       # tudo
node scripts/harness/medir-player.mjs --ns=1,2 --vps=390 --modos=standalone
node scripts/harness/medir-player.mjs --url=http://localhost:3011   # reaproveita servidor
```

## Dados e riscos de poluir

Entrar numa sala de verdade grava `mentorados.study_presence` e aparece na contagem das Salas dos mentorados. O banco tem **uma única sessão**, `Salas de Estudos` (`a3ebddc1-...`, `live`, modo `player`, 525.600 minutos, 7 salas reais); não existe sala de teste. Por isso o harness **não toca esse caminho**: intercepta no navegador `/token`, `/counts`, `/heartbeat` e `/leave`, e fala direto com o LiveKit numa sala que não existe no banco. Efeitos: zero linhas em `study_presence`, nenhuma sessão criada, nada no mapa. Resíduos: logins das contas `mundo-teste-N` (Auth) e alguns minutos de participante no LiveKit Cloud por rodada.
O que isso **não** valida: o `joinRoom` atômico, a capacidade, a janela de tempo, o status e o tier (tudo isso é o endpoint real, que o mock substitui). Para validá-los de ponta a ponta é preciso uma sessão de teste (`mode='player'`, `status='live'`, 1 a 2 salas) que o mapa não liste, mais membros de teste com cada tier. Criar isso é pauta do Matheus. Sem isso, não rodar o fluxo real.
