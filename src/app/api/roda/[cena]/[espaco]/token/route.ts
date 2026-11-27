import { NextRequest, NextResponse } from 'next/server'
import { getRoomServiceClient } from '@/lib/livekit/server'
import { mintRodaToken } from '@/lib/livekit/tokens'
import { abrirPedidoRoda, dentroDoLimite, lerMetaRoda, negar, SALA_VAZIA_S } from '@/lib/roda'
import { escopoDaCena } from '@/lib/roda-mensagens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Token de roda: sala `roda_<cena>_<espaço>`. O cadeado vale aqui, onde o token nasce:
 * trancada, só entra quem já está na sala ou quem teve o pedido aceito por alguém de dentro (admitido por 90 s).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ cena: string; espaco: string }> }) {
  const { cena, espaco } = await params
  const p = await abrirPedidoRoda(req, cena, espaco)
  if (p instanceof NextResponse) return p
  if (!dentroDoLimite(p.uid, 10)) return negar(429, 'Muitas tentativas', 'limit')
  try {
    const salas = getRoomServiceClient()
    const [sala] = await salas.listRooms([p.sala])
    const meta = lerMetaRoda(sala)
    let dentro = false, ocupantes = 0
    if (sala) {
      const ps = await salas.listParticipants(p.sala)
      dentro = ps.some(x => x.identity === p.uid); ocupantes = ps.length
    }
    if (!dentro) {
      if (ocupantes >= p.capacidade) return negar(409, 'Roda cheia', 'full')
      if (meta.trancada && !((meta.admitidos[p.uid] ?? 0) > Date.now())) return negar(403, 'Conversa trancada', 'locked')
    }
    if (!sala) await salas.createRoom({ name: p.sala, emptyTimeout: SALA_VAZIA_S, departureTimeout: SALA_VAZIA_S, maxParticipants: p.capacidade, metadata: JSON.stringify(meta) })
    const token = await mintRodaToken({ identity: p.uid, name: p.nome, roomName: p.sala, tela: escopoDaCena(p.cena) !== 'nenhum' })
    return NextResponse.json({ token, wsUrl: process.env.LIVEKIT_URL!, roomName: p.sala, expiresIn: 300 }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[roda/token]', e instanceof Error ? e.message : e)
    return negar(502, 'Áudio indisponível', 'unavailable')
  }
}
