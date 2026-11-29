// Bilhete da conversa de corredor (emitido pela area-secreta, src/lib/mundo/corredor-bilhete.ts; o formato precisa continuar igual).
//   "v1." + base64url(JSON {u: uid, c: cena, s: sala, e: expira em ms}) + "." + hex(HMAC-SHA256(segredo, "v1." + base64url))
// O segredo é MUNDO_CORREDOR_SEGREDO. Sem a variável no ambiente o Player segue como antes (ordem de deploy: area-secreta primeiro).
import { createHmac, timingSafeEqual } from 'node:crypto'

export const segredoCorredor = () => process.env.MUNDO_CORREDOR_SEGREDO || null

export function bilheteValido(segredo: string, bilhete: string | null | undefined, uid: string, cena: string, sala: string, agora = Date.now()): boolean {
  if (!bilhete || bilhete.length > 600) return false
  const [v, corpo, sel, ...resto] = bilhete.split('.')
  if (v !== 'v1' || !corpo || !sel || resto.length) return false
  const esperado = createHmac('sha256', segredo).update(`v1.${corpo}`).digest()
  const dado = Buffer.from(sel, 'hex')
  if (dado.length !== esperado.length || !timingSafeEqual(dado, esperado)) return false
  try {
    const j = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8')) as { u?: unknown; c?: unknown; s?: unknown; e?: unknown }
    return j.u === uid && j.c === cena && j.s === sala && typeof j.e === 'number' && j.e > agora
  } catch { return false }
}
