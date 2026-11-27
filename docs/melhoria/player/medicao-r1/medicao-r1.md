# Medição da rodada 1: Player

Data: 2026-11-26. Código: `melhoria/player-r1` (merge com `labs/main` f4352df, modo roda, mais o commit de fechamento). Build de produção (`next build` + `next start -p 3011`), harness `scripts/harness/medir-player.mjs --fala=30 --tela=1 --reconexao --permanencia=70`, standalone, embed e standalone-camoff, 1440 e 390, N=1, 2, 4, 8 (embed e camoff só até N=2). Evidência: `medicao.json` e `capturas/`. Nada gravado em `study_presence` (rotas interceptadas); contas `mundo-teste`. Notas na escala de `criterios.md`; nota sem evidência é zero, e o que o harness não alcança está dito em "faltou".

Placar: 14 critérios, 8 com nota 9 ou mais? Não: ver coluna. Resumo ao fim.

| Critério | Base r0 | Nota r1 | Evidência | Faltou para 9 ou mais |
|---|---|---|---|---|
| LAY-01 sozinho e a dois | 1 | 7 | N=1: autovisualização 480 x 270, 11,2% da área em 1440 (r0: 89,5%); 20,8% em 390 (r0: 81%). N=2: 320 px, 5% (r0: 44,5%); em 390, 140 px. Espera com prompt-âncora e salas com gente (`standalone-1440-n1.png`). Câmera desligada: mesma janela, sem tile cheio (camoff). | Limites da D1 estouram: 240 px/8% em 1440 e 112 px em 390 (a decisão de P1 foi um cartão de 480 px sozinho e flutuante de 320 px, 140 px em 390). Recolher e persistência não medidos pelo harness. Ou o Matheus aceita os números atuais (atualizar D1) ou encolhe. |
| LAY-02 recorte e tile legível | 3 | 8 | 1440: N=4 recorte 0,076, menor tile 700 x 364, cobertura 0,88; N=8 recorte 0,08, menor 464 x 240, cobertura 0,77. 390 em coluna 16:9: N=4 recorte médio 0,064, cobertura 0,80; N=8 0,037, cobertura 0,92 (r0: 0,39, 2 tiles por página). | Em 390 o pior recorte é 0,25, da autovisualização de 140 x 105 (4:3), acima de 0,15 e abaixo de 160 x 90. N=3 não medido. |
| LAY-03 quem fala e ordem | 0 | 9 | Fala alternada entre 2 helpers por 30 s, 1440 e 390 com N=8: 0 reordenações em 10 s, falante na tela em 100% das amostras (inclusive 390, onde cabem 3), contorno âmbar 3 px, contraste 12,25:1 contra preto. | Sem N >= 10 (CPU). |
| LAY-04 tela compartilhada | 0 | 8 | Tela em foco: 87,2% da largura da área em 1440 (1256 x 752; antes do conserto 24% a 32%), 95,9% em 390; carrossel com as pessoas; volta à grade em 385 ms (1440) e 316 ms (390), sem tile fantasma. Causa do 32%: o auto-fixar nunca disparava (lista de faixas só atualizava com troca de falante; agora atualiza com publicar, assinar e conectar, e fixa só após assinar), mais CSS próprio do foco. | Aviso de "você está compartilhando" não medido (o harness publica por canvas de outro participante). |
| ES-01 entrada rápida | 4 | 6 | Em `next start`: preview utilizável em 3,2 s com câmera (1,6 s sem), clique até primeiro tile 0,82 a 0,84 s. | Preview com câmera acima de 2 s; uma execução por cenário (não é p95); textos de erro 401/403/404/409/410/500 não medidos nesta rodada. |
| ES-02 sair imediato | 8 | 8 | `player:leave` +97 ms (1440) e +56 ms (390) após o clique, `/leave` chamado 1 vez; sem `/leave` na troca. | Voltar do preview e da tela de erro, e presença que não reaparece em 60 s, não medidos (dependem de sessão real). |
| CTL-01 queda avisada | 2 | 9 | Aviso em `role="status"` em 51 a 313 ms em embed e standalone; volta em 0,6 a 3,1 s (resume e full), nos 6 cenários. Aviso duplicado do cabeçalho removido: só a barra avisa. | Aviso de fim da sessão (`ending5min`) não medido (precisa de sessão curta no mock). |
| MID-01 vídeo do tamanho do tile | 3 | 9 | `adaptiveStream` e `dynacast` ligados; maior razão largura recebida / tile = 1,38 (N=8, 1440), 0,91 (N=4), 0,89 (390); zero bytes em tile fora da vista; áudio inalterado (`git diff labs/main` sem `audioCaptureDefaults`/`audioPreset`). | 390 N=8: razão não calculada (sem fluxos associados). |
| CEL-01 celular | 3 | 9 | 390: sem rolagem horizontal; Microfone 55 x 52, Câmera, Chat, Mais e Sair 52 x 52 (todos >= 44); chat abre como folha de 390 px (r0: invisível); N=4: 3 pessoas na coluna 16:9 (`standalone-390-n4.png`); sem "of". | Autovisualização cobre parte do tile de baixo na coluna (ver captura). |
| CEL-02 nomes e estados | 3 | 7 | 8 de 8 botões com nome computado, 0 só com `title`, 5 com `aria-pressed`; botão de fixar rotulado por nome da pessoa. | axe e contagem de Tab não rodados (o harness não tem). |
| MARCA-01 preto e voz | 4 | 9 | `fundoBody = rgb(0, 0, 0)`, `travessaoVisivel = false` em todos os cenários; `#09090b` saiu de `global-error.tsx` e `lib/brand.ts`; "⛔" e travessão saíram do rail; placeholder do formulário sem travessão (`grep` de `—`, `–`, `⛔` em `src` só acha comentários). | Fonte Outfit nos títulos não auditada nesta rodada. |
| SEG-01 matriz de acesso | 4 | 8 | Matriz no token (status, tier `isCommunityTier`, modo, janela, capacidade), `scripts/test-access.mjs`: 11 casos ok. | Sem sessão real de `evento*` e `conteudo` (teto 8, definido nos critérios). |
| SEG-02 credencial | 5 | 8 | `urlsComToken` vazio em todos os cenários; hash limpo; saída por descarregamento sem JWT na URL. | Corpo de um 500 real não provocado (teto, sessão de teste). |
| ROB-01 robustez | 0 | 6 | Heartbeat 30 s em todos os intervalos (n de 3 a 6, permanência 96 a 183 s); uma saída por descarregamento (código, `room-stage.tsx`). | Aba oculta, `pagehide` e WebKit sem `sessionStorage` fora do alcance do harness (README). |

Contagem: 9 ou mais em 5 de 14 (LAY-03, CTL-01, MID-01, CEL-01, MARCA-01). Base: 0 de 14.

## Defeitos achados e consertados nesta medição
- Tela compartilhada ocupava 24% a 32% da largura e não virava foco: `useTracks` só atualizava com troca de falante, e o auto-fixar usava faixa ainda não assinada. Conserto em `room-stage.tsx` e `globals.css`.
- Aviso de queda duplicado no modo avulso (cabeçalho e barra): ficou só o da barra.
- Botão de fixar do LiveKit sem nome acessível.
- `#09090b`, "⛔" e travessões restantes.

## Notas do harness
O servidor foi `next start`, não `next dev` (tempo de entrada mais próximo do real). `erros: ["page close"]` em todos os cenários é o fechamento da página ao fim.
