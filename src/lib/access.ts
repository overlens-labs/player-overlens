// Matriz de acesso do Player. Espelha a area-secreta:
//   src/lib/access-status.ts (ACTIVE_STATUSES) e src/lib/access-tier.ts (isCommunityTier).
// Função pura: a decisão fica testável sem banco.

export const ACTIVE_STATUSES = ['ativo', 'inadimplente', 'carencia'] as const

export function isActiveStatus(status: string | null | undefined): boolean {
  return typeof status === 'string' && (ACTIVE_STATUSES as readonly string[]).includes(status)
}

// Só conteúdo: confinado às rotas de aula, sem comunidade.
export function isContentOnly(tier: string | null | undefined): boolean {
  return tier === 'conteudo'
}

// Convidado do evento presencial: 'evento' (legado) ou 'evento-<edição>'.
export function isEventOnly(tier: string | null | undefined): boolean {
  return typeof tier === 'string' && tier.startsWith('evento')
}

// Membro pleno da comunidade ('completo', 'assessoria', tier nulo).
export function isCommunityTier(tier: string | null | undefined): boolean {
  return !isContentOnly(tier) && !isEventOnly(tier)
}

export type AccessDecision =
  | { ok: true }
  | { ok: false; status: 403; reason: 'status' | 'tier'; error: string }

export const TIER_DENIED_MESSAGE =
  'As Salas de Estudos são da comunidade Vanguarda. O seu acesso não inclui este espaço.'

export function decideRoomAccess(
  member: { status?: string | null; access_tier?: string | null } | null
): AccessDecision {
  if (!member || !isActiveStatus(member.status)) {
    return { ok: false, status: 403, reason: 'status', error: 'Acesso negado' }
  }
  if (!isCommunityTier(member.access_tier)) {
    return { ok: false, status: 403, reason: 'tier', error: TIER_DENIED_MESSAGE }
  }
  return { ok: true }
}
