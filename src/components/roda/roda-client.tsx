'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  RoomAudioRenderer, VideoTrack, isTrackReference, useAudioPlayback, useConnectionState,
  useLocalParticipant, useParticipants, useRoomContext, useTracks,
} from '@livekit/components-react'
import { AudioPresets, ConnectionState, RoomEvent, Track, VideoPresets } from 'livekit-client'
import type { RoomOptions } from 'livekit-client'
import { createClient } from '@/lib/supabase/client'
import { ehCorredor, fotoValida, origensPermitidas, type ConexaoRoda, type PessoaInfo } from '@/lib/roda-mensagens'
import { RodaFaixa, type PessoaFaixa } from './roda-faixa'

const LiveKitRoom = dynamic(() => import('@livekit/components-react').then(m => m.LiveKitRoom), { ssr: false })

// Mesma regra do Player das Salas: o iframe não recebe cookies, então o JWT vem no hash (#at=...&rt=...) e fica em memória.
// sessionStorage é só reserva (o Safari bloqueia em iframe cross-origin).
let _bearer: string | null = null

// Áudio de fala: mono, 24 kbps, DTX, AEC/NS/AGC. Vídeo em simulcast baixo (teto 360p). Krisp nunca é padrão: não entra aqui.
const OPCOES: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  audioCaptureDefaults: { autoGainControl: { ideal: true }, echoCancellation: { ideal: true }, noiseSuppression: { ideal: true }, channelCount: 1, sampleRate: { ideal: 16000 } },
  videoCaptureDefaults: { resolution: VideoPresets.h360.resolution },
  publishDefaults: { audioPreset: AudioPresets.speech, dtx: true, red: true, simulcast: true, videoSimulcastLayers: [VideoPresets.h180] },
}

interface Rep { conectada: boolean; ouvindo: boolean; mic: boolean; cam: boolean }

/** Dentro da sala LiveKit: junta quem está conectado com a lista do Mundo e fala com o Mundo (falando, cadeado, estado). */
function RodaConectada({ titulo, info, meuId, trancada, aoRep, aoFalando, aoTranca, aoMic, aoCam, aoAlternarTranca, aoSair, aviso, pendTranca }: {
  titulo?: string; info: PessoaInfo[]; meuId: string | null; trancada: boolean; aviso: string | null
  aoRep: (r: Rep) => void; aoFalando: (uids: string[]) => void; aoTranca: (v: boolean) => void
  aoMic: () => void; aoCam: () => void; aoAlternarTranca: () => void; aoSair: () => void
  pendTranca: React.MutableRefObject<boolean>
}) {
  const room = useRoomContext()
  const estadoCx = useConnectionState()
  const { canPlayAudio, startAudio } = useAudioPlayback()
  const { isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant()
  const participantes = useParticipants()
  const cameras = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }], { onlySubscribed: false })
  const conectada = estadoCx === ConnectionState.Connected
  const fotos = useMemo(() => new Map(info.map(i => [i.uid, i])), [info])

  useEffect(() => { aoRep({ conectada, ouvindo: conectada && canPlayAudio, mic: isMicrophoneEnabled, cam: isCameraEnabled }) }, [conectada, canPlayAudio, isMicrophoneEnabled, isCameraEnabled, aoRep])

  // quem está falando (balão no Mundo) e o cadeado (metadata da sala: vale para todos que estão dentro)
  useEffect(() => {
    const falando = () => aoFalando([room.localParticipant, ...room.remoteParticipants.values()].filter(p => p.isSpeaking).map(p => p.identity))
    const meta = () => { try { aoTranca(JSON.parse(room.metadata || '{}').trancada === true) } catch { aoTranca(false) } }
    room.on(RoomEvent.ActiveSpeakersChanged, falando); room.on(RoomEvent.RoomMetadataChanged, meta)
    if (conectada) meta()
    return () => { room.off(RoomEvent.ActiveSpeakersChanged, falando); room.off(RoomEvent.RoomMetadataChanged, meta); aoFalando([]) }
  }, [room, conectada, aoFalando, aoTranca])

  // quem apertou o cadeado antes de a mídia abrir: executa assim que conecta
  useEffect(() => { if (conectada && pendTranca.current) { pendTranca.current = false; aoAlternarTranca() } }, [conectada, pendTranca, aoAlternarTranca])

  const pessoas: PessoaFaixa[] = useMemo(() => {
    const vistos = new Set<string>()
    const lista: PessoaFaixa[] = participantes.map(p => {
      vistos.add(p.identity)
      const ref = cameras.find(t => t.participant.identity === p.identity)
      const video = ref && isTrackReference(ref) && ref.publication.isSubscribed !== false && p.isCameraEnabled
        ? <VideoTrack trackRef={ref} />
        : null
      return { uid: p.identity, nome: fotos.get(p.identity)?.nome ?? p.name ?? 'Alguém', foto: fotos.get(p.identity)?.foto ?? null, eu: p.identity === meuId, falando: p.isSpeaking, mic: p.isMicrophoneEnabled, video }
    })
    for (const i of info) if (!vistos.has(i.uid)) lista.push({ uid: i.uid, nome: i.nome, foto: i.foto, eu: i.uid === meuId, falando: false, mic: false, video: null })
    return lista.sort((a, b) => Number(b.eu) - Number(a.eu))
  }, [participantes, cameras, fotos, info, meuId])

  return (
    <>
      <RodaFaixa conexao={conectada ? 'conectada' : 'conectando'} pessoas={pessoas} mic={isMicrophoneEnabled} cam={isCameraEnabled} trancada={trancada} ouvindo={canPlayAudio}
        ocupado={!conectada} titulo={titulo} avisoPermissao={aviso} onMic={aoMic} onCam={aoCam} onTranca={aoAlternarTranca} onOuvir={() => { void startAudio() }} onSair={aoSair} />
      <RoomAudioRenderer />
    </>
  )
}

