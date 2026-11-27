# Refutação dos critérios, rodada 0 do Player

27/11/2026. Método: passo 3 da skill `/melhoria`. Entrada: `criterios.md` (rascunho de 15 critérios), `benchmark.md`, `medicao-r0/medicao.json`, capturas `standalone-1440-n1`, `standalone-390-n4`, `embed-1440-n2`, `embed-390-n1`, código do Player neste worktree e `area-secreta-vila`. Resultado: 14 critérios em vigor, 1 fundido, 11 reescritos, 3 decisões padrão adotadas, 1 pauta.

## Conferência por amostragem (notas de base contra código e capturas)

| Critério | Afirmação do rascunho | Conferido | Veredito |
|---|---|---|---|
| LAY-01 | Autovisualização 89,5% em 1440; `GridLayout` cru; `cover` no CSS | `room-stage.tsx:203` (`GridLayout tracks`), `globals.css:99-104` (`object-fit: cover`); captura `standalone-1440-n1.png` mostra um tile de 1408 x 736 | Confirma. Nota 1 mantida. |
| CEL-01 | Chat invisível abaixo de 1024 px; selo de não lidas nunca sobe | `room-stage.tsx:220` (`hidden lg:flex`); `setChatUnread` só aparece zerando (`room-stage.tsx:157`); captura `standalone-390-n4.png` mostra "1 of 2" sobre o tile | Confirma. Nota 3 mantida. |
| SEG-02 | JWT em `?at=` no `/leave` do descarregamento | `room-stage.tsx:304`; `urlsComToken` em todos os cenários; além disso dois beacons por descarregamento (`pagehide` e `beforeunload`, `room-stage.tsx:308-309`) | Fato confirma, **nota não**: a régua do próprio critério diz "JWT em URL = 5 ou menos". Nota 6 vira 5. |
| Extra: MARCA-01 | `--background: #09090b` | `globals.css:4` | Confirma. |
| Extra: ES-01 | Erro vaza status | `room-page-client.tsx:153` | Confirma. |
| Extra: CTL-01 | Aviso de reconexão só no cabeçalho oculto | `room-stage.tsx:166-180` (cabeçalho em `!isEmbedded`) | Confirma. |

## O que caiu ou mudou, e por quê

**Fundido**
- **MID-02 (rede ruim) entrou em CTL-01.** Os dois mediam o mesmo cenário (queda) por lados diferentes: o aviso (CTL-01) e a volta (MID-02). Agora um critério: avisa dentro do iframe e volta sozinho. A parte "perda de 10% mantém áudio contínuo" saiu: exige `dnctl`/`pfctl` com root na máquina, inobservável numa rodada sem aprovação. A medição passou do `setOffline` (que não derruba WebRTC) para `room.simulateScenario` do `livekit-client`.

**Reescritos**
- **LAY-01:** o enunciado (15%, 360 px) contradizia o 10 (12%); o desenho era decisão de produto disfarçada ("recolher persiste"). Agora segue D1, com limites coerentes, cobre N=2 (onde o recorte de 46% sumia junto) e mede persistência do recolher.
- **LAY-02:** passava trocando `cover` por `contain` ou encolhendo tiles (recorte zero com faixas pretas). Ganhou cobertura mínima de 60% da área de vídeo. "160 x 90" era medido como área (`menorTile`); agora pede `w` e `h`. Começa em N=3 porque N=1 e N=2 são de LAY-01. A exigência de 4 tiles à vista em 390 saiu daqui (duplicava CEL-01).
- **LAY-03:** contraste do anel "sobre o tile" é contraste contra vídeo arbitrário, inobservável; agora contra o fundo ao redor. O cenário "10+" o harness não alcança; usa 390 com N=4.
- **LAY-04:** medição dependia de `getDisplayMedia` no Chromium sem tela; agora um helper publica canvas como `ScreenShare`.
- **ES-02:** "nenhuma presença reaparece em 60 s" não se prova com o mock; virou nota fora do alcance. O rascunho dizia "falta medir 390": estava medido (+72 ms). O que falta são os caminhos de preview e erro.
- **CTL-01:** cobrava o nome da sala dentro do iframe, mas o host já mostra (`player-embed.tsx:153`) e o Player esconde o cabeçalho de propósito: contradiz o desenho. O estado de mic e câmera saiu daqui para CEL-02 (duplicado). O aviso de fim virou condicional: a única sessão real dura 525.600 minutos.
- **MID-01:** o rascunho dizia que em 1440 os fluxos chegavam pequenos por CPU; com N=4 chegaram em 1280x720 (razão 1,8). Medir com N=8 passaria pelo motivo errado (publicador sem CPU). Pede `trackSid` por tile.
- **CEL-01:** segue D2; alvo de 44 px cobrado nos 4 principais, mínimo de 24 px (WCAG 2.5.8) nos demais; "paginação em português" virou "sem texto em inglês".
- **CEL-02:** a sonda `semNomeAcessivel` ignora `title`, que pela especificação dá nome; a falha real é nome que não aparece no toque e estado só por cor. Reescrito para nome computado sem depender de `title` e `aria-pressed`. Nota de base 3 (era 3 por motivo errado; agora 3 por estado só por cor, que a régua põe em 5 ou menos).
- **MARCA-01:** "toda string em `copy.ts`" é convenção de código, não qualidade visível nem regra do `CLAUDE.md`; saiu do 10. "Sem status HTTP" já está em ES-01.
- **SEG-01:** a decisão sobre o convidado estava aberta como teto; agora é D3, e ficou mais larga: a area-secreta também confina `conteudo` fora das Salas. Nota 5 "a confirmar" vira 4: o código prova que perfil sem direito recebe token, e a régua põe isso em 5 ou menos.
- **ROB-01:** `heartbeats` é contagem sem duração e não prova 30 s ± 3 s; agora grava horário. Entrou "uma saída por descarregamento, não duas".

