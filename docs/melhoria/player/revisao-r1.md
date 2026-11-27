# Revisão adversarial da rodada 1: Player

27/11/2026. Passo 5 da skill `/melhoria`. Entrada: `criterios.md`, `caderno.md`, `refutacao-r0.md`, `medicao-r1/medicao-r1.md`, `rodadas.md`, `git diff labs/main...HEAD -- src` (ed5b2b0 contra f4352df, 18 arquivos). Verificação: `npx tsc --noEmit` limpo, `next build` ok (env de `../player-overlens/env.local`), `scripts/test-access.mjs` 11 casos ok, harness em `next start -p 3011` (N=1, 2, 3 em 1440 e 390, standalone e embed, mais uma sonda de recolher e recarregar; depois da correção, N=1, 2, 4 standalone). Saídas em `revisao-r1/medicao.json` e `revisao-r1/pos-correcao/`. Nenhuma escrita em `study_presence` (rotas interceptadas), contas `mundo-teste`, servidor e navegadores encerrados. Consultas ao banco só de leitura.

## 1. LAY-01 com a régua nova (decisão do Matheus)

D1 e LAY-01 reescritos em `criterios.md`: sozinho, cartão de ~480 px em 1440 (12 a 15% da área) e ~35% da altura em 390; com 2 ou mais, flutuante de ~320 px em 1440 e ~140 px em 390; recolhível.

| Ponto | Medido | Régua | |
|---|---|---|---|
| N=1, 1440 | 480 x 270; 11,2% (standalone), 10,7% (embed) | ~480 px, 12 a 15% | largura certa, área 1 ponto abaixo |
| N=1, 390 | 326 x 183; 183 / 736 = **24,9% da altura** (23,6% embed) | ~35% | **fora**: o cartão é 16:9 e limitado pela largura; 35% pede cartão mais alto (4:3 ou retrato) |
| N=2, 1440 | 320 x 180 (5%) | ~320 px | ok |
| N=2, 390 | 140 x 105 | ~140 px | ok |
| N=3, 1440 | autovisualização na grade, 3 tiles de 700 x 364 | grade | ok (medido nesta revisão) |
| Recolher | clique esconde, grava `player-self-view=recolhida`, recarregar volta recolhida (1440 e 390) | persiste | ok (medido nesta revisão) |
| Espera | frase, prompt-âncora; salas com gente só no código (o mock tem uma sala) | presentes | ok |

**Nota: 7** (mesma da r1, motivo trocado). O que falta para 9: cartão de 390 sozinho mais alto (~258 px). Bônus de fazer isso: celular de verdade publica 9:16 em pé, e o cartão 16:9 com `cover` corta cerca de 2/3 de uma imagem em retrato (o harness só tem fonte 16:9; risco não medido).

## 2. Notas derrubadas

| Critério | r1 | Revisão | Por quê |
|---|---|---|---|
| LAY-02 | 8 | **7** | N=3 nunca tinha sido medido: em 390 a cobertura é 0,553, abaixo do mínimo de 0,6 do próprio critério (`revisao-r1/medicao.json`, standalone-390 N=3). A autovisualização de 140 x 105 (4:3) perde 25% em 390. E o teto fixo de 12 tiles apagava gente (seção 3); corrigido, mas sem medida acima de N=8. |
| CEL-02 | 7 | **6** | O nome do botão de fixar é posto por script: `MutationObserver` no `body` inteiro por toda a chamada (`room-stage.tsx`, efeito "rotular"), depende de classes internas do LiveKit (`.lk-focus-toggle-button`, `.lk-participant-name`), escreve uma vez e nunca atualiza (se o nome chega depois, fica "Fixar participante"). O "Mais" expõe `aria-pressed` e `aria-haspopup="menu"` ao mesmo tempo (semântica conflitante). axe e Tab seguem sem rodar. |

Mantidas, conferidas: LAY-03 9, LAY-04 8, ES-01 6, ES-02 8, CTL-01 9, MID-01 9, CEL-01 9, MARCA-01 9, SEG-01 8, SEG-02 8, ROB-01 6. Placar: **5 de 14 com 9 ou mais** (inalterado).

## 3. Regressões achadas

Corrigidas em `4899b51` (por caminho, sem push):

1. **Grade cortava em 12 tiles.** `MAX_NA_GRADE = 12` fixo em `stage-layout.tsx`; da 13ª pessoa em diante só "Mais N pessoas na sala", sem rolagem nem página; quem está calado nunca aparece. O `GridLayout` antigo paginava. No banco: salas de 30 (Jardim das Ideias), 20 (Sala Nexialista) e 12 lugares; pico histórico de 18 presenças simultâneas numa sala. Agora a capacidade é adaptativa até 25 (o 5 x 5 do LiveKit), sem tile menor que 160 x 90 (1440: 25 tiles de 278 x 151; janela de 1008 x 480: 24 de 161 x 104). Só a sala de 30 lotada ainda esconde gente.
2. **"Atravessar" da espera trocava de sala por dentro do iframe.** `handleAtravessar` faz `router.replace` no Player; o host de produção (`area-secreta/src/components/study-group/player-embed.tsx`) só atualiza `activeRoomId` quando ele mesmo manda `player:switch`. Resultado: cabeçalho, seletor e Códice da area-secreta com a sala antiga. Em iframe o botão some e a lista só informa; no avulso continua.
3. **Falha da consulta de `members` virava "Sem acesso a este encontro."** Fail-closed estava certo, a mensagem não. Agora responde 500 e a tela mostra "Algo deu errado. Tente novamente." (`token/route.ts`).

