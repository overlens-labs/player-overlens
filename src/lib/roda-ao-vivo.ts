// Encontro da turma ao vivo, lido no servidor para fechar a roda do Auditório. Espelho da regra do Mundo (area-secreta:
// mundo-v2/telao-rodas.ts, ID_RODA_AUDITORIO) sobre a agenda `mentorados.events`: de 10 min antes do início até o fim.
// Aproximação consciente: a area-secreta casa a agenda com zoom_events e usa o horário real do Zoom (deriva); aqui vale o horário previsto.
// Falha de leitura NÃO fecha a roda (a camada do Mundo continua valendo); só uma resposta clara de "ao vivo" fecha.
import { createServiceClient } from '@/lib/supabase/server'

export const CENA_AUDITORIO = 'sede-auditorio'
export const ESPACO_AUDITORIO = 'auditorio'
export const ANTECEDENCIA_MS = 10 * 60_000

export const rodaFechadaNoEncontro = (cena: string, espaco: string) => cena === CENA_AUDITORIO && espaco === ESPACO_AUDITORIO

export interface EncontroLinha { title: string | null; event_type: string | null; start_time: string; end_time: string }

/** Mesma exclusão do getEventCategory da area-secreta: sala de estudo não é encontro da turma. */
export const ehSalaDeEstudo = (e: Pick<EncontroLinha, 'title' | 'event_type'>) => {
  const nome = (e.title ?? '').toUpperCase(), tipo = (e.event_type ?? '').toUpperCase()
  const outroTipo = ['CHECKPOINT', 'WORKSHOP', 'MASTERCLASS'].some(k => nome.includes(k) || tipo.includes(k))
  return !outroTipo && (nome.includes('SALA') || nome.includes('ESTUDO') || tipo.includes('SALA'))
}

export function haEncontroAoVivo(linhas: EncontroLinha[], agora = Date.now()): boolean {
  return linhas.some(e => {
    if (ehSalaDeEstudo(e)) return false
    const ini = new Date(e.start_time).getTime(), fim = new Date(e.end_time).getTime()
    return Number.isFinite(ini) && Number.isFinite(fim) && agora >= ini - ANTECEDENCIA_MS && agora <= fim
  })
}

let cache: { em: number; valor: boolean } | null = null
const CACHE_MS = 15_000

export async function aoVivoAgora(): Promise<boolean> {
  const t = Date.now()
  if (cache && t - cache.em < CACHE_MS) return cache.valor
  try {
    const { data, error } = await createServiceClient().schema('mentorados').from('events')
      .select('title, event_type, start_time, end_time')
      .lte('start_time', new Date(t + ANTECEDENCIA_MS).toISOString()).gte('end_time', new Date(t).toISOString()).limit(20)
    if (error) { console.error('[roda/ao-vivo]', error.code, error.message); return false }
    const valor = haEncontroAoVivo((data ?? []) as EncontroLinha[], t)
    cache = { em: t, valor }
    return valor
  } catch (e) { console.error('[roda/ao-vivo]', e instanceof Error ? e.message : e); return false }
}
