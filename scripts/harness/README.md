# Harness de medicao do Player

`node scripts/harness/medir-player.mjs [flags]`: sobe (ou reaproveita, com `--url`) o Player na 3011, entra numa sala LiveKit isolada `harness-<run>` com helpers (contas `mundo-teste-2..8`) e grava `medicao.json` + capturas em `--out` (default `docs/melhoria/player/medicao-r1`). `/token`, `/counts`, `/heartbeat` e `/leave` sao interceptados: nada vai para `study_presence`. Cabecalho do script tem as flags.

## O que mede (criterio)
- **LAY-01/02**: `autoVisualizacao` (w, h, % da area de video), `menorTile.menorLargura/menorAltura` (por lado, nao area), `cobertura.tilesSobreMain` e `imagemSobreMain`, `crop` por tile em `tilesDetalhe`, `piorCrop`, `cropMedio` (so tiles de camera).
- **LAY-03**: `--fala=S` (N>=3). Helpers A (`Teste 2`) e B (`Teste 3`) falam alternados em ciclos de 10 s (um Chromium por papel, cada um com seu wav); o resto fica mudo. Grava `fala.mudancasDeOrdem`, `maxMudancasEm10s`, `presenca` (fracao de amostras com o falante na tela), e `fala.anel` (cor do contorno do tile falante e contraste contra o fundo AO REDOR, nao contra o video).
- **LAY-04**: `--tela=1` (default; standalone). Um canvas e publicado como `ScreenShare` (UMD do `livekit-client`); grava `tela.tela.pctLarguraDaMain`, `carrosselTiles`, `msParaVoltarAGrade`, `telaFantasma`.
- **CTL-01**: `--reconexao` chama `room.simulateScenario('resume-reconnect'|'full-reconnect')` e grava `msAteAviso`, `avisoEmRoleStatus`, `msAteVoltar`. A `Room` vem de `window.__playerRoom` se existir; senao do Provider do React pela fibra (sem mexer em `src/`). `setOffline` nao e usado: nao derruba WebRTC.
- **MID-01**: `stats.fluxos[]`, cada fluxo de video recebido ligado ao tile (por `trackIdentifier`): resolucao, kbps em 5 s, `razaoLargura` = largura recebida / (largura do tile x dpr), `maiorRazaoLargura`, `foraDaVistaComBytes`, `semTile`.
- **CEL-01/02, SEG**: `controles.semNomeAcessivel` (aria-label, aria-labelledby, title, texto, alt), `soComTitle`, `comAriaPressed`, `botoes[]`; `heartbeat` (`intervalosS`, `permanenciaS`; use `--permanencia=70`).
- **Embed**: o host simulado tem `<meta viewport>`; em 390 o iframe mede 390 (`passos[].viewport`).

## Fora do alcance
Perda de pacotes (precisa de root), 10+ participantes (CPU), aviso de quem compartilha, `visibilitychange`/`pagehide`, webkit sem `sessionStorage`, `getDisplayMedia` real, erros HTTP 401/403/404/409/410/500 no mock, tempo p95 em `next start`. `nomeDaSalaVisivel` foi removido: o nome da sala dentro do iframe e do host. Um `next dev` compartilhado com outras sessoes pode morrer no meio da rodada ("Target page... closed"): o que ja foi medido fica salvo e o cenario traz `falha`.
