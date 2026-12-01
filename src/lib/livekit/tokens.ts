import { AccessToken, TrackSource } from 'livekit-server-sdk'

export type ParticipantMode = 'conversa' | 'observar'

export interface MintTokenParams {
  identity: string         // user.id — imutável, evita duplicata de identidade
  name: string             // display name do mentorado
  roomName: string
  mode: ParticipantMode
  sessionScheduledAt: Date // nbf: token inválido antes do evento começar
}

/**
 * Minta um JWT LiveKit com TTL curto (120s).
 * Após conectado, a sessão LiveKit persiste independente do JWT.
 *
 * Claims:
 * - nbf = sessionScheduledAt (defense in depth: token inútil antes do horário)
 * - exp = now + 120s
 * - identity = user.id (LiveKit derruba duplicata de identidade)
 * - canPublish = true apenas para modo 'conversa'
 * - canPublishData = true (chat via data channels)
 */
export async function mintJoinToken(params: MintTokenParams): Promise<string> {
  const token = new AccessToken(
    process.env.LIVEKIT_API_KEY!,
    process.env.LIVEKIT_API_SECRET!,
    {
      identity: params.identity,
      name: params.name,
      ttl: 120, // segundos
    }
  )

  // nbf: não válido antes do evento começar
  const nbf = Math.floor(params.sessionScheduledAt.getTime() / 1000)
  // Apenas se o evento ainda não começou (previne token "futuro" para sessões já live)
  const now = Math.floor(Date.now() / 1000)
  if (nbf > now) {
    // @ts-expect-error — nbf não está no tipo público mas é suportado pelo SDK
    token.notBefore = nbf
  }

  token.addGrant({
    roomJoin: true,
    room: params.roomName,
    canPublish: params.mode !== 'observar',
    canSubscribe: true,
    canPublishData: true,       // chat
    canUpdateOwnMetadata: true, // troca de nome exibido
  })

  return await token.toJwt()
}

/**
 * Token admin "hidden" — entra como observador invisível.
 * Usado no dry-run e no monitor da Ana.
 */
export async function mintAdminObserverToken(params: {
  identity: string
  roomName: string
}): Promise<string> {
  const token = new AccessToken(
    process.env.LIVEKIT_API_KEY!,
    process.env.LIVEKIT_API_SECRET!,
    {
      identity: `admin_${params.identity}`,
      name: 'Observador',
      ttl: 3600, // 1h para admin
    }
  )

  token.addGrant({
    roomJoin: true,
    room: params.roomName,
    canPublish: false,
    canSubscribe: true,
    canPublishData: false,
    hidden: true, // invisível para outros participantes
  })

  return await token.toJwt()
}

/**
 * Token de roda de conversa do Mundo. TTL curto, uma sala só, assina os outros e publica só o próprio microfone e câmera; tela (com o áudio dela) só na Sede e nas salas do Cowork (`tela`, ver telaPermitidaNoEspaco).
 * Sem dados (chat), sem metadata própria, nunca oculto e nunca gravador: quem ouve aparece na lista.
 */
export async function mintRodaToken(params: { identity: string; name: string; roomName: string; tela?: boolean }): Promise<string> {
  const token = new AccessToken(process.env.LIVEKIT_API_KEY!, process.env.LIVEKIT_API_SECRET!, {
    identity: params.identity,
    name: params.name,
    ttl: 300,
  })
  token.addGrant({
    roomJoin: true,
    room: params.roomName,
    hidden: false,
    recorder: false,
    canSubscribe: true,
    canPublish: true,
    // Tela só na Sede (gate da Sede) e nas salas do Cowork (tela: true). Lago, Copa, corredores, Jogos e Véu seguem só voz e câmera.
    canPublishSources: params.tela
      ? [TrackSource.MICROPHONE, TrackSource.CAMERA, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO]
      : [TrackSource.MICROPHONE, TrackSource.CAMERA],
    canPublishData: false,
    canUpdateOwnMetadata: false,
  })
  return await token.toJwt()
}
