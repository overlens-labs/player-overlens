'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  RoomAudioRenderer, VideoTrack, isTrackReference, useAudioPlayback, useConnectionState,
  useLocalParticipant, useParticipants, useRoomContext, useTracks,
} from '@livekit/components-react'
import { AudioPresets, ConnectionState, RoomEvent, Track, VideoPresets } from 'livekit-client'
import type { RoomOptions } from 'livekit-client'
import { Minimize2, MonitorPlay } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { ehCorredor, fotoValida, telaPermitidaNoEspaco, origensPermitidas, type ConexaoRoda, type PessoaInfo } from '@/lib/roda-mensagens'
import { RodaFaixa, type PessoaFaixa } from './roda-faixa'
import { RodaBarra } from './roda-barra'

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
function RodaConectada({ barra, prefer, titulo, info, meuId, trancada, aoRep, aoFalando, aoTranca, aoMic, aoCam, aoTela, aoAlternarTranca, aoSair, aoPalco, aviso, pendTranca, telaPermitida, silenciados }: {
  barra: boolean; prefer: { mic: boolean; cam: boolean }; silenciados: string[]; titulo?: string; telaPermitida: boolean; info: PessoaInfo[]; meuId: string | null; trancada: boolean; aviso: string | null
  aoRep: (r: Rep) => void; aoFalando: (uids: string[]) => void; aoTranca: (v: boolean) => void
  aoMic: () => void; aoCam: () => void; aoTela: () => void; aoAlternarTranca: () => void; aoSair: () => void
  aoPalco: (t: { ativa: boolean; por: string | null; expandida: boolean }) => void
  pendTranca: React.MutableRefObject<boolean>
}) {
  const room = useRoomContext()
  const estadoCx = useConnectionState()
  const { canPlayAudio, startAudio } = useAudioPlayback()
  const { isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant()
  const participantes = useParticipants()
  const cameras = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }], { onlySubscribed: false })
  const telas = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }], { onlySubscribed: false })
  const conectada = estadoCx === ConnectionState.Connected
  const [recolhido, setRecolhido] = useState(false)
  const tela = telas.find(t => isTrackReference(t)) ?? null
  const telaPor = tela?.participant.identity ?? null
  const telaEu = !!tela && tela.participant.isLocal
  const telaAtiva = conectada && !!tela
  const palco = telaAtiva && !recolhido
  // nova tela abre expandida; recolher vale só para a tela corrente
  useEffect(() => { setRecolhido(false) }, [telaPor])
  useEffect(() => { aoPalco({ ativa: telaAtiva, por: telaAtiva ? telaPor : null, expandida: palco }) }, [telaAtiva, telaPor, palco, aoPalco])
  useEffect(() => () => aoPalco({ ativa: false, por: null, expandida: false }), [aoPalco])
  // O token só libera tela nas salas da Sede; fora delas o botão nem aparece.
  const podeTela = telaPermitida && typeof navigator !== 'undefined' && typeof (navigator.mediaDevices as { getDisplayMedia?: unknown } | undefined)?.getDisplayMedia === 'function'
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

  // silenciar (bloqueio no Mundo): não assina o áudio de quem está na lista; reaplica ao entrar/publicar; desbloqueio reassina
  useEffect(() => {
    const mudo = new Set(silenciados)
    const aplicar = () => {
      for (const p of room.remoteParticipants.values()) {
        const quer = !mudo.has(p.identity)
        for (const pub of p.trackPublications.values()) {
          if (pub.kind === Track.Kind.Audio && pub.isSubscribed !== quer) pub.setSubscribed(quer)
        }
      }
    }
    aplicar()
    room.on(RoomEvent.ParticipantConnected, aplicar); room.on(RoomEvent.TrackPublished, aplicar); room.on(RoomEvent.TrackSubscribed, aplicar)
    return () => { room.off(RoomEvent.ParticipantConnected, aplicar); room.off(RoomEvent.TrackPublished, aplicar); room.off(RoomEvent.TrackSubscribed, aplicar) }
  }, [room, silenciados, conectada])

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
    <div className={`roda-conj${barra ? ' roda-barra-conj' : ''}${palco ? ' com-palco' : ''}`}>
      {palco && tela && isTrackReference(tela) && (
        <section className="roda-palco" aria-label={`Tela compartilhada por ${telaEu ? 'você' : (fotos.get(tela.participant.identity)?.nome ?? tela.participant.name ?? 'alguém')}`}>
          {telaEu
            ? <p className="roda-palco-eu">Você está compartilhando a tela. Quem está na roda vê o que você mostra.</p>
            : <VideoTrack trackRef={tela} />}
          <button type="button" className="roda-btn roda-palco-recolher" onClick={() => setRecolhido(true)} aria-label="Recolher a tela compartilhada" title="Recolher a tela compartilhada">
            <Minimize2 size={18} aria-hidden /> Recolher
          </button>
        </section>
      )}
      {!barra && telaAtiva && recolhido && !telaEu && (
        <button type="button" className="roda-btn roda-ver-tela" onClick={() => setRecolhido(false)}><MonitorPlay size={16} aria-hidden /> Ver a tela compartilhada</button>
      )}
      {barra ? (
        <RodaBarra conexao={conectada ? 'conectada' : 'conectando'} ouvindo={canPlayAudio} sozinho={participantes.length <= 1} mic={isMicrophoneEnabled} cam={isCameraEnabled}
          micPendente={!conectada && prefer.mic} camPendente={!conectada && prefer.cam} aviso={aviso} tela={isScreenShareEnabled} telaDeOutro={!!tela && !telaEu}
          onTela={podeTela ? aoTela : undefined} onVerTela={telaAtiva && recolhido && !telaEu ? () => setRecolhido(false) : undefined}
          onMic={aoMic} onCam={aoCam} onOuvir={() => { void startAudio() }} onSair={aoSair} />
      ) : (
      <RodaFaixa conexao={conectada ? 'conectada' : 'conectando'} pessoas={pessoas} mic={isMicrophoneEnabled} cam={isCameraEnabled} trancada={trancada} ouvindo={canPlayAudio}
        ocupado={!conectada} titulo={titulo} avisoPermissao={aviso} onMic={aoMic} onCam={aoCam} tela={isScreenShareEnabled} telaDeOutro={!!tela && !telaEu} onTela={podeTela ? aoTela : undefined} onTranca={aoAlternarTranca} onOuvir={() => { void startAudio() }} onSair={aoSair} />
      )}
      <RoomAudioRenderer />
    </div>
  )
}

