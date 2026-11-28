"use client"

import { useState } from "react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"]

const EMOJIS = [
  "😀", "😁", "😂", "🤣", "😊", "😍", "🥰", "😘", "😎", "🤩", "🥳", "😇",
  "🙂", "😉", "😌", "🤔", "🤨", "😐", "😴", "😅", "😬", "🙃", "😏", "😢",
  "😭", "😤", "😡", "🤯", "😱", "🥹", "🤗", "🤝", "👍", "👎", "👏", "🙌",
  "🙏", "💪", "👋", "✌️", "👌", "🤞", "❤️", "🧡", "💛", "💚", "💙", "💜",
  "🔥", "✨", "🎉", "💯", "✅", "❌", "⭐", "☕", "🍕", "🌧️", "🌞", "🚀",
]

interface EmojiPickerProps {
  onPick: (emoji: string) => void
  trigger: React.ReactElement
  label?: string
  side?: "top" | "bottom"
  align?: "start" | "center" | "end"
}

export function EmojiPicker({ onPick, trigger, label = "Emoji", side = "top", align = "start" }: EmojiPickerProps) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} />
      <PopoverContent side={side} align={align} sideOffset={8} className="w-[18.5rem] p-2">
        <div role="grid" aria-label={label} className="grid grid-cols-8 gap-0.5">
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={emoji}
              onClick={() => {
                onPick(emoji)
                setOpen(false)
              }}
              className="flex size-8 items-center justify-center rounded-lg text-xl transition-transform outline-none hover:scale-110 hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:scale-100"
            >
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** One-tap reactions row used in the message toolbar. */
export function QuickReactions({ onPick, mine }: { onPick: (emoji: string) => void; mine: string[] }) {
  return (
    <div role="group" aria-label="React" className="flex gap-0.5">
      {QUICK_REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={`React with ${emoji}`}
          aria-pressed={mine.includes(emoji)}
          onClick={() => onPick(emoji)}
          className="flex size-9 items-center justify-center rounded-full text-xl transition-transform outline-none hover:scale-115 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary-soft motion-reduce:hover:scale-100"
        >
          {emoji}
        </button>
      ))}
    </div>
  )
}
