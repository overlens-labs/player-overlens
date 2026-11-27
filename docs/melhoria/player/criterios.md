# Critérios: player de vídeo das Salas de Estudos

Status: rascunho (rodada 0, 26/11/2026). Ainda sem refutação, sem veto do Matheus.
Escopo: o Player (`player-overlens`, branch `melhoria/player-r1` a partir de `melhoria/entrada-saida-sala`, não publicado). Consumidor: iframe nas Salas da area-secreta e uso solo em `/s/[sessionId]`.
Evidência de base: `medicao-r0/medicao.json` e `medicao-r0/capturas/` (harness `scripts/harness/medir-player.mjs`), `benchmark.md`, código com `arquivo:linha`.

## Lentes (troca registrada)

A skill `/melhoria` parte de lentes de busca. Para um player de vídeo, as três primeiras (Encontrabilidade, Relevância, Tolerância), Velocidade, Experiência/UX e Fundação para IA saem; ficam Marca e voz e Acesso e segurança, e entram:

| Lente | Pergunta |
|---|---|
| Layout e foco | O tamanho e a posição de cada pessoa servem à conversa para 1, 2, 3 a 4, 5 a 9 e 10+, e a tela compartilhada e quem fala ganham destaque sem ping-pong? |
| Entrada e saída | Da pré-visualização até a chamada e de volta ao mundo, a pessoa sabe o que está acontecendo, rápido, e nunca fica presa? |
| Controles e estados | O que está ligado, mudo, reconectando ou acabando está sempre visível, inclusive dentro do iframe? |
| Qualidade de mídia e rede | Cada pessoa recebe o vídeo do tamanho que mostra, e a chamada sobrevive a rede ruim sem a pessoa adivinhar o que houve? |
| Celular e acessibilidade | Funciona em 390 px em pé, com toque e teclado, com nomes acessíveis? |
| Marca e voz | Preto como base, acentos em microdose, Inter e Outfit, registro funcional, zero travessão em texto visível? |
| Acesso e segurança | Token, presença, iframe: quem entra em qual sala, e o que vaza em URL ou log? |
| Robustez | Aba oculta, reconexão, Safari e presença coerentes com a realidade? |

Fonte da verdade: `CLAUDE.md` da raiz (marca), `docs/melhoria/entrada-saida-2026-11-26.md` (contrato postMessage), cuidados passados pela sessão do Player (abaixo).

## Travas desta área (valem para qualquer executor)

- Auth em iframe: `#at=&rt=` no hash, `_bearerCache` + `sessionStorage`, Bearer nas APIs. **Nunca navegar o iframe para fora**; avisar com `player:leave`.
- `POST /token` = entrar na sala (`joinRoom` atômico). Troca de sala **não** chama `/leave`. Aba oculta **não** é saída. Heartbeat de 30 s.
- `roomOptions` de áudio (mono, 16 kHz, speech, AEC, DTX, RED) foram calibradas contra eco: **não mexer sem teste**. Mudanças de vídeo (adaptiveStream, dynacast, layout) não tocam `audioCaptureDefaults` nem `publishDefaults.audioPreset`.
- `env.ts` exige todas as variáveis. Não commitar `env.local`.
- Sem testes automatizados; `eslint` quebrado na `main`. A verificação é `npx tsc --noEmit`, `next build` e o harness.
- Nada de push, merge ou deploy sem o Matheus.

## Jornadas reais (nenhum critério vence uma jornada)

**J1. Entrar sozinho e esperar alguém.** Quem chega primeiro ou fica só (a Vila e a Antessala levam muita gente a uma sala vazia). Precisa: ver que a sala está pronta, ter o prompt-âncora à vista, não ser engolido pela própria imagem. Hoje: a própria imagem ocupa 89,5% da área de vídeo em 1440 (1408 x 736 px) e 81% em 390; não há mensagem de que está só (`room-stage.tsx:203`, `globals.css:100`). É a queixa original. Critérios: LAY-01, LAY-02.

