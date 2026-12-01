// Modo roda: conversa de voz (e vídeo opcional) dos espaços marcados no Mundo da area-secreta.
// Não usa sessão, sala de estudo nem study_presence: nada aqui entra na contagem das Salas.
import { NextRequest, NextResponse } from 'next/server'
import type { Room } from 'livekit-server-sdk'
import { createClient, createClientWithJwt } from '@/lib/supabase/server'
import { CAPACIDADE_CORREDOR, CAPACIDADE_SEDE, CENA_SEDE_RE, corredorValeNaCena, ehCorredor, escopoDaCena, ESPACO_SEDE_RE } from '@/lib/roda-mensagens'

export const CENA_JOGOS = 'jogos-planta'
export const DIMS_VEU = ['arcadia', 'noumenom', 'tessera', 'orbital'] as const
/** Cena do Outro lado do Véu (`veu-<dim>`) → mesa que dá acesso à roda (`jg_veu_<dim>`); null se não for uma cena do Véu. */
export const mesaDaCenaVeu = (cena: string): string | null => {
  const m = /^veu-([a-z]+)$/.exec(cena)
  return m && (DIMS_VEU as readonly string[]).includes(m[1]) ? `jg_veu_${m[1]}` : null
}

/** Espaços que o Mundo conhece. A geometria mora no Mundo; aqui só a cena e a capacidade (a sala LiveKit limita por elas). */
export const ESPACOS_RODA: Record<string, { cena: string; capacidade: number }> = {
  lago: { cena: 'exterior', capacidade: 6 },
  copa: { cena: 'cowork', capacidade: 6 },
  // Salas do Cowork (ids do Mundo, modo barra). Gate de voz (ESPACOS_GATE_VOZ, voz_roda_pode_entrar) além de membro ativo não-evento. Tela liberada (ESPACOS_COWORK_TELA).
  cowork_build: { cena: 'cowork', capacidade: 12 },
  atlas: { cena: 'cowork', capacidade: 8 },
  quatro_dimensoes: { cena: 'cowork', capacidade: 8 },
  futuro_agora: { cena: 'cowork', capacidade: 8 },
  biblioteca_ruan: { cena: 'cowork', capacidade: 6 },
  // Sede Overlens (ids espelham area-secreta-vila: mundo/sede.ts e mundo-v2/interiores-sede.ts). O gate de acesso é o do token.
  reuniao1: { cena: 'sede-nucleo', capacidade: 4 },
  reuniao2: { cena: 'sede-nucleo', capacidade: 8 },
  reuniao3: { cena: 'sede-nucleo', capacidade: 12 },
  auditorio: { cena: 'sede-auditorio', capacidade: 28 },
  // Sala de Jogos (area-secreta: mundo-v2/interiores-jogos.ts, REGIOES_RODA_JOGOS). Cena aberta a quem entra na Sala, mas o token
  // exige mentorados.jogos_roda_pode_entrar (equipe, ou flag rodas_mentorados = on): ver abrirPedidoRoda.
  jogos_sinuca: { cena: CENA_JOGOS, capacidade: 4 },
  jogos_cartas: { cena: CENA_JOGOS, capacidade: 6 },
  jogos_pista: { cena: CENA_JOGOS, capacidade: 6 },
  jogos_puzzle: { cena: CENA_JOGOS, capacidade: 4 },
  jogos_sofas: { cena: CENA_JOGOS, capacidade: 8 },
  // Outro lado do Véu (area-secreta: mundo-v2/rodas/espacos.ts): uma roda por Dimensão, na cena veu-<dim>, 6 lugares como a mesa jg_veu_<dim>.
  // O token exige mentorados.veu_roda_pode_entrar (regra de jogo_sentar + flag rodas_mentorados): ver abrirPedidoRoda.
  ...Object.fromEntries(DIMS_VEU.map(d => [`veu_${d}`, { cena: `veu-${d}`, capacidade: 6 }])),
}

