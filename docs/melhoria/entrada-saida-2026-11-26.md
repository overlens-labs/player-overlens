# Melhoria: entrada e saída da sala (26/11/2026)

Pedido da sessão area-secreta-4d (Salas de Estudos / Vila v3), com o recado do Matheus de seguir autônomo.
Branch local `melhoria/entrada-saida-sala`. **Não publicado**: nada foi enviado ao remoto nem para a Vercel.

Nenhuma tela mudou de aparência. O contrato de postMessage só ganhou uma mensagem nova (`player:preview`); as existentes continuam iguais.

## Contrato postMessage Player ↔ host (area-secreta)

Player → host (`window.parent.postMessage(msg, '*')`, só quando está em iframe):

| Mensagem | Quando | Novo? |
|---|---|---|
| `{ type: 'player:preview', roomId }` | A pré-visualização (câmera/microfone) apareceu na tela. Não dispara em troca de sala (`skipPreview=1`). | **sim** |
| `{ type: 'player:ready' }` | Fase `incall`: token obtido e a chamada renderizada. | não |
| `{ type: 'player:leave', intentional: true }` | Botão Sair na chamada, ou Voltar no preview ou no erro. | não |
| `{ type: 'player:leave' }` | O LiveKit desconectou sem ser troca de sala. | não |
| `{ type: 'player:codice:toggle' }` | Botão Códice nos controles. | não |

Host → Player:

| Mensagem | Efeito |
|---|---|
| `{ type: 'player:switch', targetRoomId }` | Troca de sala sem recarregar o iframe; o Player responde com `player:ready` quando estiver na nova. |

### Sugestão para a Antessala (vila v3)
Hoje a Antessala sai com `onLoad` do iframe, com `player:ready` ou depois de 6 s. Para a entrada pelo mapa, `player:ready` só chega **depois** do clique em Entrar; quem está no preview fica coberto até o `onLoad`/teto.
Tratar `player:preview` como sinal de saída da Antessala (o mesmo tratamento de `player:ready` para `setAbrindo(false)`, **sem** fechar o modal de transição) deixa a saída da Antessala presa ao momento em que existe algo para ver. É uma linha no listener de `player-embed.tsx`; fica a cargo da area-secreta.

**Adotado (26/11):** a area-secreta-4d aplicou isso em `feat/salas-vila-v3` (`player:preview` → `setAbrindo(false)`, sem fechar o modal de transição). O `onLoad` e o teto de 6 s seguem como reserva. As duas frentes vão juntas para aprovação do Matheus: Player `melhoria/entrada-saida-sala` + area-secreta `feat/salas-vila-v3`.

## O que mudou no Player

1. **`player:preview`** (`room-page-client.tsx`): aviso ao host quando o preview renderiza. Aditivo.
2. **A chamada não espera mais `/counts`** (`room-page-client.tsx`). Antes, `incall` só renderizava com `tokenData && sessionData`; se `/counts` atrasasse ou falhasse, a pessoa ficava num spinner eterno enquanto o host já tinha recebido `player:ready` e tirado a cobertura. Agora a chamada abre com a sala atual (prompt-âncora vem do token) e o rail se completa quando `/counts` chegar. A resposta de `/counts` também passa a ser validada (`allRooms` array), em vez de aceitar `{ error }` como dados.
3. **Saída imediata** (`room-stage.tsx`, `handleLeave`). O `/leave` deixou de ser `await`: vai com `keepalive: true` e `.catch`, e o `player:leave` é enviado na hora. Antes, um `/leave` lento segurava a pessoa na sala, e uma falha de rede rejeitava o `await` e **nunca** avisava o host (a pessoa ficava presa). Se o `/leave` falhar, o cron de heartbeat fecha a presença em até 2 min, como já acontece com aba fechada.
4. **Câmera do preview não fica acesa por engano** (`preview-gate.tsx`). `getUserMedia` é assíncrono; se a pessoa clicasse em Entrar (ou o gate desmontasse) antes da câmera responder, a stream chegava depois do cleanup e ficava viva em paralelo à do LiveKit (luz acesa, dispositivo ocupado no Windows). Agora a stream tardia é descartada, uma troca rápida de dispositivo não deixa stream órfã, e Entrar só age uma vez.
5. **Preconnect com o LiveKit** (`page.tsx`). O `wsUrl` só chega com o token, então DNS + TLS com o LiveKit entravam inteiros no tempo até a chamada. A página da sala agora emite `<link rel="preconnect">` para a origem de `LIVEKIT_URL` enquanto a pessoa está no preview.

## O que ficou de fora (e por quê)

- **Pedir o token durante o preview**: o endpoint de token faz `joinRoom` (cria presença), então pedir antes do clique colocaria a pessoa na sala sem ela ter entrado. Para isso seria preciso separar "emitir token" de "registrar presença"; é mudança de backend, não fiz.
- **Medidor de microfone no preview e escolha de microfone**: muda a interface, fica para o Matheus ver.
- **`player:error`** (erro de entrada para o host mostrar na Antessala): útil, mas só vale se a vila for usar. Fica como proposta.

## Verificação

- `npx tsc --noEmit`: ok.
- `next build`: ok.
- `eslint`: a configuração do projeto já estava quebrada na `main` (erro de serialização do plugin react no `eslintrc`), sem relação com esta mudança.
- Não testado em chamada real (precisa de sessão `live` e duas pessoas). Roteiro sugerido: entrar pelo mapa com câmera ligada e clicar Entrar rápido (luz da câmera deve apagar uma vez só); sair com a rede desligada no DevTools (deve voltar à vila na hora); bloquear `/counts` no DevTools (a chamada deve abrir mesmo assim).