Não corrigidas (pauta):

4. **Retrato no celular.** Cartão sozinho (16:9), flutuante (4:3) e coluna (16:9) usam `cover`; câmera de celular em pé publica 9:16. Antes também cortava (o `GridLayout` também usava `cover`), então não piora, mas é o caso mais comum no celular e nada mede.
5. **Auto-fixar da tela passa por cima de um pino manual**, e ao parar o compartilhamento limpa o pino, mesmo que a pessoa tenha fixado outra coisa. Isso já existia antes.
6. **Sair não espera o `/leave`** (keepalive). Fica mais rápido e não prende ninguém. Existe uma corrida teórica: `leaveRoom` fecha toda a presença da sessão, e um `/leave` atrasado poderia fechar uma entrada nova feita logo depois; na prática a entrada leva segundos (pré-visualização e clique), e o heartbeat recria a presença.
7. **Carência vencida.** O Player não olha `access_expires_at`; o cron vira `cancelado` em até 1 minuto. Isso já existia e a janela é pequena.

## 4. Conferências que passaram

**Acesso.** O membro é achado por `email` (`.maybeSingle()`), e não há comparação de `members.id` com `auth.uid()` no diff. A matriz (`lib/access.ts`) deixa entrar `ativo`, `inadimplente` e `carencia` com tier `completo`, `assessoria` ou nulo, e nega `conteudo` e `evento*`. No banco hoje: 198 membros entram (166 cliente completo, 21 equipe, 8 inadimplentes, 3 assessoria); 36 são barrados (23 `evento-aton-praxis-2026`, 13 `conteudo`). **Nenhum dos 36 tem presença registrada nas Salas**: as 26 pessoas que já usaram são todas `completo`. A D3 não tira ninguém que usa hoje.

**Presença.**
- `/leave` agora lê o JWT do header ou do corpo, nunca da URL.
- Um cliente antigo em cache que mande `?at=` cai no cookie (mesmo site) ou em 401. Nesse caso a presença fecha pelo cron em 2 minutos: aceitável na janela de deploy.
- Uma saída por descarregamento: só `pagehide`, com a trava `sent`, que é rearmada no `pageshow` quando a página volta do bfcache.
- Aba oculta não chama `/leave`.
- O heartbeat bate na hora ao voltar à aba se passaram 30 s ou mais.
- Trocar de sala continua sem `/leave`.
- Medido: heartbeat a cada 30 s, permanência de 94 s.

**Contrato com a area-secreta.**
- Mensagens: `player:ready`, `player:leave {intentional}`, `player:codice:toggle` e `player:switch` estão intactas. `player:preview` é nova e só aditiva: o host de produção a ignora e a Vila a usa.
- Autenticação pelo hash, que é limpo depois da leitura.
- Nada navega o iframe para fora; o único `router.push` para `/s/` é do modo avulso.
- O modo `/roda` não foi tocado. Nenhum arquivo de roda mudou, e as regras novas de CSS miram `.lk-*`, que a roda não usa.

**Áudio.** As únicas mudanças em `roomOptions` são `adaptiveStream` e `dynacast`. `audioCaptureDefaults` e `publishDefaults.audioPreset` estão iguais. O auto-fixar exige faixa assinada; para a tela local, `isSubscribed` equivale a ter faixa, então quem compartilha também vê a própria tela em foco.

**Chat.** O registro compartilhado é seguro: o `Subject` do LiveKit é por sala, as mensagens próprias entram nele, e ele só é destruído no `Disconnected`.

**Marca.** Nenhum travessão ou emoji nas linhas adicionadas fora de comentários. Não sobrou inglês visível ("Chat" é o termo em uso). Nenhum termo proibido.

## 5. Riscos para os mentorados

O Player é o das Salas de todos, inclusive das antigas.

- **Melhora clara:**
  - Quem fica sozinho deixa de ser engolido pela própria imagem.
  - O chat passa a existir no celular.
  - O aviso de queda aparece dentro do iframe.
  - Os erros deixam de mostrar o status HTTP.
- **Pode piorar e nada mede:**
  - `adaptiveStream` e `dynacast` em Safari e iOS reais. Com a aba oculta o vídeo pausa, e há um atraso curto ao voltar.
  - A imagem de celular em retrato (item 4).
  - Salas com mais de 8 pessoas: o harness para em 8, e a capacidade até 25 só foi calculada, não renderizada.

## 6. Veredito

**Seguro publicar para todos: sim, com condições.**

1. Publicar com `4899b51` (sem ele, salas acima de 12 perdem gente, e quem clicar em "Atravessar" dentro do iframe fica com o host fora de sincronia).
2. Antes de anunciar, fazer uma sessão real com 3 pessoas, uma delas num iPhone com Safari. Conferir:
   - eco com caixinha de som;
   - compartilhamento de tela vindo do desktop;
   - troca de sala pelo seletor do host;
   - Sair;
   - a presença some do mapa em até 2 minutos.
3. Publicar fora do horário de encontro. Reverter é voltar `labs/main` para f4352df.
4. Seguem como pauta, sem bloquear a publicação: o cartão de 390 sozinho mais alto (LAY-01 a 9) e o retrato 9:16.
