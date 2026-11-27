// Teste de unidade da matriz de acesso (sem banco): node --experimental-strip-types scripts/test-access.mjs
import assert from 'node:assert/strict'
import { decideRoomAccess } from '../src/lib/access.ts'

const casos = [
  [{ status: 'ativo', access_tier: 'completo' }, true],
  [{ status: 'ativo', access_tier: 'assessoria' }, true],
  [{ status: 'ativo', access_tier: null }, true],
  [{ status: 'carencia', access_tier: 'completo' }, true],
  [{ status: 'inadimplente', access_tier: 'completo' }, true],
  [{ status: 'ativo', access_tier: 'conteudo' }, false, 'tier'],
  [{ status: 'ativo', access_tier: 'evento' }, false, 'tier'],
  [{ status: 'ativo', access_tier: 'evento-aton-praxis-2026' }, false, 'tier'],
  [{ status: 'cancelado', access_tier: 'completo' }, false, 'status'],
  [{ status: 'paralisado', access_tier: 'conteudo' }, false, 'status'],
  [null, false, 'status'],
]
for (const [m, ok, reason] of casos) {
  const d = decideRoomAccess(m)
  assert.equal(d.ok, ok, JSON.stringify(m))
  if (!ok) { assert.equal(d.status, 403); assert.equal(d.reason, reason, JSON.stringify(m)) }
}
console.log(`ok: ${casos.length} casos`)
