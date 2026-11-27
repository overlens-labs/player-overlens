import { NextRequest, NextResponse } from 'next/server'
import { createClientWithJwt, createServiceClient } from '@/lib/supabase/server'
import { getRoomServiceClient } from '@/lib/livekit/server'
import { dentroDoLimite, negar, sedeAutoriza } from '@/lib/roda'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Revogação de convite da Sede com a pessoa dentro: tira o convidado de todas as salas `roda_sede-*` (LiveKit removeParticipant).
 * O token LiveKit só vale para entrar; quem já está na sala continuaria ouvindo e vendo até sair.
 *
 * Quem chama: o servidor da area-secreta (ação de revogar), com o JWT de quem revogou em Authorization: Bearer.
 * Autorização: o banco confirma que o chamador é equipe da Sede (sede_eh_equipe, com o JWT dele). Quem é expulso vem do BANCO
 * (sede_uids_do_convite, só service_role e só de convite JÁ revogado), nunca do corpo: o corpo só diz qual convite.
 * Corpo: { convite: uuid }.
 */
export async function POST(req: NextRequest) {
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || null
  if (!jwt) return negar(401, 'Não autenticado')
  const supabase = createClientWithJwt(jwt)
  const { data: { user } } = await supabase.auth.getUser(jwt)
  if (!user) return negar(401, 'Não autenticado')
  if (!(await sedeAutoriza(supabase, 'equipe'))) return negar(403, 'Acesso negado', 'sede')
  if (!dentroDoLimite(`exp:${user.id}`, 30)) return negar(429, 'Muitas tentativas', 'limit')

  const corpo = (await req.json().catch(() => ({}))) as { convite?: unknown }
  if (typeof corpo.convite !== 'string' || !UUID.test(corpo.convite)) return negar(400, 'Convite inválido')

  try {
    const { data, error } = await createServiceClient().schema('mentorados').rpc('sede_uids_do_convite', { p_convite: corpo.convite })
    if (error) { console.error('[roda/expulsar] uids', error.code, error.message); return negar(502, 'Falha ao resolver o convite', 'db') }
    const uids = new Set((data as { uid: string }[] | null ?? []).map(r => r.uid))
    if (uids.size === 0) return NextResponse.json({ ok: true, removidos: 0, motivo: 'convite_nao_revogado_ou_sem_conta' }, { headers: { 'Cache-Control': 'no-store' } })

    const salas = getRoomServiceClient()
    let removidos = 0
    for (const sala of await salas.listRooms()) {
      if (!sala.name.startsWith('roda_sede-')) continue
      for (const p of await salas.listParticipants(sala.name)) {
        if (!uids.has(p.identity)) continue
        await salas.removeParticipant(sala.name, p.identity).then(() => { removidos++ }).catch(e => console.error('[roda/expulsar] remover', e instanceof Error ? e.message : e))
      }
    }
    console.log('[player.sede.expulsar]', { convite: corpo.convite, removidos })
    return NextResponse.json({ ok: true, removidos }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[roda/expulsar]', e instanceof Error ? e.message : e)
    return negar(502, 'Áudio indisponível', 'unavailable')
  }
}
