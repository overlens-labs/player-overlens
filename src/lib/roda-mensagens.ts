// Contrato postMessage entre o Mundo (pai) e o Player em modo roda (iframe). Toda mensagem tem `type` com prefixo "roda:".
// O Player só aceita comandos de window.parent e de uma origem permitida, e só responde a essa origem (nunca '*').
//
// Mundo -> Player:
//   roda:conectar                      abre a mídia (o Mundo manda quando há 2 ou mais pessoas na roda)
//   roda:desconectar                   fecha a mídia (5 s depois de sair da roda)
//   roda:info { pessoas: [{ uid, nome, foto }] }   quem está na roda segundo o Mundo (foto = data:image/png;base64, estilizada)
//   roda:bilhete { bilhete }           conversa de corredor: bilhete renovado (a area-secreta emite; vale 90 s). Também vai no hash como #bl=
//   roda:silenciar { uids }            uids bloqueados por quem está na roda: o Player não assina o áudio deles (lista completa; vazia = reassina)
//   roda:admitir { uid }               um pedido de entrada foi aceito por quem está dentro
// Modo barra (Gather): URL com `modo=barra` na query OU no hash (o hash já leva #at=&rt=). A roda vira uma barra de 56 px com mic, câmera,
//   tela e sair, que existe mesmo antes da conexão (a mídia sobe preguiçosa) e nasce com mic e câmera fechados. Nenhuma mensagem nova:
//   `roda:tela {expandida}` já pede ao Mundo para crescer o iframe até o palco, e `roda:sair` sai da roda.
// Player -> Mundo:
//   roda:pronta                        o iframe carregou e autenticou
//   roda:estado { conexao, ouvindo, mic, cam, erro? }   conexao: idle | conectando | conectada | indisponivel | trancada | cheia
//   roda:falando { uids }              quem está falando agora (balão no Mundo)
//   roda:tranca { valor }              estado do cadeado da sala (metadata), a cada mudança
//   roda:admitido { uid, ok }          resposta a roda:admitir
//   roda:sair                          a pessoa apertou Sair da roda
//   roda:tela { ativa, por, expandida } alguém compartilha a tela na roda (aditivo). `por` = uid de quem compartilha (ou null);
//                                      `expandida` = a faixa virou palco (ocupa a área útil do iframe, que o Mundo pode ampliar);
//                                      volta a { ativa:false, por:null, expandida:false } quando a tela some ou a roda fecha

export type ConexaoRoda = 'idle' | 'conectando' | 'conectada' | 'indisponivel' | 'trancada' | 'cheia'
export interface PessoaInfo { uid: string; nome: string; foto: string | null }

export function origensPermitidas(): string[] {
  const l = [process.env.NEXT_PUBLIC_AREA_SECRETA_URL, ...(process.env.NEXT_PUBLIC_RODA_ORIGENS ?? '').split(',')]
  const o: string[] = []
  for (const u of l) { try { if (u && u.trim()) o.push(new URL(u.trim()).origin) } catch { /* ignora */ } }
  return o
}

export const fotoValida = (f: unknown): f is string => typeof f === 'string' && f.length < 40_000 && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(f)

/**
 * Conversa de corredor (Mundo v2): grupo formado por proximidade fora dos espaços marcados. O id é cunhado no cliente
 * (12 hex aleatórios, nunca derivados de uids) e só circula no canal privado do Mundo. O servidor não vê posições: aceita
 * `corredor-<12 hex>` de quem pode entrar no mundo (mesma checagem das rodas), só nas cenas abertas, com teto de 8.
 * Com MUNDO_CORREDOR_SEGREDO no ambiente, o token também exige o bilhete (X-Roda-Bilhete) que a area-secreta emite depois de o banco
 * confirmar a proximidade (src/lib/corredor-bilhete.ts). Sem a variável, vale o comportamento antigo. A trancada continua valendo aqui.
 */
export const CORREDOR_RE = /^corredor-[0-9a-f]{12}$/
export const CAPACIDADE_CORREDOR = 8
export const CENAS_CORREDOR = ['exterior', 'cowork', 'sede-recinto', 'sede-recepcao', 'sede-nucleo']

/**
 * Sede Overlens: cenas `sede-*` são privadas. O Player só emite token (e só mexe no cadeado) se o banco disser que a pessoa pode
 * entrar (mentorados.sede_pode_entrar: equipe ou convite válido), chamado com o JWT dela. Cenas só da equipe (núcleo, câmara)
 * exigem mentorados.sede_eh_equipe. Sem resposta clara do banco, nega. Os ids das cenas só da equipe espelham a area-secreta
 * (src/lib/mundo/sede.ts) e são provisórios até os interiores fecharem.
 */
export const CENAS_SEDE_SO_EQUIPE = ['sede-nucleo', 'sede-camara']
export const CENA_SEDE_RE = /^sede-[a-z0-9]{1,24}$/
export const ESPACO_SEDE_RE = /^[a-z0-9_]{1,40}$/
export const CAPACIDADE_SEDE = 8
export type EscopoSede = 'nenhum' | 'sede' | 'equipe'
export const escopoDaCena = (cena: string): EscopoSede => (CENAS_SEDE_SO_EQUIPE.includes(cena) ? 'equipe' : cena.startsWith('sede-') ? 'sede' : 'nenhum')
/**
 * Compartilhar tela por lugar. Sede (qualquer cena `sede-*`, já atrás do gate da Sede) e as salas do Cowork abaixo. Fica de fora tudo que é
 * aberto e sem moderação: lago, copa, corredores, Sala de Jogos e Véu. Quem decide o grant do token e o botão do cliente é esta função.
 */
export const ESPACOS_COWORK_TELA = ['cowork_build', 'atlas', 'quatro_dimensoes', 'futuro_agora', 'biblioteca_ruan'] as const
export const telaPermitidaNoEspaco = (cena: string, espaco: string): boolean =>
  escopoDaCena(cena) !== 'nenhum' || (cena === 'cowork' && (ESPACOS_COWORK_TELA as readonly string[]).includes(espaco))
export const ehCorredor = (espaco: string) => CORREDOR_RE.test(espaco)
/** Conversa de corredor vale nas cenas abertas e nas cenas da Sede (a autorização da Sede é conferida no token). */
export const corredorValeNaCena = (cena: string) => CENAS_CORREDOR.includes(cena) || CENA_SEDE_RE.test(cena)
