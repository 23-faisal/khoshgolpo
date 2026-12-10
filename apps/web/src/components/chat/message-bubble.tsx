"use client";

import type { MessageDTO } from "@khoshgolpo/shared";
import { QUICK_REACTIONS } from "@khoshgolpo/shared";
import { CheckCheck, Pencil, Reply, SmilePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/chat/user-avatar";
import { formatDuration, formatTime } from "@/lib/chat/time";
import { cn } from "@/lib/utils";

export function MessageBubble({
  message,
  own,
  showAvatar,
  seen,
  seenCount,
  locale,
  currentUserId,
  onReply,
  onEdit,
  onDelete,
  onReact,
}: {
  message: MessageDTO;
  own: boolean;
  showAvatar: boolean;
  seen: boolean;
  seenCount?: number;
  locale: string;
  currentUserId: string;
  onReply: (message: MessageDTO) => void;
  onEdit: (message: MessageDTO) => void;
  onDelete: (message: MessageDTO) => void;
  onReact: (message: MessageDTO, emoji: string) => void;
}) {
  const t = useTranslations("chat");
  const [showReactions, setShowReactions] = useState(false);
  const deleted = Boolean(message.deletedAt);

  return (
    <div className={cn("group flex w-full gap-2", own ? "flex-row-reverse" : "flex-row")}>
      {!own ? (
        showAvatar ? (
          <UserAvatar name={message.senderName || "?"} size={28} className="mt-1" />
        ) : (
          <span className="w-7 shrink-0" aria-hidden />
        )
      ) : null}

      <div className={cn("flex max-w-[85%] flex-col gap-1 sm:max-w-[70%]", own && "items-end")}>
        {!own && showAvatar ? (
          <span className="text-muted-foreground px-1 text-xs font-medium">
            {message.senderName}
          </span>
        ) : null}

        {message.replyTo ? (
          <div
            className={cn(
              "border-primary/40 bg-muted/70 max-w-full rounded-md border-s-2 px-2 py-1 text-xs",
              own && "items-end",
            )}
          >
            <span className="text-primary block font-medium">
              {t("replyingTo", { name: message.replyTo.senderName || "?" })}
            </span>
            <span className="text-muted-foreground line-clamp-2">
              {message.replyTo.deleted
                ? t("deletedMessage")
                : message.replyTo.type === "image"
                  ? t("photo")
                  : message.replyTo.type === "voice"
                    ? t("voiceNote")
                    : message.replyTo.text}
            </span>
          </div>
        ) : null}

        <div
          className={cn(
            "rounded-2xl px-3 py-2 text-sm shadow-xs",
            own
              ? "bg-primary text-primary-foreground rounded-br-sm"
              : "bg-muted text-foreground rounded-bl-sm",
          )}
        >
          {deleted ? (
            <span className="italic opacity-80">{t("deletedMessage")}</span>
          ) : message.type === "image" && message.mediaUrl ? (
            <div className="overflow-hidden rounded-lg">
              <Image
                src={message.mediaUrl}
                alt={t("photo")}
                width={message.mediaWidth ?? 480}
                height={message.mediaHeight ?? 360}
                sizes="(max-width: 768px) 70vw, 320px"
                className="h-auto max-h-80 w-auto max-w-full object-contain"
              />
            </div>
          ) : message.type === "voice" && message.mediaUrl ? (
            <div className="flex flex-col gap-1">
              <audio controls preload="metadata" src={message.mediaUrl} className="h-9 w-56" />
              {message.mediaDurationMs ? (
                <span className="text-[11px] opacity-80">
                  {formatDuration(message.mediaDurationMs)}
                </span>
              ) : null}
            </div>
          ) : (
            <p className="break-words whitespace-pre-wrap">{message.text}</p>
          )}
        </div>

        {message.reactions.length > 0 ? (
          <div className={cn("flex flex-wrap gap-1", own && "justify-end")}>
            {message.reactions.map((reaction) => (
              <button
                key={reaction.emoji}
                type="button"
                onClick={() => onReact(message, reaction.emoji)}
                aria-label={`${reaction.emoji} ${reaction.userIds.length}`}
                className={cn(
                  "bg-muted hover:bg-accent flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs",
                  reaction.userIds.includes(currentUserId) && "border-primary/60",
                )}
              >
                <span>{reaction.emoji}</span>
                <span>{reaction.userIds.length}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className={cn("flex items-center gap-2 px-1", own && "flex-row-reverse")}>
          <span className="text-muted-foreground text-[11px]">
            {formatTime(message.createdAt, locale)}
            {message.editedAt && !deleted ? ` · ${t("edited")}` : ""}
          </span>

          {own && !deleted && (seen || (seenCount ?? 0) > 0) ? (
            <span className="text-muted-foreground flex items-center gap-0.5 text-[11px]">
              <CheckCheck className="size-3" />
              {seenCount && seenCount > 0 ? t("seenBy", { count: seenCount }) : t("seen")}
            </span>
          ) : null}

          {!deleted ? (
            <span className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground size-6"
                aria-label={t("reply")}
                onClick={() => onReply(message)}
              >
                <Reply className="size-3.5" />
              </Button>

              <div className="relative">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground size-6"
                  aria-label={t("react")}
                  aria-expanded={showReactions}
                  onClick={() => setShowReactions((value) => !value)}
                >
                  <SmilePlus className="size-3.5" />
                </Button>
                {showReactions ? (
                  <div
                    className={cn(
                      "bg-popover absolute bottom-7 z-40 flex gap-0.5 rounded-full border p-1 shadow-lg",
                      own ? "right-0" : "left-0",
                    )}
                  >
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="hover:bg-accent grid size-7 place-items-center rounded-full text-base"
                        onClick={() => {
                          onReact(message, emoji);
                          setShowReactions(false);
                        }}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {own && message.type === "text" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground size-6"
                  aria-label={t("edit")}
                  onClick={() => onEdit(message)}
                >
                  <Pencil className="size-3.5" />
                </Button>
              ) : null}

              {own ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive size-6"
                  aria-label={t("delete")}
                  onClick={() => onDelete(message)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
