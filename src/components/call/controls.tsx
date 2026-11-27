'use client'

import {
  useConnectionState,
  useLocalParticipant,
  useMaybeRoomContext,
} from '@livekit/components-react'
import { ConnectionState, Track } from 'livekit-client'
import { useEffect, useRef, useState } from 'react'
import {
  Mic, MicOff, Camera, CameraOff, Monitor, MessageSquare, BookOpen,
  LogOut, Loader2, MoreHorizontal, Settings,
} from 'lucide-react'
import { copy } from '@/lib/copy'
import { SettingsMenu } from './settings-menu'
import { useChatUnread } from './chat-panel'
import { setDevicePref } from '@/lib/device-prefs'

interface ControlsProps {
  onLeave: () => void
  onToggleChat: () => void
  chatOpen: boolean
  /** Mantido por compatibilidade: a contagem real vem do próprio Controls. */
  chatUnread?: number
}

function toggleCodice() {
  if (typeof window !== 'undefined' && window.self !== window.top) {
    window.parent.postMessage({ type: 'player:codice:toggle' }, '*')
  }
}

export function Controls({ onLeave, onToggleChat, chatOpen }: ControlsProps) {
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant()
  const room = useMaybeRoomContext()
  const connectionState = useConnectionState()
  const unread = useChatUnread(chatOpen)
  const [isLeaving, setIsLeaving] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)

  const canScreenShare = typeof navigator !== 'undefined' &&
    typeof (navigator.mediaDevices as { getDisplayMedia?: unknown })?.getDisplayMedia === 'function'

  const isScreenSharing = room
    ? localParticipant.getTrackPublications().some(
        p => p.track?.source === Track.Source.ScreenShare
      )
    : false

  // "Mais" fecha ao tocar fora e com Esc; Esc também fecha a folha do chat.
  useEffect(() => {
    if (!moreOpen) return
    const onDown = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [moreOpen])

  useEffect(() => {
    if (!chatOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onToggleChat() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [chatOpen, onToggleChat])

  async function toggleMic() {
    const next = !isMicrophoneEnabled
    await localParticipant.setMicrophoneEnabled(next)
    setDevicePref('micOn', String(next))
  }

  async function toggleCam() {
    const next = !isCameraEnabled
    await localParticipant.setCameraEnabled(next)
    setDevicePref('camOn', String(next))
  }

  async function toggleScreen() {
    await localParticipant.setScreenShareEnabled(!isScreenSharing)
  }

  async function handleLeave() {
    if (isLeaving) return
    setIsLeaving(true)
    try {
      await onLeave()
    } catch {
      setIsLeaving(false)
    }
  }

  const reconnecting =
    connectionState === ConnectionState.Reconnecting ||
    connectionState === ConnectionState.SignalReconnecting

  return (
    <div className="relative min-h-[68px] sm:min-h-14 shrink-0 border-t border-zinc-800 bg-[var(--background)] flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4">
      {/* Aviso de queda: vive na barra para aparecer também dentro do iframe (sem cabeçalho) */}
      <div
        role="status"
        aria-live="polite"
        className="absolute bottom-full inset-x-0 flex justify-center pointer-events-none"
      >
        {reconnecting && (
          <span className="mb-2 mx-3 rounded-lg border border-[var(--brand-amber)]/40 bg-[var(--surface-1)] px-3 py-1.5 text-xs text-[var(--brand-amber)]">
            {copy.inCall.reconnecting}
          </span>
        )}
      </div>

      <ControlButton
        pressed={!!isMicrophoneEnabled}
        tone={isMicrophoneEnabled ? 'on' : 'off'}
        onClick={toggleMic}
        name={copy.inCall.controls.mic}
        hint={!isMicrophoneEnabled ? copy.inCall.unmute : copy.inCall.mute}
      >
        {!isMicrophoneEnabled ? <MicOff className="w-5 h-5 sm:w-4 sm:h-4" /> : <Mic className="w-5 h-5 sm:w-4 sm:h-4" />}
      </ControlButton>

      <ControlButton
        pressed={isCameraEnabled}
        tone={isCameraEnabled ? 'on' : 'off'}
        onClick={toggleCam}
        name={copy.inCall.controls.cam}
        hint={isCameraEnabled ? copy.inCall.camOff : copy.inCall.camOn}
      >
        {isCameraEnabled ? <Camera className="w-5 h-5 sm:w-4 sm:h-4" /> : <CameraOff className="w-5 h-5 sm:w-4 sm:h-4" />}
      </ControlButton>

      {/* Compartilhar tela: só em quem tem getDisplayMedia; no celular vai para "Mais" */}
      {canScreenShare && (
        <ControlButton
          pressed={isScreenSharing}
          tone={isScreenSharing ? 'sharing' : 'on'}
          onClick={toggleScreen}
          name={copy.inCall.shareScreen}
          hint={isScreenSharing ? copy.inCall.stopShare : copy.inCall.shareScreen}
          className="hidden sm:flex"
        >
          <Monitor className="w-4 h-4" />
        </ControlButton>
      )}

      <ControlButton
        pressed={chatOpen}
        tone={chatOpen ? 'on' : 'idle'}
        onClick={onToggleChat}
        name={copy.inCall.chat}
        hint="Chat"
        caption
      >
        <div className="relative">
          <MessageSquare className="w-5 h-5 sm:w-4 sm:h-4" />
          {unread > 0 && !chatOpen && (
            <span
              aria-label={copy.inCall.controls.unread(unread)}
              className="absolute -top-2 -right-2.5 min-w-4 h-4 px-1 bg-[var(--brand-amber)] rounded-full text-[10px] text-zinc-950 font-bold flex items-center justify-center"
            >
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </div>
      </ControlButton>

      {/* Códice: no desktop é botão direto */}
      <ControlButton
        pressed={undefined}
        tone="idle"
        onClick={toggleCodice}
        name={copy.inCall.controls.codice}
        hint={copy.inCall.controls.codice}
        className="hidden sm:flex"
      >
        <BookOpen className="w-4 h-4" />
      </ControlButton>

      {/* Ajustes: botão direto no desktop; no celular abre pelo "Mais" */}
      <SettingsMenu open={settingsOpen} onOpenChange={setSettingsOpen} />

      {/* Mais: só no celular */}
      <div className="relative sm:hidden" ref={moreRef}>
        <ControlButton
          pressed={moreOpen}
          tone={moreOpen ? 'on' : 'idle'}
          onClick={() => setMoreOpen(v => !v)}
          name={copy.inCall.controls.more}
          hint={copy.inCall.controls.moreOptions}
          caption
          expanded={moreOpen}
        >
          <MoreHorizontal className="w-5 h-5" />
        </ControlButton>
        {moreOpen && (
          <div
            role="menu"
            aria-label={copy.inCall.controls.moreOptions}
            className="absolute bottom-[calc(100%+8px)] right-0 z-50 w-60 rounded-xl border border-zinc-800 bg-[var(--surface-1)] p-1 shadow-xl"
          >
            {canScreenShare && (
              <MenuItem
                onClick={() => { setMoreOpen(false); toggleScreen() }}
                icon={<Monitor className="w-5 h-5" />}
                label={isScreenSharing ? copy.inCall.stopShare : copy.inCall.shareScreen}
              />
            )}
            <MenuItem
              onClick={() => { setMoreOpen(false); toggleCodice() }}
              icon={<BookOpen className="w-5 h-5" />}
              label={copy.inCall.controls.codice}
            />
            <MenuItem
              onClick={() => { setMoreOpen(false); setSettingsOpen(true) }}
              icon={<Settings className="w-5 h-5" />}
              label={copy.inCall.controls.settings}
            />
          </div>
        )}
      </div>

      {/* Sair */}
      <button
        type="button"
        onClick={handleLeave}
        disabled={isLeaving}
        title={copy.inCall.leave}
        className={`
          sm:ml-4 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5
          min-w-[52px] h-[52px] sm:h-auto sm:min-h-11 px-2 sm:px-3 sm:py-1.5 rounded-xl sm:rounded-lg
          text-[11px] sm:text-sm leading-none transition-colors cursor-pointer
          ${isLeaving
            ? 'text-[var(--brand-red)] bg-[var(--surface-2)] opacity-70 cursor-wait'
            : 'text-[var(--text-muted)] hover:text-[var(--brand-red)] hover:bg-[var(--surface-2)]'
          }
        `}
      >
        {isLeaving
          ? <Loader2 className="w-5 h-5 sm:w-4 sm:h-4 animate-spin" />
          : <LogOut className="w-5 h-5 sm:w-4 sm:h-4" />
        }
        {isLeaving ? copy.inCall.controls.leaving : copy.inCall.leave}
      </button>
    </div>
  )
}

function MenuItem({ onClick, icon, label }: { onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full min-h-12 items-center gap-3 rounded-lg px-3 text-sm text-[var(--text-primary)] hover:bg-[var(--surface-2)] cursor-pointer"
    >
      {icon}
      {label}
    </button>
  )
}

type Tone = 'on' | 'off' | 'sharing' | 'idle'

function ControlButton({
  pressed,
  tone,
  onClick,
  name,
  hint,
  caption = true,
  expanded,
  className = '',
  children,
}: {
  /** undefined = botão de ação sem estado (não expõe aria-pressed) */
  pressed: boolean | undefined
  tone: Tone
  onClick: () => void
  /** Nome acessível, fixo; o estado vai em aria-pressed */
  name: string
  /** Texto do tooltip (ação que o clique faz) */
  hint: string
  /** Legenda visível sob o ícone, só no celular */
  caption?: boolean
  expanded?: boolean
  className?: string
  children: React.ReactNode
}) {
  // Estado nunca só por cor: o ícone muda (microfone/câmera riscados) e aria-pressed acompanha.
  const tones: Record<Tone, string> = {
    off: 'bg-[var(--brand-red)]/15 border-[var(--brand-red)]/40 text-[var(--brand-red-light)] hover:bg-[var(--brand-red)]/25 hover:border-[var(--brand-red)]/60',
    sharing: 'bg-[var(--brand-green)]/15 border-[var(--brand-green)]/40 text-[var(--brand-green-light)] hover:bg-[var(--brand-green)]/25 hover:border-[var(--brand-green)]/60',
    on: 'bg-[var(--surface-2)] border-zinc-600 text-[var(--text-primary)] hover:border-zinc-500',
    idle: 'bg-[var(--surface-1)] border-zinc-800 text-[var(--text-muted)] hover:border-zinc-500 hover:text-[var(--text-primary)]',
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={hint}
      aria-label={name}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-haspopup={expanded === undefined ? undefined : 'menu'}
      className={`
        flex flex-col items-center justify-center gap-0.5
        min-w-[52px] h-[52px] rounded-xl
        sm:min-w-0 sm:w-11 sm:h-11 sm:rounded-full sm:gap-0
        border transition-all duration-150 cursor-pointer
        ${tones[tone]} ${className}
      `}
    >
      {children}
      {caption && (
        <span aria-hidden="true" className="text-[11px] leading-none sm:hidden">{name}</span>
      )}
    </button>
  )
}
