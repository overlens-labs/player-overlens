import { notFound } from 'next/navigation'
import { resolverEspaco } from '@/lib/roda'
import { RodaClient } from '@/components/roda/roda-client'

interface Props { params: Promise<{ cena: string; espaco: string }> }

/** Modo roda: a faixa compacta que o Mundo embute em iframe. Fora do Mundo não faz nada útil. */
export default async function RodaPage({ params }: Props) {
  const { cena, espaco } = await params
  if (!resolverEspaco(cena, espaco)) notFound()
  return <RodaClient cena={cena} espaco={espaco} />
}
