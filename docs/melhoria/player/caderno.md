# Caderno: player

Máximo 12 lições. Ler antes de cada rodada e injetar nos briefs o que se aplica.

1. **Sonda do harness precisa provar o que o nome diz.** `nomeDaSalaVisivel` compara o texto da página com o nome LiveKit (`harness-<run>-...`, `medir-player.mjs:165,218`), não com o nome de exibição; dá `false` até no standalone, onde a captura mostra "SALA DE TESTE DO HARNESS". Antes de dar nota com uma sonda, conferir uma captura em que o resultado esperado é óbvio.

2. **Host simulado sem `<meta name="viewport">` invalida o embed em 390.** O Chromium com `isMobile` põe o host em 980 px e o iframe herda (`embed-390-n1.png`: tile de 948 x 1996). Os números de layout de `embed-390` da r0 não valem; os de tempo (`player:leave` +72 ms) valem.

3. **`title` é nome acessível pela especificação, mas não basta.** A sonda `semNomeAcessivel` ignora `title` e acusa "sem nome"; o problema real é outro: nome que não aparece no toque e estado só por cor. Medir com o nome computado (`getByRole`, snapshot de acessibilidade) e `aria-pressed`.

4. **Contagem sem duração não prova intervalo.** `heartbeats` 0 a 3 por cenário sem registrar quanto tempo durou a chamada. Gravar horário de cada evento.

5. **Fonte falsa com CPU no limite engana a medição de mídia.** Com N=8 os publicadores caem para 160x90 sozinhos, e isso passaria em "fluxo do tamanho do tile" sem `adaptiveStream`. Medir MID-01 com N=4, onde chegam 720p. O rascunho dizia que em 1440 os fluxos eram pequenos; com N=4 eram 1280x720.

6. **Critério que se resolve trocando `cover` por `contain` precisa de trava.** Recorte zero com faixas pretas ou tiles minúsculos não é melhora; LAY-02 cobra cobertura mínima da área de vídeo.

7. **A nota de base obedece à régua do próprio critério.** SEG-02 tinha nota 6 com JWT em URL medido, e a régua diz "JWT em URL = 5 ou menos". Conferir a linha "5 ou menos" antes de escrever a nota.

8. **O que o host já faz não é critério do Player.** O nome da sala dentro do iframe é do cabeçalho da area-secreta (`player-embed.tsx:153`); o Player esconde o dele de propósito. Antes de cobrar algo "dentro do iframe", abrir o `player-embed.tsx`.

9. **Desenho que mexe no contrato social é pauta, não critério.** Encolher quem está de câmera desligada parece layout, mas diz algo sobre quem escolheu não ligar; o preview promete que isso é legítimo.

10. **O gate de tier da area-secreta é mais largo que `can_read_content`.** As Salas ficam fora tanto para `evento*` quanto para `conteudo` (middleware confina os dois). O Player deve espelhar `isCommunityTier`, não só barrar evento.

11. **Queda de rede se encena pelo `livekit-client`, não pelo navegador.** `context.setOffline` não derruba o WebRTC (voltou em 0,8 s sem aviso). `room.simulateScenario('full-reconnect' | 'resume-reconnect' | 'subscriber-bandwidth')` existe no `livekit-client` instalado; precisa de gancho só fora de produção.

12. **Ação nova dentro do iframe precisa passar pelo host.** O botão "Atravessar" da espera trocava de sala com `router.replace` dentro do Player; o host (`player-embed.tsx`) só sabe da troca quando ele mesmo manda `player:switch`, e ficava com a sala antiga no cabeçalho, no seletor e no Códice. Antes de pôr no Player qualquer ação que muda de sala ou de rota, conferir no `player-embed.tsx` quem é o dono dela. Do mesmo passe: teto fixo de tiles (12) num layout novo apaga gente calada em sala de 20 e 30 lugares; olhar `max_members` e o pico histórico no banco antes de escolher um teto. E régua de tamanho é decisão de produto: a D1 virou meio-termo do Matheus em 27/11 (480/320/140 px).