**J2. Entrar numa sala com 2, 5, 10 pessoas.** Precisa: rostos reconhecíveis, nada cortado, ordem estável, quem fala identificável. Hoje: com 2, as duas imagens recebem 700 x 736 px em 1440 e o `cover` corta 46,5% de cada (quase retrato com vídeo 16:9). Com 4, 8 pessoas a grade funciona (recorte 7 a 8%). Em 390 só 2 tiles aparecem por página, com paginação "1 of 2" em inglês (texto do LiveKit). Sem teste real com 10+ ainda (o harness vai a 8). Critérios: LAY-02, LAY-03, MID-01.

**J3. Câmera desligada vs ligada.** Precisa: quem está sem câmera não ocupar espaço de quem tem; a pessoa saber o próprio estado. Hoje: o placeholder (silhueta) ocupa um tile cheio igual aos demais; com a própria câmera desligada e sozinho, é a silhueta gigante (captura `standalone-camoff-1440-n1.png`). O contrato do preview diz "pode ligar sua câmera quando sentir que é hora", então câmera desligada é o caso comum, não a exceção. Critérios: LAY-01, LAY-02, CTL-01.

**J4. Compartilhar tela.** Quem compartilha: ver o que está compartilhando, saber quando parou. Quem assiste: tela em destaque com os rostos num carrossel. Hoje: auto-pino do compartilhamento existe (`room-stage.tsx`, efeito do `screenShares`) e `Monitor` só aparece onde há `getDisplayMedia` (some no iOS). Não medido nesta rodada (o Chromium sem tela real não dá um compartilhamento confiável). Critério: LAY-04.

**J5. Celular em pé (390).** Precisa: ver quem fala, alcançar mic, câmera e Sair com o polegar, abrir o chat. Hoje: a barra tem 7 botões de 32 a 40 px (todos abaixo de 44); o painel de chat é `hidden lg:flex` (`room-stage.tsx:220`), então **tocar em Chat não mostra nada abaixo de 1024 px** (medido: `painelVisivel: false` em 390); o selo de não lidas nunca sobe (`chatUnread` nunca é alterado). Critério: CEL-01, CEL-02.

**J6. Safari e iOS.** Precisa: entrar sem câmera se a permissão falhar, não perder a sessão com `sessionStorage` bloqueado em iframe (ITP), `getUserMedia` com gesto direto. Hoje: tratado no código (comentários em `room-page-client.tsx`, `preview-gate.tsx`), não medido (o Chromium com mídia falsa não reproduz o WebKit). Critério: ROB-01.

**J7. Sair, voltar e trocar de sala pelo mundo.** Precisa: Sair imediato, sem prender; voltar ao mapa; trocar de sala sem tela preta e sem presença fantasma. Hoje: `player:leave` chega ao host 74 ms depois do clique, `/leave` chamado uma vez, heartbeat parado (embed, `medicao-r0`). A troca de sala usa `player:switch`, sem `/leave`, por desenho. O `/leave` do descarregamento da página manda o JWT na URL (`?at=`, `room-stage.tsx:304`), que fica em log. Critérios: ES-02, SEG-02, ROB-01.

**J8. Alguém com conexão ruim.** Precisa: ouvir mesmo quando o vídeo cai; saber que a conexão caiu; voltar sozinho. Hoje: o aviso "A conexão caiu. Tentando de novo…" vive **dentro do cabeçalho**, que fica oculto em iframe (`room-stage.tsx:166-172`), ou seja, no uso real nas Salas a pessoa não vê o aviso. Sem `adaptiveStream` nem `dynacast` (`grep` vazio em `src`): em 390, com 7 outros publicando e 2 tiles à vista, o navegador recebe 7 fluxos de vídeo (1,0 a 2,1 Mbps medidos). A emulação de rede do Chromium (`setOffline`) não derrubou a conexão WebRTC, então a queda em si não foi reproduzida. Critérios: CTL-01, MID-01, MID-02.

