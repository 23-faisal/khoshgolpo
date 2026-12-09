"use client";

import { SmilePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const EMOJIS = [
  "😀",
  "😂",
  "😊",
  "😍",
  "😘",
  "😎",
  "🤔",
  "😮",
  "😢",
  "😭",
  "😡",
  "👍",
  "👎",
  "👏",
  "🙏",
  "❤️",
  "🔥",
  "🎉",
  "💯",
  "✨",
];

export function EmojiPicker({
  label,
  onSelect,
  align = "left",
  variant = "ghost",
}: {
  label: string;
  onSelect: (emoji: string) => void;
  align?: "left" | "right";
  variant?: "ghost" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant={variant}
        size="icon"
        aria-label={label}
        aria-expanded={open}
        className="size-8"
        onClick={() => setOpen((value) => !value)}
      >
        <SmilePlus />
      </Button>

      {open ? (
        <div
          className={cn(
            "bg-popover absolute bottom-10 z-50 grid w-64 grid-cols-6 gap-1 rounded-lg border p-2 shadow-lg",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="hover:bg-accent grid size-9 place-items-center rounded-md text-lg"
              onClick={() => {
                onSelect(emoji);
                setOpen(false);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
