'use client'

import { useChat, useLocalParticipant } from '@livekit/components-react'
import { useState, useRef, useEffect, useSyncExternalStore } from 'react'
import { Send } from 'lucide-react'
import { copy } from '@/lib/copy'

type ChatLog = ReturnType<typeof useChat>['chatMessages']

// O painel só existe com o chat aberto, e cada useChat começa vazio ao montar: sem um
// registro compartilhado, as mensagens recebidas com o painel fechado sumiam (e a
// contagem de não lidas apontava para mensagens que o painel não mostrava). A barra de
// controles, sempre montada, mantém o registro; o painel lê dele.
let chatLog: ChatLog = []
const chatListeners = new Set<() => void>()
function publishChatLog(next: ChatLog) {
  chatLog = next
  chatListeners.forEach(l => l())
}
function subscribeChatLog(l: () => void) {
  chatListeners.add(l)
  return () => { chatListeners.delete(l) }
}
const EMPTY_LOG: ChatLog = []

/** Chamado pela barra de controles (sempre montada): guarda o histórico e conta não lidas. */
export function useChatUnread(chatOpen: boolean): number {
  const { chatMessages } = useChat()
  const { localParticipant } = useLocalParticipant()
  const [seen, setSeen] = useState(0)

  useEffect(() => {
    publishChatLog(chatMessages)
  }, [chatMessages])

  useEffect(() => () => publishChatLog(EMPTY_LOG), [])

  useEffect(() => {
    if (chatOpen) setSeen(chatMessages.length)
  }, [chatOpen, chatMessages.length])

  if (chatOpen) return 0
  return chatMessages
    .slice(seen)
    .filter(m => m.from?.identity !== localParticipant.identity).length
}

export function ChatPanel() {
  const { send } = useChat()
  const chatMessages = useSyncExternalStore(subscribeChatLog, () => chatLog, () => EMPTY_LOG)
  const { localParticipant } = useLocalParticipant()
  const [text, setText] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  // Auto-scroll para última mensagem
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages.length])

  async function handleSend() {
    const msg = text.trim()
    if (!msg) return
    setText('')
    await send(msg)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Mensagens */}
      <div
        role="log"
        aria-live="polite"
        aria-label={copy.inCall.controls.chatRoom}
        className="flex-1 overflow-y-auto scrollbar-thin px-3 py-2 space-y-2"
      >
        {chatMessages.length === 0 && (
          <p className="text-sm lg:text-xs text-[var(--text-subtle)] text-center py-4">
            {copy.inCall.controls.chatEmpty}
          </p>
        )}
        {chatMessages.map((msg, i) => {
          const isOwn = msg.from?.identity === localParticipant.identity
          return (
            <div key={i} className={`flex flex-col gap-0.5 ${isOwn ? 'items-end' : 'items-start'}`}>
              <span className="text-xs lg:text-[10px] text-[var(--text-subtle)]">
                {msg.from?.name ?? msg.from?.identity ?? 'Participante'}
              </span>
              <div
                className={`
                  max-w-[90%] px-2.5 py-1.5 rounded-lg text-sm lg:text-xs leading-relaxed
                  ${isOwn
                    ? 'bg-[var(--brand-amber)]/15 text-[var(--text-primary)]'
                    : 'bg-[var(--surface-2)] text-[var(--text-primary)]'
                  }
                `}
              >
                {msg.message}
              </div>
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-zinc-800 p-2 flex gap-1.5">
        <input
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={copy.inCall.chatInput.placeholder}
          aria-label={copy.inCall.controls.chatField}
          className="
            flex-1 min-h-11 lg:min-h-0 bg-[var(--surface-2)] border border-zinc-700 rounded-lg
            px-3 py-1.5 text-base lg:text-xs text-[var(--text-primary)]
            placeholder:text-[var(--text-subtle)]
            focus:outline-none focus:border-zinc-500
          "
          maxLength={500}
        />
        <button
          onClick={handleSend}
          disabled={!text.trim()}
          title={copy.inCall.chatInput.send}
          aria-label={copy.inCall.chatInput.send}
          className="
            w-11 h-11 lg:w-8 lg:h-8 flex items-center justify-center rounded-lg
            bg-[var(--surface-2)] text-[var(--text-muted)]
            hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]
            disabled:opacity-40 disabled:cursor-not-allowed
            transition-colors cursor-pointer
          "
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}