**J9. Reunião com condução (CS falando, muitos ouvindo).** Precisa: quem conduz em destaque, plateia compacta, e a plateia sem custo de banda por vídeo que não vê. Hoje: grade uniforme, sem papel de condutor; foco só por pino manual (cada pessoa faria o seu) ou compartilhamento; paginação do LiveKit com 10+. O benchmark aponta o Stage do Discord (oradores em cima, plateia embaixo) como modelo; é decisão de produto (papel de condutor), então o critério mede o que se pode medir sem ela. Critérios: LAY-03, LAY-04, MID-01.

## Critérios (15)

Convenção de nota: 10 = atende com folga e medido; 5 ou menos = falha que o Matheus notaria ou que quebra uma jornada. Notas só com evidência. "Medido r0" é a linha de base desta rodada.

### Layout e foco

**PLAYER-LAY-01. Sozinho, a própria imagem é pequena.** Com 1 pessoa na sala, a autovisualização ocupa no máximo 15% da área de vídeo (e no máximo 360 px de largura em 1440), com uma mensagem curta de estado vazio no registro funcional, e dá para recolher.
- Como medir: `node scripts/harness/medir-player.mjs --ns=1 --vps=1440,390`; ler `passos[0].autoVisualizacao.pctDaAreaDeVideo` (câmera ligada e desligada: modos `standalone` e `standalone-camoff`) e, na captura `*-n1.png`, a mensagem. Conferir que o recolher persiste (preferência por dispositivo).
- 10: `pctDaAreaDeVideo` ≤ 0,12 nas duas câmeras e nos dois viewports, mensagem presente, recolher funciona e volta quando alguém entra. 5 ou menos: ≥ 0,5 (a imagem domina a tela).
- Medido r0: 0,895 em 1440; 0,81 em 390. **Nota 1.**

**PLAYER-LAY-02. Recorte controlado em qualquer número de pessoas.** Para N de 2 a 8, nenhum tile de câmera perde mais de 15% da imagem por `object-fit: cover` (média e pior caso), em 1440 e em 390, sem tile menor que 160 x 90 px.
- Como medir: harness com `--ns=2,4,8`; ler `cropMedio` e `menorTile` por passo; abrir as capturas e confirmar rosto inteiro em cada tile.
- 10: `cropMedio` ≤ 0,10 e pior tile ≤ 0,15 em todos os passos; nenhum tile abaixo de 160 x 90. 5 ou menos: algum passo com `cropMedio` ≥ 0,35.
- Medido r0 (1440): N=2 0,465; N=4 0,076; N=8 0,08. (390): N=2 0,382; N=4 e N=8 0,39 e **só 2 tiles por página**. **Nota 3.**

**PLAYER-LAY-03. Quem fala aparece e a ordem não pula.** O falante ativo tem indicação visível (anel ou contorno com contraste ≥ 3:1 sobre o tile) e, com mais tiles do que cabem na primeira página, entra nela; a ordem dos tiles não muda mais de 2 vezes em 10 s num trecho contínuo de fala alternada.
- Como medir: harness com a fala sintética (o `say` do macOS gera a fala; sem ele, `falando` fica 0). Hoje lê `falando` por passo; **a amostragem de ordem a cada 500 ms por 30 s e o contraste do anel entram no harness na rodada 1**. Conferir a captura com um falante.
- 10: indicação medida com ≥ 3:1, ≤ 2 reordenações por 10 s, falante sempre na página 1 com 10+. 5 ou menos: falante sem indicação visível, ou tiles que trocam de lugar a cada fala.
- Medido r0: a detecção funciona com fala sintética (`falando` > 0), mas todos os participantes falam o mesmo arquivo ao mesmo tempo, então `falando` = N e não prova destaque; a rodada 1 precisa de falas alternadas (um arquivo por helper, com silêncio). Ordem e contraste **não medidos**. **Sem nota (tratar como 0 até medir).**

