import { NextRequest, NextResponse } from 'next/server'
import { createClient, createClientWithJwt } from '@/lib/supabase/server'
import { joinRoom, type JoinResult } from '@/lib/presence'
import { ensureRoom } from '@/lib/livekit/rooms'
import { mintJoinToken } from '@/lib/livekit/tokens'
import { decideRoomAccess } from '@/lib/access'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ sid: string; rid: string }> }
) {
  const { sid: sessionId, rid: roomId } = await params

  // Validação de header de origem
  if (!req.headers.get('X-Player-Client')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Auth — aceita cookie (padrão) ou Bearer token (fallback para iframe cross-domain)
  // createClientWithJwt passa o JWT no header global, garantindo que RLS funcione
  const bearerJwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? null
  const supabase = bearerJwt ? createClientWithJwt(bearerJwt) : await createClient()
  const { data: { user } } = await supabase.auth.getUser(bearerJwt ?? undefined)
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  // Membro: achado por e-mail (members.id NÃO é auth.users.id).
  // Matriz igual à da area-secreta: status com acesso E tier da comunidade
  // (nega 'evento*' e 'conteudo'; cookies são compartilhados entre subdomínios,
  // então o middleware de lá não protege esta rota).
  const { data: member, error: memberError } = await supabase
    .from('members')
    .select('name, status, access_tier')
    .eq('email', user.email!)
    .maybeSingle()

  // Falha da consulta não é "sem acesso": fecha (não entrega token), mas responde 500
  // para a tela mostrar "Algo deu errado. Tente novamente." em vez de "Sem acesso".
  if (memberError) {
    console.error('[token] consulta de members falhou', memberError.code)
    return NextResponse.json({ error: 'Erro ao verificar acesso' }, { status: 500 })
  }

  const access = decideRoomAccess(member)
  if (!access.ok) {
    return NextResponse.json({ error: access.error, reason: access.reason }, { status: access.status })
  }
  if (!member) return NextResponse.json({ error: 'Acesso negado', reason: 'status' }, { status: 403 })

  // Sessão
  const { data: session } = await supabase
    .schema('mentorados')
    .from('study_sessions')
    .select('id, status, scheduled_at, duration_minutes, mode')
    .eq('id', sessionId)
    .single()

  if (!session) return NextResponse.json({ error: 'Sessão não encontrada' }, { status: 404 })

  const sessionMode = (session as { mode?: string }).mode
  if (sessionMode !== 'player') {
    return NextResponse.json({ error: 'Modo inválido' }, { status: 403 })
  }

  // Janela de tempo
  const now = new Date()
  const scheduledAt = new Date(session.scheduled_at)
  const durationMinutes = (session as { duration_minutes?: number }).duration_minutes ?? 90
  const endsAt = new Date(scheduledAt.getTime() + durationMinutes * 60 * 1000 + 5 * 60 * 1000) // + 5min grace

  // 'completed' e 'cancelled' são terminais — não há como entrar.
  // 'opening' significa que a sessão ainda não foi promovida para live.
  // 'live' e 'grace' são válidos: joinRoom abaixo fecha presença anterior e insere
  // a nova atomicamente; trg_presence_joined reverte grace → live antes do commit.
  if (session.status === 'completed' || session.status === 'cancelled') {
    return NextResponse.json({ error: 'Sessão encerrada' }, { status: 410 })
  }
  if (session.status === 'opening') {
    return NextResponse.json({ error: 'Sessão ainda não abriu', reason: 'not_yet_open' }, { status: 409 })
  }

  if (now > endsAt) {
    return NextResponse.json({ error: 'Sessão encerrada' }, { status: 410 })
  }

  // Sala
  const { data: room } = await supabase
    .schema('mentorados')
    .from('study_rooms')
    .select('id, name, livekit_room_name, anchor_prompt, max_members')
    .eq('id', roomId)
    .eq('session_id', sessionId)
    .single()

  if (!room) return NextResponse.json({ error: 'Sala não encontrada' }, { status: 404 })

  const livekitRoomName = (room as { livekit_room_name?: string }).livekit_room_name ?? `sala_${room.id}`

  // Transação de presença (fecha anterior + insere nova se tem vaga)
  let joinResult: JoinResult
  try {
    joinResult = await joinRoom({ userId: user.id, sessionId, roomId })
  } catch (err) {
    console.error('[token/route] joinRoom falhou:', err)
    return NextResponse.json({ error: 'Erro ao registrar presença' }, { status: 500 })
  }

  if (!joinResult.ok) {
    if (joinResult.reason === 'full') {
      return NextResponse.json({ error: 'Sala cheia', reason: 'full' }, { status: 409 })
    }
    if (joinResult.reason === 'session_not_live') {
      return NextResponse.json({ error: 'Sessão encerrada', reason: 'session_not_live' }, { status: 410 })
    }
    return NextResponse.json({ error: 'Sala não encontrada', reason: joinResult.reason }, { status: 404 })
  }

  // Garante Room no LiveKit (idempotente)
  try {
    await ensureRoom({
      roomName: livekitRoomName,
      maxParticipants: (room as { max_members?: number }).max_members ?? 20,
      metadata: { sessionId, roomId: room.id, name: room.name },
    })
  } catch (err) {
    console.error('[token/route] ensureRoom falhou:', err)
    return NextResponse.json({ error: 'Erro ao criar sala LiveKit' }, { status: 500 })
  }

  // Minta token
  let token: string
  try {
    token = await mintJoinToken({
      identity: user.id,
      name: member.name ?? user.email!.split('@')[0],
      roomName: livekitRoomName,
      mode: 'conversa',
      sessionScheduledAt: scheduledAt,
    })
  } catch (err) {
    console.error('[token/route] mintJoinToken falhou:', err)
    return NextResponse.json({ error: 'Erro ao gerar token LiveKit' }, { status: 500 })
  }

  return NextResponse.json({
    token,
    wsUrl: process.env.LIVEKIT_URL!,
    roomName: livekitRoomName,
    anchorPrompt: (room as { anchor_prompt?: string }).anchor_prompt ?? null,
    expiresIn: 120,
  })
}
