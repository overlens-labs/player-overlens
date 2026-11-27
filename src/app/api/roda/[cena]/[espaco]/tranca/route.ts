import { NextRequest, NextResponse } from 'next/server'
import { getRoomServiceClient } from '@/lib/livekit/server'
import { abrirPedidoRoda, ADMISSAO_MS, dentroDoLimite, lerMetaRoda, negar } from '@/lib/roda'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Cadeado da roda, na metadata da sala LiveKit (some quando a sala esvazia: todos saem, destranca).
 * Corpo: { acao: 'trancar' | 'destrancar' | 'admitir', uid? }. Só quem está na sala pode; qualquer participante pode.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ cena: string; espaco: string }> }) {
  const { cena, espaco } = await params
  const p = await abrirPedidoRoda(req, cena, espaco)
  if (p instanceof NextResponse) return p
  if (!dentroDoLimite(`tr:${p.uid}`, 20)) return negar(429, 'Muitas tentativas', 'limit')
  const corpo = (await req.json().catch(() => ({}))) as { acao?: unknown; uid?: unknown }
  if (corpo.acao !== 'trancar' && corpo.acao !== 'destrancar' && corpo.acao !== 'admitir') return negar(400, 'Ação inválida')
  try {
    const salas = getRoomServiceClient()
    const [sala] = await salas.listRooms([p.sala])
    if (!sala) return negar(404, 'Sala não encontrada', 'no_room')
    const ps = await salas.listParticipants(p.sala)
    if (!ps.some(x => x.identity === p.uid)) return negar(403, 'Só quem está na roda', 'not_in_room')
    const meta = lerMetaRoda(sala)
    const agora = Date.now()
    for (const [k, v] of Object.entries(meta.admitidos)) if (v <= agora) delete meta.admitidos[k]
    if (corpo.acao === 'admitir') {
      if (typeof corpo.uid !== 'string' || !UUID.test(corpo.uid) || corpo.uid === p.uid) return negar(400, 'uid inválido')
      meta.admitidos[corpo.uid] = agora + ADMISSAO_MS
    } else meta.trancada = corpo.acao === 'trancar'
    await salas.updateRoomMetadata(p.sala, JSON.stringify(meta))
    return NextResponse.json({ ok: true, trancada: meta.trancada }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[roda/tranca]', e instanceof Error ? e.message : e)
    return negar(502, 'Áudio indisponível', 'unavailable')
  }
}
