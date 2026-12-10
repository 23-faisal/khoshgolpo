"use client";

import type { MessageDTO } from "@khoshgolpo/shared";
import { ArrowDown, Loader2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { MessageBubble } from "@/components/chat/message-bubble";
import { formatDayLabel } from "@/lib/chat/time";

function dayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function MessageList({
  messages,
  currentUserId,
  otherUserId,
  groupMemberCount,
  locale,
  hasNextPage,
  isFetchingNextPage,
  focusMessageId,
  onLoadOlder,
  onReply,
  onEdit,
  onDelete,
  onReact,
}: {
  messages: MessageDTO[];
  currentUserId: string;
  otherUserId?: string;
  groupMemberCount?: number;
  locale: string;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  focusMessageId?: string | null;
  onLoadOlder: () => void;
  onReply: (message: MessageDTO) => void;
  onEdit: (message: MessageDTO) => void;
  onDelete: (message: MessageDTO) => void;
  onReact: (message: MessageDTO, emoji: string) => void;
}) {
  const t = useTranslations("chat");
  const scrollRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<{ height: number; top: number } | null>(null);
  const loadingOlderRef = useRef(false);
  const initializedRef = useRef(false);
  const nearBottomRef = useRef(true);
  const lastNewestRef = useRef<string | null>(null);
  const [showJump, setShowJump] = useState(false);

  const newestId = messages[messages.length - 1]?.id ?? null;
  const lastOwnId = [...messages]
    .reverse()
    .find((message) => message.senderId === currentUserId)?.id;
  const lastOwnMessage = messages.find((message) => message.id === lastOwnId);
  const lastOwnSeenCount = lastOwnMessage
    ? lastOwnMessage.readBy.filter((readerId) => readerId !== currentUserId).length
    : 0;

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    if (restoreRef.current) {
      element.scrollTop = element.scrollHeight - restoreRef.current.height + restoreRef.current.top;
      restoreRef.current = null;
      loadingOlderRef.current = false;
    } else if (!initializedRef.current && messages.length > 0) {
      element.scrollTop = element.scrollHeight;
      initializedRef.current = true;
    } else if (newestId && newestId !== lastNewestRef.current && nearBottomRef.current) {
      element.scrollTop = element.scrollHeight;
    }

    lastNewestRef.current = newestId;
  }, [messages.length, newestId, messages]);

  function handleScroll() {
    const element = scrollRef.current;
    if (!element) return;

    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    nearBottomRef.current = distance < 120;
    setShowJump(distance > 250);

    if (element.scrollTop < 80 && hasNextPage && !isFetchingNextPage && !loadingOlderRef.current) {
      loadingOlderRef.current = true;
      restoreRef.current = { height: element.scrollHeight, top: element.scrollTop };
      onLoadOlder();
    }
  }

  function jumpToLatest() {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  }

  useLayoutEffect(() => {
    if (!focusMessageId) return;
    const container = scrollRef.current;
    const target = container?.querySelector<HTMLElement>(`[data-message-id="${focusMessageId}"]`);
    target?.scrollIntoView({ block: "center" });
  }, [focusMessageId, messages]);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto px-3 py-4 sm:px-5"
        data-testid="message-list"
      >
        {isFetchingNextPage ? (
          <div className="text-muted-foreground flex justify-center py-3">
            <Loader2 className="size-4 animate-spin" />
            <span className="sr-only">{t("connecting")}</span>
          </div>
        ) : null}

        {messages.length === 0 ? (
          <div className="text-muted-foreground grid h-full place-items-center px-6 text-center text-sm">
            {t("noMessages")}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((message, index) => {
              const previous = messages[index - 1];
              const newDay = !previous || dayKey(previous.createdAt) !== dayKey(message.createdAt);
              const sameSender = previous?.senderId === message.senderId;
              const closeInTime =
                previous &&
                new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() <
                  5 * 60 * 1000;
              const showAvatar = !previous || !sameSender || !closeInTime || newDay;

              return (
                <div key={message.id} data-message-id={message.id} className="flex flex-col gap-3">
                  {newDay ? (
                    <div className="text-muted-foreground my-2 text-center text-xs">
                      {formatDayLabel(message.createdAt, locale, t("today"), t("yesterday"))}
                    </div>
                  ) : null}

                  <MessageBubble
                    message={message}
                    own={message.senderId === currentUserId}
                    showAvatar={showAvatar}
                    seen={Boolean(
                      !groupMemberCount &&
                      message.id === lastOwnId &&
                      otherUserId &&
                      message.readBy.includes(otherUserId),
                    )}
                    seenCount={
                      groupMemberCount && message.id === lastOwnId ? lastOwnSeenCount : undefined
                    }
                    locale={locale}
                    currentUserId={currentUserId}
                    onReply={onReply}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onReact={onReact}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showJump ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="absolute right-4 bottom-4 gap-1.5 shadow-md"
          onClick={jumpToLatest}
        >
          <ArrowDown className="size-4" />
          {t("jumpToLatest")}
        </Button>
      ) : null}
    </div>
  );
}
