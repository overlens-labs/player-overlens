'use client'

import { LogOut, Mic, MicOff, MonitorPlay, MonitorUp, MonitorX, Video, VideoOff, Volume2 } from 'lucide-react'
import type { ConexaoRoda } from '@/lib/roda-mensagens'

export interface BarraProps {
  conexao: ConexaoRoda
  ouvindo: boolean
  /** só a própria pessoa (ou ninguém) na roda */
  sozinho: boolean
  mic: boolean
  cam: boolean
  /** ligado antes da conexão: a permissão já foi dada no clique e a mídia abre quando a roda conectar */
  micPendente: boolean
  camPendente: boolean
  aviso: string | null
  tela: boolean
  telaDeOutro: boolean
  /** ausente = tela não existe neste lugar (ou o navegador não suporta) */
  onTela?: () => void
  /** a tela compartilhada está recolhida: devolve o palco */
  onVerTela?: () => void
  onMic: () => void
  onCam: () => void
  onOuvir: () => void
  onSair: () => void
}

/** Textos curtos do estado. Sem conexão a barra continua de pé: "Aguardando alguém". */
export function textoDaBarra(p: Pick<BarraProps, 'conexao' | 'ouvindo' | 'sozinho' | 'micPendente' | 'camPendente'>): string {
  if (p.conexao === 'indisponivel') return 'Áudio indisponível'
  if (p.conexao === 'cheia') return 'Roda cheia'
  if (p.conexao === 'trancada') return 'Conversa trancada'
  if (p.conexao === 'conectando') return 'Conectando'
  if (p.conexao === 'conectada') return !p.ouvindo ? 'Toque em Ouvir' : p.sozinho ? 'Aguardando alguém' : 'Ouvindo'
  if (p.micPendente || p.camPendente) return `${p.micPendente && p.camPendente ? 'Microfone e câmera abrem' : p.micPendente ? 'Microfone abre' : 'Câmera abre'} quando alguém chegar`
  return p.sozinho ? 'Aguardando alguém' : 'Conectando'
}

/** Barra inferior da roda (estilo Gather): presentacional. Os botões ficam dentro do iframe porque o Safari exige o gesto no próprio frame. */
export function RodaBarra(p: BarraProps) {
  const bloqueado = p.conexao === 'indisponivel' || p.conexao === 'cheia' || p.conexao === 'trancada'
  const micLig = p.mic || p.micPendente, camLig = p.cam || p.camPendente
  const rotMic = micLig ? 'Desligar microfone' : 'Ligar microfone', rotCam = camLig ? 'Desligar câmera' : 'Ligar câmera'
  const rotTela = p.tela ? 'Parar de compartilhar a tela' : p.telaDeOutro ? 'Outra pessoa está compartilhando a tela' : p.conexao === 'conectada' ? 'Compartilhar tela' : 'Compartilhar tela (disponível quando a roda conectar)'
  return (
    <div className="roda-barra" role="group" aria-label="Controles da roda">
      <span className="roda-barra-estado" role="status" aria-live="polite">
        {p.aviso ? <span className="erro" role="alert">{p.aviso}</span> : textoDaBarra(p)}
      </span>
      <div className="roda-barra-botoes">
        {p.conexao === 'conectada' && !p.ouvindo && (
          <button type="button" className="rb destaque" onClick={p.onOuvir}><Volume2 size={18} aria-hidden /> Ouvir</button>
        )}
        <button type="button" className={`rb${p.micPendente && !p.mic ? ' pendente' : ''}`} aria-pressed={micLig} aria-label={rotMic} title={rotMic} disabled={bloqueado} onClick={p.onMic}>
          {micLig ? <Mic size={20} aria-hidden /> : <MicOff size={20} aria-hidden />}
        </button>
        <button type="button" className={`rb${p.camPendente && !p.cam ? ' pendente' : ''}`} aria-pressed={camLig} aria-label={rotCam} title={rotCam} disabled={bloqueado} onClick={p.onCam}>
          {camLig ? <Video size={20} aria-hidden /> : <VideoOff size={20} aria-hidden />}
        </button>
        {p.onTela && (
          <button type="button" className="rb" aria-pressed={p.tela} aria-label={rotTela} title={rotTela}
            disabled={bloqueado || p.conexao !== 'conectada' || (!p.tela && p.telaDeOutro)} onClick={p.onTela}>
            {p.tela ? <MonitorX size={20} aria-hidden /> : <MonitorUp size={20} aria-hidden />}
          </button>
        )}
        {p.onVerTela && (
          <button type="button" className="rb" aria-label="Ver a tela compartilhada" title="Ver a tela compartilhada" onClick={p.onVerTela}><MonitorPlay size={20} aria-hidden /></button>
        )}
        <button type="button" className="rb sair" aria-label="Sair da roda" title="Sair da roda" onClick={p.onSair}><LogOut size={20} aria-hidden /></button>
      </div>
    </div>
  )
}
