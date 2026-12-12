"use client";

import type { MediaAttachment, MessageDTO } from "@khoshgolpo/shared";
import { MAX_IMAGE_BYTES, MAX_VOICE_NOTE_BYTES } from "@khoshgolpo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, Mic, Send, Square, X } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { EmojiPicker } from "@/components/chat/emoji-picker";
import { ChatApiError, uploadMedia } from "@/lib/chat/api";
import { appendMessage, chatKeys, dropMessage, type MessagesData } from "@/lib/chat/cache";
import { getChatSocket } from "@/lib/chat/socket";
import { useVoiceRecorder } from "@/hooks/use-voice-recorder";

type OutgoingMessage =
  | { type: "text"; text: string; replyToId?: string }
  | { type: "image" | "voice"; media: MediaAttachment; replyToId?: string };

type ErrorKey =
  | "fileTooLarge"
  | "micDenied"
  | "microphoneUnsupported"
  | "voiceGuestRestricted"
  | "uploadFailed"
  | "uploadsNotConfigured"
  | "messageFailed";

function errorLabel(code: string | null): ErrorKey | null {
  if (!code) return null;

  const known: Record<string, ErrorKey> = {
    FILE_TOO_LARGE: "fileTooLarge",
    micDenied: "micDenied",
    microphoneUnsupported: "microphoneUnsupported",
    voiceGuestRestricted: "voiceGuestRestricted",
    uploadFailed: "uploadFailed",
    UPLOADS_NOT_CONFIGURED: "uploadsNotConfigured",
    messageFailed: "messageFailed",
  };

  return known[code] ?? "uploadFailed";
}