**PLAYER-LAY-04. Compartilhamento de tela vira foco e volta.** Quando alguém compartilha, a tela ocupa pelo menos 70% da largura da área de vídeo (1440) e as pessoas ficam num carrossel visível; ao parar, volta à grade. Em 390, a tela ocupa a largura e as pessoas ficam acessíveis.
- Como medir: Chromium com `--auto-select-desktop-capture-source="Entire screen"` num helper que clica em compartilhar; medir `modoLayout === 'foco'`, a largura do tile de foco, e o retorno. Hoje: manual com 2 pessoas.
- 10: foco ≥ 70% em 1440, carrossel com todos, retorno à grade em ≤ 1 s, e quem compartilha vê um aviso de que está compartilhando. 5 ou menos: a tela divide a grade em partes iguais, ou o retorno deixa tile fantasma.
- Medido r0: não medido (código tem o auto-pino). **Sem nota.**

### Entrada e saída

**PLAYER-ES-01. A entrada é rápida e diz o que acontece.** Da página até o preview utilizável em ≤ 2 s (build de produção, rede de escritório); do clique em Entrar até o primeiro tile em ≤ 3 s; estados "Entrando…" e de erro no registro funcional, sem vazar status HTTP ou texto técnico; nome real da sala no preview.
- Como medir: harness lê `previewMsLoad` e `msCliqueAteTile`. Rodar contra `next build && next start` (o `next dev` compila sob demanda e infla o tempo). Erros: forçar 401, 403, 409 `full`, 410 e 500 no mock e ler o texto na captura.
- 10: p95 dentro dos limites em 5 execuções, nome real da sala, nenhuma mensagem com número de status. 5 ou menos: > 6 s ou "Algo deu errado. (500: ...)".
- Medido r0 (dev, uma execução, não vale como p95): preview 3,2 a 3,7 s com câmera ligada (1,6 s com câmera desligada); clique até o primeiro tile 0,8 s. Texto de erro vaza status (`room-page-client.tsx:153`: `Algo deu errado. (${res.status}: ...)`). Preview mostra "…" no nome da sala enquanto `/counts` não chega. **Nota 4.**

**PLAYER-ES-02. Sair é imediato e coerente com o host.** Em iframe, `player:leave` chega ao host em ≤ 300 ms após o clique, `/leave` é chamado uma vez, o heartbeat para, e nenhuma presença reaparece nos 60 s seguintes. Voltar do preview e do erro também avisam o host. A troca de sala continua sem `/leave`.
- Como medir: `--modos=embed`; ler `mensagensDoHost` (tempo do `player:leave`), `leaveChamado` e `heartbeats` após a saída. A ausência de presença fantasma se confirma só com sala de teste real (ver "Dados e riscos").
- 10: ≤ 300 ms, `leaveChamado = 1`, heartbeat zerado após a saída, nos dois viewports. 5 ou menos: o host nunca recebe `player:leave` em algum caminho (preview, erro, queda).
- Medido r0: `player:leave` +74 ms, `leaveChamado` = 1 (embed 1440). **Nota 8** (falta medir 390 e o caminho de erro).

### Controles e estados

**PLAYER-CTL-01. Estados visíveis também dentro do iframe.** Dentro do iframe da area-secreta, a pessoa vê: nome da sala, mic e câmera ligados ou mudos (ícone e texto acessível), "reconectando" quando a conexão cai, e o aviso de fim do encontro (`copy.inCall.ending5min`, hoje sem uso). O aviso de reconexão é uma região `role="status"`.
- Como medir: harness em modo `embed`; ler `nomeDaSalaVisivel` e `reconectandoVisivel` (derrubar a conexão com `--reconexao` ou, melhor, derrubando o participante pelo servidor LiveKit na sala de teste). Procurar `ending5min` e `endingGrace` em `src/` (hoje só em `copy.ts`).
- 10: os quatro estados visíveis e anunciáveis no iframe. 5 ou menos: reconexão invisível no uso real.
- Medido r0: `nomeDaSalaVisivel: false` em embed; o aviso de reconexão está no cabeçalho oculto em iframe (`room-stage.tsx:166-172`); `ending5min` e `endingGrace` sem uso em componentes. **Nota 2.**

### Qualidade de mídia e rede

