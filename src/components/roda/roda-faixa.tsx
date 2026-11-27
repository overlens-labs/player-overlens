'use client'

import { Ear, Lock, LockOpen, LogOut, Mic, MicOff, MonitorUp, MonitorX, Video, VideoOff, Volume2, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ConexaoRoda } from '@/lib/roda-mensagens'

export interface PessoaFaixa {
  uid: string
  nome: string
  foto: string | null
  eu: boolean
  falando: boolean
  mic: boolean
  /** vídeo ao vivo (só quando a câmera da pessoa está ligada e assinada) */
  video: ReactNode | null
}

export interface FaixaProps {
  conexao: ConexaoRoda
  pessoas: PessoaFaixa[]
  mic: boolean
  cam: boolean
  trancada: boolean
  ouvindo: boolean
  ocupado: boolean
  /** conversa de corredor: título acima da linha de estado */
  titulo?: string
  avisoPermissao: string | null
  onMic: () => void
  onCam: () => void
  onTranca: () => void
  onOuvir: () => void
  onSair: () => void
  /** compartilhar tela: ausente = o navegador não suporta */
  tela?: boolean
  /** outra pessoa já compartilha: só uma tela por vez */
  telaDeOutro?: boolean
  onTela?: () => void
}

const MAX_TILES = 4 // teto de vídeos/fotos na faixa; o resto vira "+N"

function Tile({ p }: { p: PessoaFaixa }) {
  const ini = p.nome.trim().slice(0, 1).toUpperCase() || '?'
  return (
    <li className={`roda-tile${p.falando ? ' falando' : ''}`} title={p.nome} aria-label={`${p.eu ? 'Você' : p.nome}${p.mic ? ', microfone ligado' : ''}${p.falando ? ', falando' : ''}`}>
      {p.video ?? (p.foto
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={p.foto} alt="" width={96} height={54} />
        : <span className="ini" aria-hidden>{ini}</span>)}
      <span className="nome">{p.eu ? 'Você' : p.nome.split(' ')[0]}</span>
    </li>
  )
}

/** Faixa compacta da roda (presentacional): o mesmo desenho com a mídia desligada, conectando ou conectada. */
export function RodaFaixa(p: FaixaProps) {
  const visiveis = p.pessoas.slice(0, MAX_TILES), resto = p.pessoas.length - visiveis.length
  const sozinho = p.pessoas.length <= 1
  let linha = 'Pessoas próximas podem ouvir'
  if (p.conexao === 'indisponivel') linha = 'Áudio indisponível no momento'
  else if (p.conexao === 'cheia') linha = p.titulo ? 'Conversa cheia' : 'Roda cheia'
  else if (p.trancada) linha = 'Conversa trancada'
  else if (sozinho) linha = `Você está sozinho ${p.titulo ? 'na conversa' : 'na roda'}. Pessoas próximas podem ouvir`
  const bloqueado = p.conexao === 'indisponivel' || p.conexao === 'cheia'
  return (
    <div className="roda-faixa" role="group" aria-label="Roda de conversa">
      <ul className="roda-tiles" aria-label="Na roda">
        {visiveis.map(x => <Tile key={x.uid} p={x} />)}
        {resto > 0 && <li className="roda-mais" aria-label={`mais ${resto} pessoas`}>+{resto}</li>}
      </ul>
      <div className="roda-meio">
        {p.titulo && <strong className="roda-titulo">{p.titulo}</strong>}
        <span className="roda-linha" role="status" aria-live="polite">
          {p.trancada ? <Lock size={13} aria-hidden /> : <Ear size={13} aria-hidden />}
          {p.conexao === 'conectando' ? 'Conectando' : linha}
          {p.conexao === 'conectando' && <Loader2 size={13} className="girar" aria-hidden />}
        </span>
        {p.mic && <span className="roda-aviso">Seu microfone está ligado</span>}
        {p.avisoPermissao && <span className="roda-aviso erro" role="alert">{p.avisoPermissao}</span>}
      </div>
      <div className="roda-botoes">
        {p.conexao === 'conectada' && !p.ouvindo && (
          <button type="button" className="roda-btn destaque" onClick={p.onOuvir}><Volume2 size={16} aria-hidden /> Ouvir</button>
        )}
        <button type="button" className="roda-btn" aria-pressed={p.mic} aria-label={p.mic ? 'Desligar microfone' : 'Ligar microfone'} title={p.mic ? 'Desligar microfone' : 'Ligar microfone'} disabled={bloqueado || p.conexao === 'conectando'} onClick={p.onMic}>
          {p.mic ? <Mic size={18} aria-hidden /> : <MicOff size={18} aria-hidden />}
        </button>
        <button type="button" className="roda-btn" aria-pressed={p.cam} aria-label={p.cam ? 'Desligar câmera' : 'Ligar câmera'} title={p.cam ? 'Desligar câmera' : 'Ligar câmera'} disabled={bloqueado || p.conexao === 'conectando'} onClick={p.onCam}>
          {p.cam ? <Video size={18} aria-hidden /> : <VideoOff size={18} aria-hidden />}
        </button>
        {p.onTela && (
          <button type="button" className="roda-btn" aria-pressed={!!p.tela} aria-label={p.tela ? 'Parar de compartilhar a tela' : p.telaDeOutro ? 'Outra pessoa está compartilhando a tela' : 'Compartilhar tela'}
            title={p.tela ? 'Parar de compartilhar a tela' : p.telaDeOutro ? 'Outra pessoa está compartilhando a tela' : 'Compartilhar tela'}
            disabled={bloqueado || p.conexao !== 'conectada' || (!p.tela && !!p.telaDeOutro)} onClick={p.onTela}>
            {p.tela ? <MonitorX size={18} aria-hidden /> : <MonitorUp size={18} aria-hidden />}
          </button>
        )}
        <button type="button" className="roda-btn" aria-pressed={p.trancada} aria-label={p.trancada ? 'Destrancar a conversa' : 'Trancar a conversa'} title={p.trancada ? 'Destrancar a conversa' : 'Tornar conversa privada'} disabled={bloqueado || p.ocupado} onClick={p.onTranca}>
          {p.trancada ? <Lock size={18} aria-hidden /> : <LockOpen size={18} aria-hidden />}
        </button>
        <button type="button" className="roda-btn sair" aria-label="Sair da roda" title="Sair da roda" onClick={p.onSair}><LogOut size={18} aria-hidden /></button>
      </div>
    </div>
  )
}