export function RodaClient({ cena, espaco }: { cena: string; espaco: string }) {
  // Só depois de montar: no servidor window não existe, e ler no render fazia o cliente (em iframe) divergir do HTML do servidor (React #418).
  const [embutido, setEmbutido] = useState(false)
  const [montado, setMontado] = useState(false)
  // Modo barra: `modo=barra` na query ou no hash. Lido aqui, no primeiro efeito, antes de a autenticação limpar o hash.
  const [barra, setBarra] = useState(false)
  useEffect(() => {
    setBarra(new URLSearchParams(window.location.search).get('modo') === 'barra' || new URLSearchParams(window.location.hash.slice(1)).get('modo') === 'barra')
    setEmbutido(window.self !== window.top); setMontado(true)
  }, [])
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
  const telaTentando = useRef(false) // enquanto a captura de tela está em curso, a falha é da tela, não do mic/câmera
  const bearerRef = useRef<string | null>(null)
  bearerRef.current = bearer
  const [silenciados, setSilenciados] = useState<string[]>([])
  const bilheteRef = useRef<string | null>(null) // bilhete da conversa de corredor (hash #bl= e mensagem roda:bilhete)

  const titulo = ehCorredor(espaco) ? 'Conversa de corredor' : undefined
  const base = `/api/roda/${encodeURIComponent(cena)}/${encodeURIComponent(espaco)}`
  const cab = useCallback((): HeadersInit => ({ 'X-Player-Client': '1', 'Content-Type': 'application/json', ...(bearerRef.current ? { Authorization: `Bearer ${bearerRef.current}` } : {}), ...(bilheteRef.current ? { 'X-Roda-Bilhete': bilheteRef.current } : {}) }), [])

  const enviar = useCallback((msg: Record<string, unknown>) => {
    if (!embutido) return
    const alvos = origemPai.current ? [origemPai.current] : origens // antes da primeira mensagem do Mundo, tenta as origens permitidas
    for (const o of alvos) { try { window.parent.postMessage(msg, o) } catch { /* origem não confere: descartado */ } }
  }, [embutido, origens])

  // autenticação: hash #at=&rt= (iframe) ou o que já está em memória
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1)), at = h.get('at'), rt = h.get('rt')
    if (h.get('bl')) bilheteRef.current = h.get('bl')
    const stored = at ?? _bearer ?? (() => { try { return sessionStorage.getItem('player-bearer') } catch { return null } })()
    if (!stored) { setAuthPronta(true); return }
    _bearer = stored; setBearer(stored)
    try { sessionStorage.setItem('player-bearer', stored) } catch { /* ITP */ }
    const sb = createClient()
    sb.auth.setSession({ access_token: stored, refresh_token: rt ?? '' })
      .then(r => setMeuId(r.data.session?.user.id ?? null))
      .finally(() => { if (at) window.history.replaceState({}, '', window.location.pathname + window.location.search); setAuthPronta(true) })
  }, [])

  useEffect(() => { document.documentElement.dataset.roda = '1'; if (barra) document.documentElement.dataset.rodaModo = 'barra'; return () => { delete document.documentElement.dataset.roda; delete document.documentElement.dataset.rodaModo } }, [barra])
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
  const aoPalco = useCallback((t: { ativa: boolean; por: string | null; expandida: boolean }) => enviar({ type: 'roda:tela', ...t }), [enviar])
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
      else if (d.type === 'roda:bilhete') { const b = (d as { bilhete?: unknown }).bilhete; if (typeof b === 'string' && b.length < 600) bilheteRef.current = b }
      else if (d.type === 'roda:silenciar') {
        const u = (d as { uids?: unknown }).uids
        if (Array.isArray(u) && u.length <= 200 && u.every(x => typeof x === 'string' && x.length <= 64)) {
          const novo = [...new Set(u as string[])].sort()
          setSilenciados(ant => (ant.length === novo.length && ant.every((x, i) => x === novo[i]) ? ant : novo))
        }
      }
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
  const ligarOuDesligar = useRef<{ mic: () => void; cam: () => void; tela: () => void }>({ mic: () => {}, cam: () => {}, tela: () => {} })
  // Modo barra, sem conexão: o clique só pede a permissão (e a solta) e guarda a preferência. A mídia abre quando o Mundo mandar conectar
  // (LiveKitRoom audio/video = prefer), sem subir a sala sozinha. Clicar de novo desarma.
  const armar = async (tipo: 'mic' | 'cam') => {
    if (prefer[tipo]) { setPrefer(p => ({ ...p, [tipo]: false })); setAviso(null); return }
    if (await permissao(tipo)) setPrefer(p => ({ ...p, [tipo]: true }))
  }
  const abrirCom = async (tipo: 'mic' | 'cam') => { if (await permissao(tipo)) { setPrefer(p => ({ ...p, [tipo]: true })); setQuer(true) } }

  const sair = () => { enviar({ type: 'roda:sair' }); fechar('idle') }

  if (!montado) return null
  if (!embutido) return <p className="p-4 text-sm text-[var(--text-muted)]">Esta faixa funciona dentro do Mundo.</p>

  const telaPermitida = telaPermitidaNoEspaco(cena, espaco)
  const telaSuportada = typeof (navigator.mediaDevices as { getDisplayMedia?: unknown } | undefined)?.getDisplayMedia === 'function'
  const idleView = barra ? (
    <RodaBarra conexao={conexao} ouvindo={false} sozinho={info.length <= 1} mic={false} cam={false} micPendente={prefer.mic} camPendente={prefer.cam} aviso={aviso}
      tela={false} telaDeOutro={false} onTela={telaPermitida && telaSuportada ? () => {} : undefined}
      onMic={() => { void armar('mic') }} onCam={() => { void armar('cam') }} onOuvir={() => {}} onSair={sair} />
  ) : (
    <RodaFaixa conexao={conexao} mic={false} cam={false} trancada={trancada} ouvindo={false} ocupado={conexao === 'conectando'} titulo={titulo} avisoPermissao={aviso}
      pessoas={info.map(i => ({ uid: i.uid, nome: i.nome, foto: i.foto, eu: i.uid === meuId, falando: false, mic: false, video: null }))}
      onMic={() => { void abrirCom('mic') }} onCam={() => { void abrirCom('cam') }} onTranca={alternarTranca} onOuvir={() => {}} onSair={sair} />
  )

  return (
    <main className="roda-raiz">
      {cx ? (
        <LiveKitRoom serverUrl={cx.wsUrl} token={cx.token} connect audio={prefer.mic} video={prefer.cam} options={OPCOES}
          onDisconnected={() => { if (!encerrando.current) fechar('idle') }}
          onMediaDeviceFailure={() => { if (!telaTentando.current) setAviso('Não foi possível usar o microfone ou a câmera.') }}>
          <RodaConectada barra={barra} prefer={prefer} silenciados={silenciados} telaPermitida={telaPermitida} titulo={titulo} info={info} meuId={meuId} trancada={trancada} aviso={aviso} aoRep={setRep} aoFalando={aoFalando} aoTranca={aoTranca}
            aoMic={() => { ligarOuDesligar.current.mic() }} aoCam={() => { ligarOuDesligar.current.cam() }} aoTela={() => { ligarOuDesligar.current.tela() }} aoPalco={aoPalco} aoAlternarTranca={alternarTranca} aoSair={sair} pendTranca={pendTranca} />
          <Alternadores refs={ligarOuDesligar} telaTentando={telaTentando} aoErroTela={() => setAviso('Não foi possível compartilhar a tela.')} />
        </LiveKitRoom>
      ) : idleView}
    </main>
  )
}

/** Entrega ao pai os handlers de mic e câmera da sala conectada (chamados dentro do clique, como o Safari exige). */
function Alternadores({ refs, telaTentando, aoErroTela }: { refs: React.MutableRefObject<{ mic: () => void; cam: () => void; tela: () => void }>; telaTentando: React.MutableRefObject<boolean>; aoErroTela: () => void }) {
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant()
  useEffect(() => {
    refs.current = {
      mic: () => { localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(e => console.error('[roda] microfone', e)) },
      cam: () => { localParticipant.setCameraEnabled(!isCameraEnabled).catch(e => console.error('[roda] câmera', e)) },
      // getDisplayMedia sai dentro do clique (Safari exige gesto); cancelar o seletor (NotAllowedError/AbortError) não é erro
      tela: () => {
        telaTentando.current = true
        localParticipant.setScreenShareEnabled(!isScreenShareEnabled, isScreenShareEnabled ? undefined : { audio: true, contentHint: 'detail' })
          .catch(e => {
            const n = (e as { name?: string })?.name
            if (n === 'NotAllowedError' || n === 'AbortError') return
            console.error('[roda] tela', e); aoErroTela()
          })
          .finally(() => { telaTentando.current = false })
      },
    }
  })
  return null
}