/** Rodas abertas do Mundo (lago, copa e as 5 salas do Cowork) usam o gate próprio de voz (mentorados.voz_roda_pode_entrar), sem o acoplamento com Jogos. */
export const ESPACOS_GATE_VOZ = ['lago', 'copa', 'cowork_build', 'atlas', 'quatro_dimensoes', 'futuro_agora', 'biblioteca_ruan']
export const temGateDeVoz = (cena: string, espaco: string) => ESPACOS_GATE_VOZ.includes(espaco) && ESPACOS_RODA[espaco]?.cena === cena

export const salaDaRoda = (cena: string, espaco: string) => `roda_${cena}_${espaco}`

export function resolverEspaco(cena: string, espaco: string) {
  if (ehCorredor(espaco)) return corredorValeNaCena(cena) ? { espaco, cena, capacidade: CAPACIDADE_CORREDOR, sala: salaDaRoda(cena, espaco) } : null
  // Sede: salas de mídia `roda_sede-*`. Espaço nomeado em ESPACOS_RODA usa a capacidade dele; os demais seguem o padrão, com teto fixo.
  if (CENA_SEDE_RE.test(cena)) {
    if (!ESPACO_SEDE_RE.test(espaco)) return null
    const nomeado = Object.prototype.hasOwnProperty.call(ESPACOS_RODA, espaco) && ESPACOS_RODA[espaco].cena === cena ? ESPACOS_RODA[espaco] : null
    return { espaco, cena, capacidade: nomeado?.capacidade ?? CAPACIDADE_SEDE, sala: salaDaRoda(cena, espaco) }
  }
  const def = Object.prototype.hasOwnProperty.call(ESPACOS_RODA, espaco) ? ESPACOS_RODA[espaco] : null
  if (!def || def.cena !== cena) return null
  return { espaco, cena, capacidade: def.capacidade, sala: salaDaRoda(cena, espaco) }
}

/** A sala fecha sozinha pouco depois de esvaziar: é isso que destranca a conversa quando todos saem. */
export const SALA_VAZIA_S = 20
export const ADMISSAO_MS = 90_000

export interface MetaRoda { roda: true; trancada: boolean; admitidos: Record<string, number> }
export function lerMetaRoda(sala: Pick<Room, 'metadata'> | undefined | null): MetaRoda {
  const meta: MetaRoda = { roda: true, trancada: false, admitidos: {} }
  try {
    const j = JSON.parse(sala?.metadata || '{}') as Partial<MetaRoda>
    meta.trancada = j.trancada === true
    if (j.admitidos && typeof j.admitidos === 'object') for (const [k, v] of Object.entries(j.admitidos)) if (typeof v === 'number') meta.admitidos[k] = v
  } catch { /* metadata vazia ou de outra origem: destrancada */ }
  return meta
}

export const negar = (status: number, error: string, reason?: string) =>
  NextResponse.json({ error, reason }, { status, headers: { 'Cache-Control': 'no-store' } })

// Limite por pessoa, na memória da instância (melhor esforço: capacidade e tranca são conferidas na própria sala).
const janelas = new Map<string, number[]>()
export function dentroDoLimite(chave: string, max: number, janelaMs = 60_000): boolean {
  const t = Date.now(), l = (janelas.get(chave) ?? []).filter(x => t - x < janelaMs)
  if (l.length >= max) { janelas.set(chave, l); return false }
  l.push(t); janelas.set(chave, l); return true
}

const ACTIVE_STATUSES = ['ativo', 'inadimplente', 'carencia'] // mesmo whitelist do gate da area-secreta
const eventoApenas = (tier: string | null) => !!tier && tier.startsWith('evento')

/** Pergunta ao banco, com o JWT da pessoa (o client acima já o carrega), se ela entra na Sede. Qualquer erro ou resposta que não seja true nega. */
export async function sedeAutoriza(supabase: { schema: (s: string) => { rpc: (fn: string) => PromiseLike<{ data: unknown; error: unknown }> } }, escopo: 'sede' | 'equipe'): Promise<boolean> {
  try {
    const { data, error } = await supabase.schema('mentorados').rpc(escopo === 'equipe' ? 'sede_eh_equipe' : 'sede_pode_entrar')
    return !error && data === true
  } catch { return false }
}

