'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ParticipantTile } from '@livekit/components-react'
import { Track } from 'livekit-client'
import type { TrackReferenceOrPlaceholder } from '@livekit/components-core'
import { PromptAnchor } from './prompt-anchor'
import type { RoomCount } from '@/lib/realtime'

type TrackRef = TrackReferenceOrPlaceholder

interface RoomLite {
  id: string
  name: string
  anchor_prompt: string | null
  max_members: number
}

// Texto da interface (registro funcional). Fica aqui porque o layout é um bloco só.
const txt = {
  soVoce: 'Só você por aqui',
  pronta: 'A sala está pronta. Quando alguém chegar, aparece aqui.',
  comGente: 'Salas com gente agora',
  atravessar: 'Atravessar',
  cheia: 'Cheia',
  pessoa: (n: number) => (n === 1 ? '1 pessoa' : `${n} pessoas`),
  recolher: 'Recolher minha imagem',
  mostrar: 'Mostrar minha imagem',
  maisPessoas: (n: number) => (n === 1 ? 'Mais 1 pessoa na sala' : `Mais ${n} pessoas na sala`),
}

const GAP = 8
const ASPECTO_MIN = 1.55 // recorte máximo ~13% de uma fonte 16:9
const ASPECTO_MAX = 2.05
// Teto de tiles na grade: o mesmo do GridLayout do LiveKit (5 x 5). Abaixo dele, o que
// cabe sem tile menor que 160 x 90. Antes era 12 fixo, e com 13 ou mais (há salas de 20
// e 30 lugares, pico histórico de 18 numa sala) quem estava calado ficava sem tile.
const MAX_NA_GRADE = 25
const TILE_MIN_W = 160
const TILE_MIN_H = 90
const MAX_VISIVEIS_CELULAR = 3
const LARGURA_CELULAR = 640
const CHAVE_AUTO = 'player-self-view'

const chave = (t: TrackRef) => `${t.source}:${t.participant.identity}`
const ehMinhaCamera = (t: TrackRef) => t.participant.isLocal && t.source === Track.Source.Camera

/** Separa a própria câmera das demais tiles. */
export function separarTracks(tracks: TrackRef[]) {
  const self = tracks.find(ehMinhaCamera) ?? null
  const others = tracks.filter(t => t !== self)
  return { self, others }
}

/** Melhor grade: maximiza a área útil de tiles com proporção entre 1,55 e 2,05 (recorte limitado). */
export function calcularGrade(w: number, h: number, n: number) {
  let melhor = { cols: 1, tw: 0, th: 0, score: -1 }
  if (w <= 0 || h <= 0 || n <= 0) return melhor
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols)
    const cw = (w - (cols - 1) * GAP) / cols
    const ch = (h - (rows - 1) * GAP) / rows
    if (cw <= 0 || ch <= 0) continue
    const a = cw / ch
    let tw = cw
    let th = ch
    if (a > ASPECTO_MAX) tw = ch * ASPECTO_MAX
    else if (a < ASPECTO_MIN) th = cw / ASPECTO_MIN
    const score = tw * th * n
    if (score > melhor.score) melhor = { cols, tw: Math.floor(tw), th: Math.floor(th), score }
  }
  return melhor
}

function useTamanho<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ler = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    ler()
    const ro = new ResizeObserver(ler)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

function lerRecolhida(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_AUTO) === 'recolhida'
  } catch {
    return false
  }
}

function gravarRecolhida(v: boolean) {
  try {
    window.localStorage.setItem(CHAVE_AUTO, v ? 'recolhida' : 'aberta')
  } catch {
    /* armazenamento bloqueado: segue aberta */
  }
}

/** Quantos tiles cabem na grade sem nenhum ficar menor que 160 x 90 (até 25). */
export function capacidadeDaGrade(w: number, h: number, total: number) {
  for (let n = Math.min(total, MAX_NA_GRADE); n > 1; n--) {
    const g = calcularGrade(w, h, n)
    if (g.tw >= TILE_MIN_W && g.th >= TILE_MIN_H) return n
  }
  return Math.min(total, 1)
}