export function MessageComposer({
  conversationId,
  currentUser,
  replyTo,
  editing,
  onCancelReply,
  onCancelEdit,
}: {
  conversationId: string;
  currentUser: { id: string; displayName: string; isGuest: boolean };
  replyTo: MessageDTO | null;
  editing: MessageDTO | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
}) {
  const t = useTranslations("chat");
  const queryClient = useQueryClient();
  const recorder = useVoiceRecorder();

  const [text, setText] = useState(editing?.text ?? "");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<"image" | "voice" | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingAtRef = useRef(0);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      getChatSocket().emit("typing:stop", { conversationId });
    };
  }, [conversationId]);

  function emitTyping() {
    const socket = getChatSocket();
    const now = Date.now();

    if (now - lastTypingAtRef.current > 2_000) {
      lastTypingAtRef.current = now;
      socket.emit("typing:start", { conversationId });
    }

    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      socket.emit("typing:stop", { conversationId });
      lastTypingAtRef.current = 0;
    }, 1_500);
  }

  function stopTyping() {
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = null;
    lastTypingAtRef.current = 0;
    getChatSocket().emit("typing:stop", { conversationId });
  }

  function emitMessage(input: OutgoingMessage) {
    const socket = getChatSocket();
    const clientId = crypto.randomUUID();
    const now = new Date().toISOString();
    const replyPreview = replyTo
      ? {
          id: replyTo.id,
          senderId: replyTo.senderId,
          senderName: replyTo.senderName,
          type: replyTo.type,
          text: replyTo.text,
          deleted: Boolean(replyTo.deletedAt),
        }
      : undefined;

    const optimistic: MessageDTO = {
      id: `temp:${clientId}`,
      conversationId,
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      type: input.type,
      text: input.type === "text" ? input.text : "",
      mediaUrl: input.type === "text" ? undefined : input.media.url,
      mediaWidth: input.type === "image" ? input.media.width : undefined,
      mediaHeight: input.type === "image" ? input.media.height : undefined,
      mediaDurationMs: input.type === "voice" ? input.media.durationMs : undefined,
      replyTo: replyPreview,
      reactions: [],
      readBy: [currentUser.id],
      clientId,
      createdAt: now,
    };

    queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (data) =>
      appendMessage(data, optimistic),
    );

    const payload = {
      conversationId,
      clientId,
      type: input.type,
      ...(input.type === "text" ? { text: input.text } : { media: input.media }),
      ...(input.replyToId ? { replyToId: input.replyToId } : {}),
    };

    socket.emit("message:send", payload, (ack) => {
      if (!ack.ok) {
        queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (data) =>
          dropMessage(data, optimistic.id),
        );
        setError(ack.error === "FILE_TOO_LARGE" ? "FILE_TOO_LARGE" : "messageFailed");
        return;
      }

      queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (data) =>
        appendMessage(data, ack.data.message),
      );
    });
  }

  function handleSubmit() {
    const trimmed = text.trim();

    if (editing) {
      if (!trimmed) return;

      const socket = getChatSocket();
      socket.emit("message:edit", { messageId: editing.id, text: trimmed }, (ack) => {
        if (!ack.ok) {
          setError("messageFailed");
          return;
        }
        onCancelEdit();
        setText("");
      });
      return;
    }

    if (!trimmed) return;

    emitMessage({
      type: "text",
      text: trimmed,
      replyToId: replyTo?.id,
    });

    setText("");
    onCancelReply();
    stopTyping();
  }

  async function handleImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > MAX_IMAGE_BYTES) {
      setError("FILE_TOO_LARGE");
      return;
    }

    setError(null);
    setUploading("image");

    try {
      const { media } = await uploadMedia("image", file);
      emitMessage({ type: "image", media, replyToId: replyTo?.id });
      onCancelReply();
    } catch (uploadError) {
      setError(uploadError instanceof ChatApiError ? uploadError.code : "uploadFailed");
    } finally {
      setUploading(null);
    }
  }

  async function startRecording() {
    setError(null);
    const startError = await recorder.start();
    if (startError) {
      setError(startError);
      return;
    }
    stopTyping();
  }

  async function finishRecording() {
    const durationMs = recorder.seconds * 1_000;
    const file = await recorder.stop();
    if (!file) return;

    if (file.size > MAX_VOICE_NOTE_BYTES) {
      setError("FILE_TOO_LARGE");
      return;
    }

    setError(null);
    setUploading("voice");

    try {
      const { media } = await uploadMedia("voice", file);
      emitMessage({ type: "voice", media: { ...media, durationMs }, replyToId: replyTo?.id });
      onCancelReply();
    } catch (uploadError) {
      setError(uploadError instanceof ChatApiError ? uploadError.code : "uploadFailed");
    } finally {
      setUploading(null);
    }
  }

  function insertEmoji(emoji: string) {
    setText((current) => `${current}${emoji}`);
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      const end = textarea.value.length;
      textarea.setSelectionRange(end, end);
    });
  }

  const label = errorLabel(error);

  return (
    <div className="bg-background/95 border-t p-2 sm:p-3">
      {label ? (
        <div
          role="alert"
          className="text-destructive mb-2 flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1.5 text-xs"
        >
          <span>{t(label)}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-5"
            aria-label={t("close")}
            onClick={() => setError(null)}
          >
            <X className="size-3" />
          </Button>
        </div>
      ) : null}

      {editing ? (
        <div className="bg-muted/60 mb-2 flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs">
          <span className="truncate">
            <span className="text-primary font-medium">{t("edit")}: </span>
            {editing.text}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label={t("cancel")}
            onClick={() => {
              onCancelEdit();
              setText("");
            }}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ) : replyTo ? (
        <div className="bg-muted/60 mb-2 flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs">
          <span className="truncate">
            <span className="text-primary font-medium">
              {t("replyingTo", { name: replyTo.senderName })}
            </span>
            <span className="text-muted-foreground">
              {" · "}
              {replyTo.deletedAt
                ? t("deletedMessage")
                : replyTo.type === "image"
                  ? t("photo")
                  : replyTo.type === "voice"
                    ? t("voiceNote")
                    : replyTo.text}
            </span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label={t("cancel")}
            onClick={onCancelReply}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ) : null}

      {recorder.isRecording ? (
        <div className="flex items-center gap-2">
          <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden />
          <span className="text-sm font-medium">
            {t("recording", { seconds: recorder.seconds })}
          </span>
          <span className="flex-1" />
          <Button
            type="button"
            variant="destructive"
            size="icon"
            aria-label={t("cancelRecording")}
            onClick={recorder.cancel}
          >
            <X />
          </Button>
          <Button
            type="button"
            size="icon"
            aria-label={t("stopRecording")}
            onClick={() => void finishRecording()}
          >
            <Square />
          </Button>
        </div>
      ) : (
        <div className="flex items-end gap-1">
          <EmojiPicker label={t("react")} onSelect={insertEmoji} />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(event) => void handleImage(event)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={t("attachImage")}
            disabled={uploading !== null}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading === "image" ? <Loader2 className="animate-spin" /> : <ImagePlus />}
          </Button>

          <textarea
            ref={textareaRef}
            value={text}
            rows={1}
            maxLength={4000}
            autoFocus={Boolean(editing)}
            placeholder={t("messagePlaceholder")}
            aria-label={t("messagePlaceholder")}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 max-h-32 min-h-9 flex-1 resize-none rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"
            onChange={(event) => {
              setText(event.target.value);
              event.target.style.height = "auto";
              event.target.style.height = `${Math.min(event.target.scrollHeight, 128)}px`;
              emitTyping();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                handleSubmit();
              }
            }}
            onBlur={stopTyping}
          />

          {currentUser.isGuest ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t("recordVoice")}
              title={t("voiceGuestRestricted")}
              disabled
            >
              <Mic />
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t("recordVoice")}
              disabled={uploading !== null}
              onClick={() => void startRecording()}
            >
              {uploading === "voice" ? <Loader2 className="animate-spin" /> : <Mic />}
            </Button>
          )}

          <Button
            type="button"
            size="icon"
            className="size-9"
            aria-label={t("send")}
            disabled={(!text.trim() && !editing) || uploading !== null}
            onClick={handleSubmit}
          >
            {uploading ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </div>
      )}
    </div>
  );
}
