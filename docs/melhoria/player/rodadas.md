# Rodadas: Player

## Rodada 1 (2026-11-26)

Escopo: P1 (palco), P2 (celular, chat, aviso de queda, marca), P3 (token, presença, saída), P4 (harness) e fechamento (tela em foco, pendências pequenas). Medição em `medicao-r1/medicao-r1.md`. Nada publicado.

| Critério | Antes (r0) | Depois (r1) |
|---|---|---|
| LAY-01 | 1 | 7 |
| LAY-02 | 3 | 8 |
| LAY-03 | 0 | 9 |
| LAY-04 | 0 | 8 |
| ES-01 | 4 | 6 |
| ES-02 | 8 | 8 |
| CTL-01 | 2 | 9 |
| MID-01 | 3 | 9 |
| CEL-01 | 3 | 9 |
| CEL-02 | 3 | 7 |
| MARCA-01 | 4 | 9 |
| SEG-01 | 4 | 8 |
| SEG-02 | 5 | 8 |
| ROB-01 | 0 | 6 |

Com nota 9 ou mais: 5 de 14 (meta da skill: 90%). Abaixo de 9: LAY-01 (limites da D1 estourados por decisão de P1), LAY-02, LAY-04, ES-01 (preview 3,2 s com câmera), ES-02, CEL-02 (falta axe e Tab), SEG-01 e SEG-02 (tetos sem sessão real), ROB-01 (aba oculta e WebKit fora do alcance do harness).

Lição nova: o foco da tela compartilhada falhava por dois motivos escondidos, lista de faixas que só atualiza com troca de falante e fixar antes de a faixa ser assinada; a sonda `foco=true` só olhava se havia vídeo de tela, não se estava em foco (conferir a largura).

### Revisão adversarial da rodada 1 (2026-11-27)

`revisao-r1.md`. LAY-01 re-pontuado com a régua nova da D1 (Matheus): 7, por outro motivo (390 sozinho em 25% da altura, alvo ~35%). Derrubadas: LAY-02 8→7 (N=3 em 390 cobre 55%, abaixo de 60%; 12+ sem medida), CEL-02 7→6 (rótulo do fixar por `MutationObserver`, menu "Mais" com `aria-pressed` e `aria-haspopup` juntos). Regressões corrigidas em `4899b51`: grade cortava em 12 tiles (salas de 20 e 30), "Atravessar" na espera trocava de sala por dentro do iframe sem o host saber, falha da consulta de `members` virava "Sem acesso". Placar: 5 de 14 com 9 ou mais (inalterado).