/** Ordem estável por ordem de chegada; falante fora da parte visível entra trocando de lugar com o último visível. */
function useOrdemEstavel(tracks: TrackRef[], visiveis: number) {
  const ordem = useRef<string[]>([])
  const porChave = new Map(tracks.map(t => [chave(t), t]))
  const atual = ordem.current.filter(k => porChave.has(k))
  for (const t of tracks) if (!atual.includes(chave(t))) atual.push(chave(t))
  if (atual.length > visiveis) {
    for (const t of tracks) {
      if (!t.participant.isSpeaking) continue
      const i = atual.indexOf(chave(t))
      if (i < visiveis) continue
      let alvo = -1
      for (let j = visiveis - 1; j >= 0; j--) {
        if (!porChave.get(atual[j])?.participant.isSpeaking) { alvo = j; break }
      }
      if (alvo >= 0) [atual[i], atual[alvo]] = [atual[alvo], atual[i]]
    }
  }
  ordem.current = atual
  return atual.map(k => porChave.get(k)!)
}

function Espera({
  room,
  allRooms,
  counts,
  onAtravessar,
  topo,
}: {
  room: RoomLite
  allRooms: RoomLite[]
  counts: RoomCount[]
  onAtravessar: (roomId: string) => void
  topo?: React.ReactNode
}) {
  const comGente = allRooms
    .filter(r => r.id !== room.id)
    .map(r => ({ r, n: counts.find(c => c.roomId === r.id)?.count ?? 0 }))
    .filter(x => x.n > 0)
  // Dentro do iframe da area-secreta quem troca de sala é o host (seletor + modal de
  // transição + player:switch). Trocar por aqui deixaria o host com a sala antiga no
  // cabeçalho, no seletor e no Códice; então em iframe a lista só informa.
  const podeAtravessar = typeof window === 'undefined' || window.self === window.top
  return (
    <div className="h-full w-full flex items-center justify-center px-6 overflow-y-auto" role="status">
      <div className="max-w-md w-full flex flex-col items-center text-center gap-4 my-auto py-4">
        {topo}
        <h2 className="font-display uppercase tracking-wide text-[var(--text-primary)] text-base">{txt.soVoce}</h2>
        <p className="text-sm text-[var(--text-muted)]">{txt.pronta}</p>
        {room.anchor_prompt && <PromptAnchor text={room.anchor_prompt} className="!text-sm !text-[var(--text-muted)]" />}
        {comGente.length > 0 && (
          <div className="w-full pt-2 border-t border-zinc-800">
            <p className="text-xs uppercase tracking-wider text-[var(--text-subtle)] py-3">{txt.comGente}</p>
            <ul className="flex flex-col gap-2">
              {comGente.map(({ r, n }) => (
                <li key={r.id} className="flex items-center justify-between gap-3 rounded-xs bg-[var(--surface-1)] px-3 py-2 text-sm">
                  <span className="text-[var(--text-primary)] truncate">{r.name}</span>
                  <span className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-[var(--text-muted)]">{txt.pessoa(n)}</span>
                    {n >= r.max_members ? (
                      <span className="text-xs text-[var(--text-subtle)]">{txt.cheia}</span>
                    ) : !podeAtravessar ? null : (
                      <button
                        type="button"
                        onClick={() => onAtravessar(r.id)}
                        className="min-h-[28px] px-2 text-xs text-[var(--text-primary)] underline underline-offset-2 cursor-pointer"
                      >
                        {txt.atravessar}
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function useRecolhida() {
  const [recolhida, setRecolhida] = useState(lerRecolhida)
  const alternar = useCallback((v: boolean) => {
    setRecolhida(v)
    gravarRecolhida(v)
  }, [])
  return [recolhida, alternar] as const
}

function BotaoRecolher({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={txt.recolher}
      onClick={onClick}
      className="absolute top-1 left-1 z-10 h-7 w-7 flex items-center justify-center rounded-xs bg-black/60 text-xs text-[var(--text-primary)] cursor-pointer"
    >
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

function BotaoMostrar({ onClick, className }: { onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[28px] rounded-xs bg-[var(--surface-2)] px-3 py-1 text-xs text-[var(--text-primary)] cursor-pointer ${className}`}
    >
      {txt.mostrar}
    </button>
  )
}

/** Com 2 ou mais pessoas: janela flutuante no canto inferior direito. */
function AutoFlutuante({
  track,
  estreito,
  recolhida,
  alternar,
}: {
  track: TrackRef
  estreito: boolean
  recolhida: boolean
  alternar: (v: boolean) => void
}) {
  if (recolhida) return <BotaoMostrar onClick={() => alternar(false)} className="absolute right-3 bottom-3 z-10" />
  return (
    <div
      data-autovisualizacao
      className="absolute right-3 bottom-3 z-10 rounded-sm overflow-hidden shadow-lg"
      style={estreito ? { width: 140, height: 105 } : { width: 320, height: 180 }}
    >
      <ParticipantTile trackRef={track} />
      <BotaoRecolher onClick={() => alternar(true)} />
    </div>
  )
}

/** Sozinho: cartão médio na área principal, acima do painel de espera. */
function AutoCartao({
  track,
  w,
  h,
  recolhida,
  alternar,
}: {
  track: TrackRef
  w: number
  h: number
  recolhida: boolean
  alternar: (v: boolean) => void
}) {
  if (recolhida) return <BotaoMostrar onClick={() => alternar(false)} className="" />
  const estreito = w < LARGURA_CELULAR
  const cw = estreito ? w - 48 : 480
  let ch = Math.round((cw * 9) / 16)
  if (estreito && ch > h * 0.35) {
    ch = Math.round(h * 0.35)
  }
  return (
    <div data-autovisualizacao className="relative rounded-sm overflow-hidden shrink-0" style={{ width: cw, height: ch }}>
      <ParticipantTile trackRef={track} />
      <BotaoRecolher onClick={() => alternar(true)} />
    </div>
  )
}

/**
 * Layout sem foco (D1 e D2): sozinho, espera útil e imagem própria flutuante; com 2, a outra
 * ocupa a área; de 3 em diante, grade com recorte limitado. Em celular em pé, coluna 16:9.
 */
export function StageLayout({
  tracks,
  room,
  allRooms,
  counts,
  onAtravessar,
}: {
  tracks: TrackRef[]
  room: RoomLite
  allRooms: RoomLite[]
  counts: RoomCount[]
  onAtravessar: (roomId: string) => void
}) {
  const [boxRef, { w, h }] = useTamanho<HTMLDivElement>()
  const { self, others } = separarTracks(tracks)
  const celular = w > 0 && w < LARGURA_CELULAR
  const [recolhida, alternar] = useRecolhida()
  const sozinho = !!self && others.length === 0
  const flutuante = !!self && !sozinho && (celular || others.length <= 1)
  const lista = flutuante || sozinho ? others : tracks
  const capacidade = w > 0 ? capacidadeDaGrade(w - 2 * GAP, h - 2 * GAP, lista.length) : MAX_NA_GRADE
  const visiveis = celular ? MAX_VISIVEIS_CELULAR : capacidade
  const ordenadas = useOrdemEstavel(lista, visiveis)
  const mostradas = celular ? ordenadas : ordenadas.slice(0, capacidade)
  const ocultas = ordenadas.length - mostradas.length

  let corpo: React.ReactNode = null
  if (w > 0 && mostradas.length === 0) {
    corpo = (
      <Espera
        room={room}
        allRooms={allRooms}
        counts={counts}
        onAtravessar={onAtravessar}
        topo={self ? <AutoCartao track={self} w={w} h={h} recolhida={recolhida} alternar={alternar} /> : undefined}
      />
    )
  } else if (celular) {
    const largura = w - 2 * GAP
    corpo = (
      <div className="h-full w-full overflow-y-auto scrollbar-thin p-2">
        <div className="flex flex-col gap-2 min-h-full justify-center">
          {mostradas.map(t => (
            <div key={chave(t)} style={{ width: largura, height: Math.round((largura * 9) / 16), flexShrink: 0 }}>
              <ParticipantTile trackRef={t} />
            </div>
          ))}
        </div>
      </div>
    )
  } else if (w > 0) {
    const g = calcularGrade(w - 2 * GAP, h - 2 * GAP, mostradas.length)
    corpo = (
      <div className="h-full w-full p-2 flex flex-wrap content-center justify-center" style={{ gap: GAP }}>
        {mostradas.map(t => (
          <div key={chave(t)} style={{ width: g.tw, height: g.th }}>
            <ParticipantTile trackRef={t} />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div ref={boxRef} className="h-full w-full relative">
      {corpo}
      {ocultas > 0 && (
        <p className="absolute left-3 bottom-3 z-10 rounded-xs bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]" role="status">
          {txt.maisPessoas(ocultas)}
        </p>
      )}
      {flutuante && self && <AutoFlutuante track={self} estreito={celular} recolhida={recolhida} alternar={alternar} />}
    </div>
  )
}
