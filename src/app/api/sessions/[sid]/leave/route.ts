import { NextRequest, NextResponse } from 'next/server'
import { createClient, createClientWithJwt } from '@/lib/supabase/server'
import { leaveRoom } from '@/lib/presence'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ sid: string }> }
) {
  const { sid: sessionId } = await params

  // Auth — cookie OU Bearer (iframe cross-domain). O JWT nunca vem na URL (ia para
  // o log de acesso). Descarregamento com sendBeacon manda o token no CORPO
  // ({ roomId, at }); com Bearer o cliente usa fetch keepalive com header.
  const headerToken = req.headers.get('Authorization')?.replace('Bearer ', '') ?? null
  let bodyToken: string | null = null
  if (!headerToken) {
    try {
      const body = JSON.parse(await req.text())
      if (body && typeof body.at === 'string') bodyToken = body.at
    } catch {
      // sem corpo legível: cai no cookie
    }
  }
  const bearerJwt = headerToken ?? bodyToken

  const supabase = bearerJwt ? createClientWithJwt(bearerJwt) : await createClient()
  const { data: { user } } = await supabase.auth.getUser(bearerJwt ?? undefined)
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })

  await leaveRoom({ userId: user.id, sessionId })
  return NextResponse.json({ ok: true })
}