/** Rodas da Sala de Jogos: o banco diz se a pessoa pode (jogos_pode_entrar e, para mentorado, a flag rodas_mentorados). Erro ou resposta que não seja true nega. */
export async function jogosRodaAutoriza(supabase: { schema: (s: string) => { rpc: (fn: string) => PromiseLike<{ data: unknown; error: unknown }> } }): Promise<boolean> {
  try {
    const { data, error } = await supabase.schema('mentorados').rpc('jogos_roda_pode_entrar')
    return !error && data === true
  } catch { return false }
}

/** Rodas abertas do Mundo (lago, copa, Cowork): o banco diz se a pessoa pode usar voz (mentorados.voz_roda_pode_entrar, sem argumentos, JWT dela). Erro ou resposta que não seja true nega. */
export async function vozRodaAutoriza(supabase: { schema: (s: string) => { rpc: (fn: string) => PromiseLike<{ data: unknown; error: unknown }> } }): Promise<boolean> {
  try {
    const { data, error } = await supabase.schema('mentorados').rpc('voz_roda_pode_entrar')
    return !error && data === true
  } catch { return false }
}

/** Roda do Véu: o banco diz se a pessoa pode sentar naquela mesa (e a flag das rodas). Erro ou resposta que não seja true nega. */
export async function veuRodaAutoriza(supabase: { schema: (s: string) => { rpc: (fn: string, args: { p_mesa: string }) => PromiseLike<{ data: unknown; error: unknown }> } }, mesa: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.schema('mentorados').rpc('veu_roda_pode_entrar', { p_mesa: mesa })
    return !error && data === true
  } catch { return false }
}

export interface PedidoRoda { uid: string; nome: string; espaco: string; cena: string; capacidade: number; sala: string }

/** Cabeçalho do Player, sessão (cookie ou Bearer, como no iframe), membro com acesso ativo (nunca convidado de evento) e espaço conhecido. */
export async function abrirPedidoRoda(req: NextRequest, cena: string, espaco: string): Promise<PedidoRoda | NextResponse> {
  if (!req.headers.get('X-Player-Client')) return negar(403, 'Forbidden')
  const def = resolverEspaco(cena, espaco)
  if (!def) return negar(404, 'Espaço não encontrado')
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? null
  const supabase = jwt ? createClientWithJwt(jwt) : await createClient()
  const { data: { user } } = await supabase.auth.getUser(jwt ?? undefined)
  if (!user?.email) return negar(401, 'Não autenticado')
  const { data: member } = await supabase.from('members').select('name, status, access_tier').eq('email', user.email).maybeSingle()
  const escopo = escopoDaCena(cena)
  // Convidado da Sede pode ser de tier evento: nas cenas da Sede quem decide é o convite, não o tier.
  if (!member || !ACTIVE_STATUSES.includes(member.status as string) || (escopo === 'nenhum' && eventoApenas(member.access_tier as string | null))) return negar(403, 'Acesso negado')
  if (escopo !== 'nenhum' && !(await sedeAutoriza(supabase, escopo))) return negar(403, 'Acesso negado', 'sede')
  if (cena === CENA_JOGOS && !(await jogosRodaAutoriza(supabase))) return negar(403, 'Acesso negado', 'jogos')
  if (temGateDeVoz(cena, espaco) && !(await vozRodaAutoriza(supabase))) return negar(403, 'Acesso negado', 'voz')
  const mesaVeu = mesaDaCenaVeu(cena)
  if (mesaVeu && !(await veuRodaAutoriza(supabase, mesaVeu))) return negar(403, 'Acesso negado', 'veu')
  return { uid: user.id, nome: ((member.name as string | null) ?? user.email.split('@')[0]).slice(0, 80), ...def }
}