export function RodaClient({ cena, espaco }: { cena: string; espaco: string }) {
  const embutido = typeof window !== 'undefined' && window.self !== window.top
  const origens = useMemo(() => origensPermitidas(), [])
  const origemPai = useRef<string | null>(null)
  const [authPronta, setAuthPronta] = useState(false)
  const [bearer, setBearer] = useState<string | null>(null)
  const [meuId, setMeuId] = useState<string | null>(null)
  const [info, setInfo] = useState<PessoaInfo[]>([])
  const [quer, setQuer] = useState(false)
  const [conexao, setConexao] = useState<ConexaoRoda>('idle')
  const [cx, setCx] = useState<{ token: string; wsUrl: string } | null>(null)
  const [prefer, setPrefer] = useState({ mic: false, cam: false })
  const [trancada, setTrancada] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [rep, setRep] = useState<Rep>({ conectada: false, ouvindo: false, mic: false, cam: false })
  const encerrando = useRef(false)
  const pendTranca = useRef(false)
  const bearerRef = useRef<string | null>(null)
  bearerRef.current = bearer

  const titulo = ehCorredor(espaco) ? 'Conversa de corredor' : undefined
  const base = `/api/roda/${encodeURIComponent(cena)}/${encodeURIComponent(espaco)}`
  const cab = useCallback((): HeadersInit => ({ 'X-Player-Client': '1', 'Content-Type': 'application/json', ...(bearerRef.current ? { Authorization: `Bearer ${bearerRef.current}` } : {}) }), [])

  const enviar = useCallback((msg: Record<string, unknown>) => {
    if (!embutido) return
    const alvos = origemPai.current ? [origemPai.current] : origens // antes da primeira mensagem do Mundo, tenta as origens permitidas
    for (const o of alvos) { try { window.parent.postMessage(msg, o) } catch { /* origem não confere: descartado */ } }
  }, [embutido, origens])

  // autenticação: hash #at=&rt= (iframe) ou o que já está em memória
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1)), at = h.get('at'), rt = h.get('rt')
    const stored = at ?? _bearer ?? (() => { try { return sessionStorage.getItem('player-bearer') } catch { return null } })()
    if (!stored) { setAuthPronta(true); return }
    _bearer = stored; setBearer(stored)
    try { sessionStorage.setItem('player-bearer', stored) } catch { /* ITP */ }
    const sb = createClient()
    sb.auth.setSession({ access_token: stored, refresh_token: rt ?? '' })
      .then(r => setMeuId(r.data.session?.user.id ?? null))
      .finally(() => { if (at) window.history.replaceState({}, '', window.location.pathname + window.location.search); setAuthPronta(true) })
  }, [])

  useEffect(() => { document.documentElement.dataset.roda = '1'; return () => { delete document.documentElement.dataset.roda } }, [])
  useEffect(() => { if (authPronta) enviar({ type: 'roda:pronta' }) }, [authPronta, enviar])

  const fechar = useCallback((c: ConexaoRoda = 'idle') => {
    encerrando.current = true
    setCx(null); setQuer(false); setPrefer({ mic: false, cam: false }); setRep({ conectada: false, ouvindo: false, mic: false, cam: false }); setConexao(c)
  }, [])

  // token sob demanda (conexão preguiçosa): só quando o Mundo manda conectar ou a pessoa liga mic, câmera ou cadeado
  useEffect(() => {
    if (!quer || cx || !authPronta) return
    let vivo = true
    setConexao('conectando'); encerrando.current = false
    fetch(`${base}/token`, { method: 'POST', headers: cab() }).then(async r => {
      if (!vivo) return
      if (r.ok) { const j = await r.json(); setCx({ token: j.token, wsUrl: j.wsUrl }); setConexao('conectada'); return }
      const j = await r.json().catch(() => ({})) as { reason?: string }
      fechar(j.reason === 'locked' ? 'trancada' : j.reason === 'full' ? 'cheia' : 'indisponivel')
    }).catch(() => { if (vivo) fechar('indisponivel') })
    return () => { vivo = false }
  }, [quer, cx, authPronta, base, cab, fechar])

  // estado para o Mundo
  // 'conectada' só quando a sala LiveKit conectou de fato (o token chegar não basta: o cadeado exige estar na sala)
  const conexaoReal: ConexaoRoda = cx && conexao === 'conectada' && !rep.conectada ? 'conectando' : conexao
  useEffect(() => { enviar({ type: 'roda:estado', conexao: conexaoReal, ouvindo: rep.ouvindo, mic: rep.mic, cam: rep.cam }) }, [conexaoReal, rep, enviar])
  const aoFalando = useCallback((uids: string[]) => enviar({ type: 'roda:falando', uids }), [enviar])
  const aoTranca = useCallback((v: boolean) => { setTrancada(v); enviar({ type: 'roda:tranca', valor: v }) }, [enviar])

  const chamar = useCallback(async (acao: 'trancar' | 'destrancar' | 'admitir', uid?: string) => {
    const r = await fetch(`${base}/tranca`, { method: 'POST', headers: cab(), body: JSON.stringify({ acao, uid }) })
    return r.ok
  }, [base, cab])

  const alternarTranca = useCallback(() => {
    if (!cx) { pendTranca.current = true; setQuer(true); return }
    const acao = trancada ? 'destrancar' : 'trancar'
    setTrancada(!trancada)
    void chamar(acao).then(ok => { if (!ok) { setTrancada(trancada); setAviso('Não foi possível trancar agora. Tente de novo.') } else setAviso(null) })
  }, [cx, trancada, chamar])

  // comandos do Mundo: só de window.parent e de origem permitida
  useEffect(() => {
    const ao = (e: MessageEvent) => {
      if (e.source !== window.parent || !origens.includes(e.origin)) return
      const d = e.data as { type?: unknown; pessoas?: unknown; uid?: unknown } | null
      if (!d || typeof d.type !== 'string' || !d.type.startsWith('roda:')) return
      origemPai.current = e.origin
      if (d.type === 'roda:conectar') setQuer(true)
      else if (d.type === 'roda:desconectar') fechar('idle')
      else if (d.type === 'roda:info' && Array.isArray(d.pessoas)) {
        setInfo((d.pessoas as unknown[]).slice(0, 24).flatMap(x => {
          const p = x as { uid?: unknown; nome?: unknown; foto?: unknown }
          return typeof p.uid === 'string' && typeof p.nome === 'string' ? [{ uid: p.uid, nome: p.nome.slice(0, 80), foto: fotoValida(p.foto) ? p.foto : null }] : []
        }))
      } else if (d.type === 'roda:admitir' && typeof d.uid === 'string') {
        const uid = d.uid
        void chamar('admitir', uid).then(ok => enviar({ type: 'roda:admitido', uid, ok }))
      }
    }
    window.addEventListener('message', ao)
    return () => window.removeEventListener('message', ao)
  }, [origens, fechar, chamar, enviar])

  // Safari e iOS: a permissão só sai com gesto direto. Pede a mídia no próprio clique, solta, e o LiveKit publica ao conectar.
  async function permissao(tipo: 'mic' | 'cam') {
    try {
      const s = await navigator.mediaDevices.getUserMedia(tipo === 'mic' ? { audio: true } : { video: true })
      s.getTracks().forEach(t => t.stop()); setAviso(null); return true
    } catch {
      setAviso(tipo === 'mic' ? 'Permita o microfone no navegador para falar.' : 'Permita a câmera no navegador para aparecer.'); return false
    }
  }
  const ligarOuDesligar = useRef<{ mic: () => void; cam: () => void }>({ mic: () => {}, cam: () => {} })
  const abrirCom = async (tipo: 'mic' | 'cam') => { if (await permissao(tipo)) { setPrefer(p => ({ ...p, [tipo]: true })); setQuer(true) } }

  const sair = () => { enviar({ type: 'roda:sair' }); fechar('idle') }

  if (!embutido) return <p className="p-4 text-sm text-[var(--text-muted)]">Esta faixa funciona dentro do Mundo.</p>

  const idleView = (
    <RodaFaixa conexao={conexao} mic={false} cam={false} trancada={trancada} ouvindo={false} ocupado={conexao === 'conectando'} titulo={titulo} avisoPermissao={aviso}
      pessoas={info.map(i => ({ uid: i.uid, nome: i.nome, foto: i.foto, eu: i.uid === meuId, falando: false, mic: false, video: null }))}
      onMic={() => { void abrirCom('mic') }} onCam={() => { void abrirCom('cam') }} onTranca={alternarTranca} onOuvir={() => {}} onSair={sair} />
  )

  return (
    <main className="roda-raiz">
      {cx ? (
        <LiveKitRoom serverUrl={cx.wsUrl} token={cx.token} connect audio={prefer.mic} video={prefer.cam} options={OPCOES}
          onDisconnected={() => { if (!encerrando.current) fechar('idle') }}
          onMediaDeviceFailure={() => setAviso('Não foi possível usar o microfone ou a câmera.')}>
          <RodaConectada titulo={titulo} info={info} meuId={meuId} trancada={trancada} aviso={aviso} aoRep={setRep} aoFalando={aoFalando} aoTranca={aoTranca}
            aoMic={() => { ligarOuDesligar.current.mic() }} aoCam={() => { ligarOuDesligar.current.cam() }} aoAlternarTranca={alternarTranca} aoSair={sair} pendTranca={pendTranca} />
          <Alternadores refs={ligarOuDesligar} />
        </LiveKitRoom>
      ) : idleView}
    </main>
  )
}

/** Entrega ao pai os handlers de mic e câmera da sala conectada (chamados dentro do clique, como o Safari exige). */
function Alternadores({ refs }: { refs: React.MutableRefObject<{ mic: () => void; cam: () => void }> }) {
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant()
  useEffect(() => {
    refs.current = {
      mic: () => { localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(e => console.error('[roda] microfone', e)) },
      cam: () => { localParticipant.setCameraEnabled(!isCameraEnabled).catch(e => console.error('[roda] câmera', e)) },
    }
  })
  return null
}