**PLAYER-MID-01. Cada pessoa recebe o vídeo do tamanho que mostra.** `adaptiveStream` e `dynacast` ligados; com N = 8 em 1440, nenhum fluxo recebido tem mais de 1,5 vez a largura do tile em que aparece, e fluxos de tiles fora da tela (página 2) não consomem banda.
- Como medir: harness lê `stats.resolucoes` e `stats.kbpsTotalRecebido` por passo e `tiles` visíveis; comparar com a largura dos tiles. `grep -rn "adaptiveStream\|dynacast" src` deve achar a configuração. Conferir que `audioCaptureDefaults` e `publishDefaults.audioPreset` estão idênticos ao commit base (`git diff`).
- 10: razão ≤ 1,5 em todos os fluxos, 390 com N=8 recebendo só os fluxos dos 2 tiles à vista, áudio inalterado. 5 ou menos: fluxos 720p para tiles de ~350 px, ou receber vídeo de tile oculto.
- Medido r0: sem as opções. 390, N=4: 3 fluxos, dois deles em 1280x720, para 2 tiles de 358 x 330 (2,1 Mbps); 390, N=8: 7 fluxos recebidos com 2 tiles à vista (0,97 Mbps). Em 1440 os fluxos chegam menores (160x90 a 640x360), por limitação de CPU do harness, não por escolha do Player. **Nota 3.**

**PLAYER-MID-02. Rede ruim é descrita, não adivinhada.** Com perda de pacotes, o indicador de qualidade do tile aparece, o áudio é preservado antes do vídeo, e a volta após queda total de até 10 s leva ≤ 10 s sem ação da pessoa.
- Como medir: Chromium com `--force-fieldtrials` não serve; usar derrubada do participante via API do LiveKit (`RoomServiceClient.removeParticipant` é saída definitiva, não serve) ou, na rodada 1, `tc`/`dnctl`+`pfctl` no Mac para perda de 10% e 3 s de queda total na porta do LiveKit. Ler tempo até `tiles` voltar e o aviso (CTL-01). Hoje o `--reconexao` do harness é **experimental e inconclusivo**: o `setOffline` do Chromium não derruba o WebRTC (voltou em 0,8 s sem aviso).
- 10: perda de 10% mantém áudio contínuo, queda total de 8 s volta em ≤ 10 s e mostra o aviso em ≤ 2 s. 5 ou menos: não volta sozinho, ou volta sem avisar.
- Medido r0: não medido. **Sem nota.**

### Celular e acessibilidade

**PLAYER-CEL-01. O celular em pé funciona de ponta a ponta.** Em 390 x 844: sem rolagem horizontal, a barra cabe sem transbordar, alvos de toque ≥ 44 x 44 px (WCAG 2.5.8 pede 24 px no mínimo; a referência de plataforma é 44), chat abre e se lê, e pelo menos 4 pessoas ficam à vista ou paginam em português.
- Como medir: harness `--vps=390`; ler `controles.abaixoDe44`, `controles.transbordaHorizontal`, `rolagemHorizontal`, `chat.painelVisivel` e `tiles` com N=4 e N=8; capturas.
- 10: `abaixoDe44` = 0, sem transbordo, chat visível (painel ou folha), paginação em português, ≥ 4 tiles ou rolagem clara. 5 ou menos: chat invisível ou botões < 32 px.
- Medido r0: `abaixoDe44` = 7 de 7 (menor lado 32 px); sem transbordo; `chat.painelVisivel` = false; 2 tiles por página; paginação "1 of 2". **Nota 3.**

**PLAYER-CEL-02. Todo controle tem nome acessível e dá para operar sem mouse.** Todo botão da chamada e do preview tem `aria-label` (não só `title`), há foco visível, Tab alcança Sair em ≤ 12 pressões, e o axe não acha violação `serious` ou `critical`.
- Como medir: harness lê `controles.semNomeAcessivel` e `soComTitle`; na rodada 1 entra a injeção do axe (`@axe-core/playwright`, dependência de desenvolvimento a aprovar) e a contagem de Tab até Sair.
- 10: `semNomeAcessivel` = 0 nos dois viewports, axe sem serious/critical, Tab ≤ 12. 5 ou menos: ≥ 3 botões sem nome.
- Medido r0: `semNomeAcessivel` = 6 de 7, todos com só `title` (`controles.tsx:200`, `settings-menu.tsx:187`); o preview também usa `title`. Axe não rodado. **Nota 3.**

