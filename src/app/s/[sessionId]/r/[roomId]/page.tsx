import { preconnect } from 'react-dom'
import { RoomPageClient } from './room-page-client'

interface Props {
  params: Promise<{ sessionId: string; roomId: string }>
}

// Abre DNS + TLS com o LiveKit enquanto a pessoa ainda está na pré-visualização.
// O wsUrl só chega com o token (depois do clique em Entrar); sem isso, o handshake
// inteiro entra no tempo até estar na chamada. A URL não é segredo: vai ao cliente no token.
function preconnectLiveKit() {
  const url = process.env.LIVEKIT_URL
  if (!url) return
  try {
    const u = new URL(url)
    u.protocol = u.protocol === 'ws:' ? 'http:' : 'https:'
    preconnect(u.origin, { crossOrigin: 'anonymous' })
  } catch {
    // URL inválida: segue sem a dica
  }
}

export default async function RoomPage({ params }: Props) {
  const { sessionId, roomId } = await params
  preconnectLiveKit()
  return <RoomPageClient sessionId={sessionId} roomId={roomId} />
}
