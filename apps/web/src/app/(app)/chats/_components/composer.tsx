"use client"

import { useEffect, useRef, useState } from "react"
import { PencilIcon, ReplyIcon, SendHorizontalIcon, SmileIcon, XIcon } from "lucide-react"
import { EmojiPicker } from "@/components/relay/emoji-picker"
import { useRelayStore } from "@/stores/relay-store"
import { useSettingsStore } from "@/stores/settings-store"
import { runAction } from "@/lib/run-action"
import { cn } from "@/lib/utils"
import type { Message } from "@/lib/relay/types"

const MAX_LENGTH = 4000

export type ComposerMode = { kind: "reply"; message: Message } | { kind: "edit"; message: Message } | null

interface ComposerProps {
  chatId: string
  placeholder: string
  mode: ComposerMode
  modeAuthor?: string
  onClearMode(): void
}

export function Composer({ chatId, placeholder, mode, modeAuthor, onClearMode }: ComposerProps) {
  const draft = useRelayStore((s) => s.drafts[chatId] ?? "")
  const setDraft = useRelayStore((s) => s.setDraft)
  const setTyping = useRelayStore((s) => s.setTyping)
  const sendMessage = useRelayStore((s) => s.sendMessage)
  const editMessage = useRelayStore((s) => s.editMessage)
  const enterToSend = useSettingsStore((s) => s.enterToSend)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // Editing works on its own copy so the draft for new messages is kept.
  const [editText, setEditText] = useState<string | null>(null)

  const editing = mode?.kind === "edit"
  const text = editing ? (editText ?? mode.message.body) : draft
  const canSend = text.trim().length > 0 && (!editing || text.trim() !== mode.message.body)

  useEffect(() => {
    // Focus when switching chats or entering reply/edit — only with a mouse, so
    // phones don't pop the keyboard just from opening a chat.
    if (mode || window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus()
  }, [chatId, mode])

  function update(value: string) {
    if (editing) return setEditText(value)
    setDraft(chatId, value)
    setTyping(chatId, value.trim().length > 0)
  }

  function clearMode() {
    setEditText(null)
    onClearMode()
  }

  async function submit() {
    if (!canSend) return
    if (editing) {
      const ok = await runAction(editMessage(mode.message.id, text))
      if (ok !== undefined) clearMode()
      return
    }
    const replyToId = mode?.kind === "reply" ? mode.message.id : undefined
    setDraft(chatId, "")
    clearMode()
    void runAction(sendMessage(chatId, text, replyToId))
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape" && mode) {
      event.preventDefault()
      clearMode()
      return
    }
    const wantsSend = enterToSend ? !event.shiftKey : event.metaKey || event.ctrlKey
    if (event.key === "Enter" && wantsSend && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void submit()
    }
  }

  function insertEmoji(emoji: string) {
    const el = inputRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    update(text.slice(0, start) + emoji + text.slice(end))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  return (
    <div className="shrink-0 border-t bg-background px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4">
      <div className="mx-auto max-w-4xl">
        {mode && (
          <div className="mb-2 flex items-center gap-3 rounded-xl bg-muted px-3 py-2">
            {mode.kind === "reply" ? <ReplyIcon className="size-4 shrink-0 text-primary-strong" /> : <PencilIcon className="size-4 shrink-0 text-primary-strong" />}
            <div className="min-w-0 flex-1 border-s-2 border-primary ps-2.5 text-sm">
              <p className="font-semibold text-primary-strong">{mode.kind === "reply" ? `Replying to ${modeAuthor}` : "Edit message"}</p>
              <p className="truncate text-muted-foreground">{mode.message.body}</p>
            </div>
            <button
              type="button"
              aria-label={mode.kind === "reply" ? "Cancel reply" : "Cancel editing"}
              onClick={clearMode}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <XIcon className="size-4" />
            </button>
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div className="flex min-w-0 flex-1 items-end rounded-3xl border border-input bg-card ps-1 transition-colors focus-within:border-ring dark:bg-input/30">
            <EmojiPicker
              onPick={insertEmoji}
              trigger={
                <button
                  type="button"
                  aria-label="Insert emoji"
                  className="m-0.5 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <SmileIcon className="size-5" />
                </button>
              }
            />
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              maxLength={MAX_LENGTH}
              onChange={(e) => update(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={placeholder}
              aria-label="Message"
              className="field-sizing-content max-h-40 min-h-11 w-full resize-none bg-transparent py-2.5 pe-4 text-[length:var(--chat-text)] leading-snug outline-none placeholder:text-muted-foreground"
            />
          </div>
          <button
            type="submit"
            disabled={!canSend}
            aria-label={editing ? "Save edit" : "Send message"}
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-[opacity,transform] outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-95 disabled:cursor-default disabled:opacity-40 disabled:active:scale-100",
            )}
          >
            {editing ? <PencilIcon className="size-5" /> : <SendHorizontalIcon className="size-5" />}
          </button>
        </form>
        <p className="mt-1 hidden px-4 text-[0.6875rem] text-muted-foreground sm:block">
          {enterToSend ? "Enter to send · Shift + Enter for a new line" : "Ctrl + Enter to send"}
          {mode && " · Esc to cancel"}
        </p>
      </div>
    </div>
  )
}
