import { NextRequest, NextResponse } from 'next/server'
import { createClient, createClientWithJwt } from '@/lib/supabase/server'
import { heartbeat } from '@/lib/presence'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ sid: string }> }
) {
  const { sid: sessionId } = await params

  // Auth — aceita cookie OU Bearer (iframe cross-domain)
  const bearerJwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? null
  const supabase = bearerJwt ? createClientWithJwt(bearerJwt) : await createClient()
  const { data: { user } } = await supabase.auth.getUser(bearerJwt ?? undefined)
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })

  // roomId é opcional: clientes novos mandam; clientes antigos (sem body) caem
  // no fallback do RPC, que reabre a última presença fechada nesta sessão.
  let roomId: string | undefined
  try {
    const body = await req.json()
    if (body && typeof body.roomId === 'string') roomId = body.roomId
  } catch {
    // sem body — cliente antigo
  }

  const result = await heartbeat({ userId: user.id, sessionId, roomId })
  return NextResponse.json(result)
}