**Mantidos como estavam:** ES-01 (só o caso 404 e `not_yet_open` entraram na lista de erros a forçar).

**Recusado como critério (vira pauta):** encolher tile de quem está com câmera desligada. Parece layout, mas é decisão sobre o contrato social do preview.

## Decisões padrão adotadas (veto do Matheus aberto)

- **D1, sozinho e a dois:** autovisualização flutuante pequena e recolhível, como o Meet; estado de espera com frase curta, prompt-âncora e salas com gente agora (dado de `/counts`, já no Player); próximo encontro só se houver fonte barata. A dois, a outra pessoa ocupa a área; a partir de 3, grade.
- **D2, celular em pé:** coluna 16:9 com rolagem vertical, até 3 outras pessoas por tela, autovisualização flutuante, 4 alvos principais de 44 px e o resto em "Mais", chat como folha.
- **D3, tiers:** o Player espelha `isCommunityTier` da area-secreta (`access-tier.ts`) e nega token a `evento*` e a `conteudo`, com 403 e `reason: 'tier'`. Conferido: o middleware da area-secreta confina `evento*` (`middleware.ts:138`) e `conteudo` (`middleware.ts:126`) fora de `/salas-de-estudos`; o Player hoje só checa `status` (`token/route.ts:26-37`).

## Defeitos do harness achados (consertar antes da medição da rodada 1)

1. `nomeDaSalaVisivel` compara com o nome LiveKit (`medir-player.mjs:165,218`): sempre `false`.
2. Host simulado sem `<meta name="viewport">` (`medir-player.mjs:232-234`): embed em 390 é medido num iframe de ~980 px; layout de `embed-390` inválido.
3. `semNomeAcessivel` ignora `title`.
4. `heartbeats` sem duração.
5. `menorTile` é área.
6. Todos os helpers falam o mesmo arquivo ao mesmo tempo (`falando` = N).
7. `stats.resolucoes` não associa fluxo a tile.

## Placar de base após a refutação

LAY-01 1, LAY-02 3, LAY-03 0, LAY-04 0, ES-01 4, ES-02 8, CTL-01 2, MID-01 3, CEL-01 3, CEL-02 3, MARCA-01 4, SEG-01 4, SEG-02 5, ROB-01 0. Zero de 14 com 9 ou mais.

## Mudança de régua depois da rodada 1 (27/11/2026)

**LAY-01 / D1, decisão do Matheus.** A versão "flutuante de até 240 px, 112 px em 390, até 8% da área" foi achada radical (no código chegou a 3% com N=2). Ele aprovou o meio-termo: sozinho, cartão de ~480 px em 1440 (12 a 15% da área de vídeo) e ~35% da altura em 390; com 2 ou mais, flutuante de ~320 px em 1440 e ~140 px em 390; recolhível. `criterios.md` (D1 e LAY-01) reescrito; re-pontuação em `revisao-r1.md`.
