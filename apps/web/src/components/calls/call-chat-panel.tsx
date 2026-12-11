"use client";

import type { MessageDTO } from "@khoshgolpo/shared";
import { Loader2, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useMessagesQuery } from "@/hooks/use-chat-data";
import { flattenMessages } from "@/lib/chat/cache";
import { getChatSocket } from "@/lib/chat/socket";
import { formatTime } from "@/lib/chat/time";

export function CallChatPanel({
  conversationId,
  currentUserId,
  onClose,
}: {
  conversationId: string;
  currentUserId: string;
  onClose: () => void;
}) {
  const t = useTranslations("chat");
  const tc = useTranslations("calls");
  const locale = useLocale();
  const query = useMessagesQuery(conversationId);
  const messages = flattenMessages(query.data).slice(-50);
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages.length]);

  function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;

    setError(false);
    getChatSocket().emit(
      "message:send",
      {
        conversationId,
        clientId: crypto.randomUUID(),
        type: "text",
        text: value,
      },
      (ack) => {
        if (ack.ok) setText("");
        else setError(true);
      },
    );
  }

  return (
    <aside className="bg-background text-foreground flex h-full w-full flex-col border-s md:w-80">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <h2 className="text-sm font-semibold">{tc("inCallChat")}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label={t("close")} onClick={onClose}>
          <X />
        </Button>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {query.isLoading ? (
          <div className="text-muted-foreground flex justify-center py-6">
            <Loader2 className="size-4 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <p className="text-muted-foreground py-8 text-center text-sm">{t("noMessages")}</p>
        ) : (
          messages.map((message) => (
            <ChatLine
              key={message.id}
              message={message}
              own={message.senderId === currentUserId}
              locale={locale}
              currentUserId={currentUserId}
            />
          ))
        )}
      </div>

      <form onSubmit={send} className="flex items-center gap-1 border-t p-2">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={tc("callMessagePlaceholder")}
          aria-label={tc("callMessagePlaceholder")}
          maxLength={4000}
          className="border-input bg-background min-w-0 flex-1 rounded-md border px-3 py-2 text-sm outline-none"
        />
        <Button type="submit" size="icon" aria-label={t("send")} disabled={!text.trim()}>
          <Send />
        </Button>
      </form>

      {error ? (
        <p role="alert" className="text-destructive px-3 pb-2 text-xs">
          {t("messageFailed")}
        </p>
      ) : null}
    </aside>
  );
}

function ChatLine({
  message,
  own,
  locale,
  currentUserId,
}: {
  message: MessageDTO;
  own: boolean;
  locale: string;
  currentUserId: string;
}) {
  const t = useTranslations("chat");
  const text = message.deletedAt
    ? t("deletedMessage")
    : message.type === "image"
      ? t("photo")
      : message.type === "voice"
        ? t("voiceNote")
        : message.text;

  return (
    <div className={own ? "text-end" : "text-start"}>
      <p className="text-muted-foreground text-[10px]">
        {message.senderId === currentUserId ? t("you") : message.senderName}{" "}
        {formatTime(message.createdAt, locale)}
      </p>
      <p className="bg-secondary text-secondary-foreground inline-block max-w-full rounded-md px-2 py-1 text-sm break-words">
        {text}
      </p>
    </div>
  );
}