### Marca e voz

**PLAYER-MARCA-01. Preto base, registro funcional, zero travessão.** Fundo da página `#000000` (token `bg-background`, não `zinc-950`), acentos âmbar/verde/vermelho só em estado e foco, Inter e Outfit, nenhum travessão ou emoji em texto visível, toda string de interface em `copy.ts`.
- Como medir: harness lê `fundoBody`, `fonteBody`, `travessaoVisivel`; `grep -rnE "—|–|⛔" src` filtrando comentários; contar strings de UI fora de `copy.ts`.
- 10: `fundoBody = rgb(0, 0, 0)`, zero travessão/emoji visível, zero string de UI fora de `copy.ts`. 5 ou menos: fundo zinc-950, travessão em texto visível.
- Medido r0: `fundoBody = rgb(9, 9, 11)` (`globals.css:4`, `--background: #09090b`, que o `CLAUDE.md` proíbe como fundo de página); travessão visível nas opções do Krisp (`settings-menu.tsx:269-271`), no título da aba (`layout.tsx:22`), e emoji e travessão no rail (`sala-rail.tsx:67`, hoje não renderizado); várias strings fora de `copy.ts` ("Saindo…", "Configurações", "Recomendamos fones de ouvido", "Nenhuma mensagem ainda"). **Nota 4.**

### Acesso e segurança

**PLAYER-SEG-01. Entra em cada sala quem pode, e só ela.** O endpoint de token aplica a matriz: status com acesso (`ativo`, `inadimplente`, `carencia`), tier (convidado do evento, `access_tier` começando por `evento`, fica fora das Salas de Estudos de mentoria), capacidade da sala, sessão no modo `player` e na janela. Cada recusa tem código e mensagem próprios, e nada disso depende só do cliente.
- Como medir: ler `src/app/api/sessions/[sid]/rooms/[rid]/token/route.ts` contra a matriz; testar com sessão real de cada perfil (RLS de verdade, sem service_role) e com `DO` block que termina em `RAISE EXCEPTION` para escrita sem rastro (memória do projeto). Contas `mundo-teste-N` são todas `equipe`/`completo`: para testar tier é preciso um membro de teste com `access_tier = 'evento-...'`, criado com autorização do Matheus.
- 10: matriz inteira coberta por teste com sessão, incluindo tier de evento barrado e sala cheia, sem janela de corrida (a atomicidade do `joinRoom` já existe). 5 ou menos: perfil sem direito entra.
- Medido r0: o endpoint checa status e capacidade; **`grep access_tier|member_type` em `src/` volta vazio**, então convidado do evento com status `ativo` recebe token, se a sessão for `player`. Não testado com sessão (depende de dado de teste). **Nota 5, a confirmar.**

**PLAYER-SEG-02. Credencial não aparece em URL, log nem hash.** O JWT do mentorado nunca vai em query string, o hash é limpo após a leitura, o token LiveKit vive o mínimo e não é reutilizável, e nenhuma resposta de erro devolve texto interno do banco.
- Como medir: harness lê `urlsComToken` (requisições com `at=` na URL) e `hashLimpoNoIframe`; `grep -rn "?at=" src`; ler `expiresIn`/`ttl`; provocar erro 500 no mock e ler o corpo.
- 10: `urlsComToken` vazio, hash limpo, erros sem texto interno. 5 ou menos: JWT em URL.
- Medido r0: `urlsComToken` = 1 (o `/leave` do descarregamento, `room-stage.tsx:304`, `?at=<jwt>` por causa do `sendBeacon` que não aceita header); `hashLimpoNoIframe` = true; token LiveKit com TTL de 120 s. O leave por URL vai para log de acesso do Vercel. **Nota 6.**

### Robustez

**PLAYER-ROB-01. Presença e aba coerentes com a realidade, em Chromium e em Safari.** Aba oculta não chama `/leave`; heartbeat sai a cada 30 s (±3 s) enquanto na sala; `pagehide` envia a saída; com `sessionStorage` bloqueado a sessão sobrevive; no WebKit, o preview abre e "Entrar sem câmera" funciona sem erro de página.
- Como medir: harness lê `heartbeats` e `leaves` em 70 s; encenar `visibilitychange` oculto (sem `leaves`); rodar o fluxo de preview no `webkit` do Playwright (instalado na máquina; mídia falsa não existe lá, então só preview e entrada sem câmera) com `sessionStorage` lançando erro.
- 10: sem `/leave` ao ocultar, heartbeat dentro de ±3 s, WebKit entra sem câmera sem `pageerror`. 5 ou menos: oculta fecha presença, ou WebKit trava no preview.
- Medido r0: `heartbeats` 0 a 3 por cenário (cada um dura de 1 a 3 min; contagem não calibrada contra os 30 s); aba oculta e WebKit **ainda não medidos**. O `/leave` de descarregamento dispara (`urlsComToken`). **Sem nota.**

## Tetos estruturais (sem decisão do Matheus, não passa de)

- **LAY-01 e CEL-01** dependem de decisão de produto no que fazer ao ficar só e em 390 (flutuante, recolhível, painel de espera): o critério mede o resultado, o desenho é do Matheus. Teto 6 até ele escolher.
- **LAY-03/J9 (condutor)**: papel de "quem conduz" é produto novo (permissão, interface). Sem decisão, o teto é o destaque por voz mais pino local.
- **SEG-01**: a matriz de tier com convidado do evento precisa de dado de teste e de decisão sobre se o convidado entra nas Salas de Estudos.
- **MID-01** com SVC (VP9/AV1): fornecedor e CPU; ficamos em simulcast VP8.
- **ES-01** em produção exige medir contra o build de produção; o `next dev` inflaria.
- **ROB-01 Safari/iOS** real (dispositivo) precisa de aparelho; o harness cobre só WebKit desktop sem mídia.

## Harness

`scripts/harness/medir-player.mjs`. Sobe `next dev` na porta 3011 deste worktree com o `env.local` (variável `PLAYER_ENV_FILE`, padrão `../player-overlens/env.local`), entra numa sala LiveKit **isolada** (`harness-<id>`) com 1, 2, 4 e 8 participantes fake (Chromium com `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream` e fala sintética), em 1440 e 390, nos modos `standalone`, `embed` (host simulado na origem da area-secreta, com as mensagens `player:*` registradas) e `standalone-camoff`. Saída: `medicao.json` e capturas PNG. Ver o relatório da rodada 0 para o que mede e o que não mede.

```
node scripts/harness/medir-player.mjs                       # tudo
node scripts/harness/medir-player.mjs --ns=1,2 --vps=390 --modos=standalone
node scripts/harness/medir-player.mjs --url=http://localhost:3011   # reaproveita servidor
```

## Dados e riscos de poluir

Entrar numa sala de verdade grava `mentorados.study_presence` e aparece na contagem das Salas dos mentorados. O banco tem **uma única sessão**, `Salas de Estudos` (`a3ebddc1-...`, `live`, modo `player`, 525.600 minutos, 7 salas reais); não existe sala de teste. Por isso o harness **não toca esse caminho**: intercepta no navegador `/token`, `/counts`, `/heartbeat` e `/leave`, e fala direto com o LiveKit numa sala que não existe no banco. Efeitos: zero linhas em `study_presence`, nenhuma sessão criada, nada no mapa. Resíduos: logins das contas `mundo-teste-N` (Auth) e alguns minutos de participante no LiveKit Cloud por rodada.
O que isso **não** valida: o `joinRoom` atômico, a capacidade, a janela de tempo e o status (tudo isso é o endpoint real, que o mock substitui). Para validá-los de ponta a ponta é preciso uma sessão de teste (`mode='player'`, `status='live'`, 1 a 2 salas) que o mapa não liste (não verifiquei se a area-secreta filtra sessão de teste; criar uma exige o Matheus, possivelmente uma coluna `is_test`), mais os membros `mundo-teste-N` já existentes. Sem isso, não rodar o fluxo real.
