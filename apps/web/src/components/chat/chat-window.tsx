"use client";

import type { ConversationDTO, MessageDTO } from "@khoshgolpo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, History, Info, Loader2, Phone, Search, Video, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { CallHistoryDialog } from "@/components/calls/call-history-dialog";
import { QueryError } from "@/components/query-error";
import { GroupInfoDialog } from "@/components/chat/group-info-dialog";
import { MessageComposer } from "@/components/chat/message-composer";
import { MessageList } from "@/components/chat/message-list";
import { UserAvatar } from "@/components/chat/user-avatar";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useMessageSearchQuery, useMessagesQuery } from "@/hooks/use-chat-data";
import { chatKeys, clearUnread, flattenMessages, type ConversationsData } from "@/lib/chat/cache";
import { getChatSocket } from "@/lib/chat/socket";
import { useChatStore } from "@/lib/chat/store";
import { useCallStore } from "@/lib/calls/store";
import { formatDayLabel, formatLastSeen, formatTime } from "@/lib/chat/time";

const EMPTY_TYPING: Record<string, { displayName: string; expiresAt: number }> = {};

export function ChatWindow({
  conversation,
  currentUser,
  onBack,
}: {
  conversation: ConversationDTO;
  currentUser: { id: string; displayName: string; isGuest: boolean };
  onBack: () => void;
}) {
  const t = useTranslations("chat");
  const tc = useTranslations("calls");
  const locale = useLocale();
  const queryClient = useQueryClient();

  const otherUser = conversation.otherUser;
  const group = conversation.group;
  const isGroup = conversation.type === "group";
  const onlineUserIds = useChatStore((state) => state.onlineUserIds);
  const typingRecord = useChatStore((state) => state.typingByConversation[conversation.id]);
  const typing = typingRecord ?? EMPTY_TYPING;
  const connectionState = useChatStore((state) => state.connectionState);

  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [editing, setEditing] = useState<MessageDTO | null>(null);
  const [actionError, setActionError] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const startCall = useCallStore((state) => state.startCall);
  const debouncedSearch = useDebouncedValue(searchTerm, 300);
  const searchQuery = useMessageSearchQuery(conversation.id, debouncedSearch);

  const messagesQuery = useMessagesQuery(conversation.id);
  const messages = useMemo(() => flattenMessages(messagesQuery.data), [messagesQuery.data]);
  const lastMessage = messages[messages.length - 1];
  const lastMessageId = lastMessage?.id;
  const [focusMessageId, setFocusMessageId] = useState<string | null>(null);

  const online = otherUser ? onlineUserIds.includes(otherUser.id) : false;
  const typingNames = Object.values(typing).map((entry) => entry.displayName);

  useEffect(() => {
    queryClient.setQueryData<ConversationsData>(chatKeys.conversations, (data) =>
      clearUnread(data, conversation.id),
    );
  }, [conversation.id, queryClient]);

  useEffect(() => {
    if (!lastMessageId) return;

    getChatSocket().emit("message:read", {
      conversationId: conversation.id,
      messageId: lastMessageId,
    });
  }, [conversation.id, lastMessageId]);

  useEffect(() => {
    function markReadOnFocus() {
      if (document.visibilityState !== "visible" || !lastMessageId) return;

      getChatSocket().emit("message:read", {
        conversationId: conversation.id,
        messageId: lastMessageId,
      });
    }

    document.addEventListener("visibilitychange", markReadOnFocus);
    return () => document.removeEventListener("visibilitychange", markReadOnFocus);
  }, [conversation.id, lastMessageId]);

  useEffect(() => {
    if (!focusMessageId) return;
    const timer = window.setTimeout(() => setFocusMessageId(null), 3_000);
    return () => window.clearTimeout(timer);
  }, [focusMessageId]);

  async function jumpToSearchResult(messageId: string) {
    setSearchOpen(false);
    setSearchTerm("");

    let data = messagesQuery.data;
    let hasMore = Boolean(messagesQuery.hasNextPage);
    let attempts = 0;

    // Older pages are cursor-paginated, so walk back a bounded number of pages.
    while (!flattenMessages(data).some((message) => message.id === messageId) && hasMore) {
      if (attempts >= 15) break;
      const result = await messagesQuery.fetchNextPage();
      data = result.data;
      hasMore = Boolean(result.hasNextPage);
      attempts += 1;
    }

    setFocusMessageId(messageId);
  }

  function handleReact(message: MessageDTO, emoji: string) {
    getChatSocket().emit("message:react", { messageId: message.id, emoji });
  }

  function handleDelete(message: MessageDTO) {
    if (!window.confirm(t("deleteConfirm"))) return;

    getChatSocket().emit("message:delete", { messageId: message.id }, (ack) => {
      setActionError(!ack.ok);
    });
  }

  const title = isGroup ? (group?.name ?? t("groups")) : (otherUser?.displayName ?? t("title"));
  const subtitle = isGroup
    ? t("memberCount", { count: group?.memberCount ?? 0 })
    : online
      ? t("online")
      : otherUser?.lastSeen
        ? t("lastSeen", { time: formatLastSeen(otherUser.lastSeen, locale) })
        : t("offline");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="bg-background/95 flex items-center gap-2 border-b px-2 py-2 sm:px-4">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label={t("backToList")}
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>

        <UserAvatar name={title} image={otherUser?.image} online={online} size={38} />

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="text-muted-foreground truncate text-xs">{subtitle}</p>
        </div>

        {!isGroup && otherUser ? (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={tc("audioCall")}
              title={tc("audioCall")}
              onClick={() => startCall(conversation.id, "audio", otherUser.displayName)}
            >
              <Phone />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={tc("videoCall")}
              title={tc("videoCall")}
              onClick={() => startCall(conversation.id, "video", otherUser.displayName)}
            >
              <Video />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={tc("callHistory")}
              title={tc("callHistory")}
              onClick={() => setHistoryOpen(true)}
            >
              <History />
            </Button>
          </>
        ) : null}

        {isGroup && group ? (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={tc("audioCall")}
              title={tc("audioCall")}
              onClick={() => startCall(conversation.id, "audio", group.name)}
            >
              <Phone />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={tc("videoCall")}
              title={tc("videoCall")}
              onClick={() => startCall(conversation.id, "video", group.name)}
            >
              <Video />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={tc("callHistory")}
              title={tc("callHistory")}
              onClick={() => setHistoryOpen(true)}
            >
              <History />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("groupInfo")}
              title={t("groupInfo")}
              onClick={() => setInfoOpen(true)}
            >
              <Info />
            </Button>
          </>
        ) : null}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("searchMessages")}
          aria-expanded={searchOpen}
          onClick={() => {
            setSearchOpen((value) => !value);
            setSearchTerm("");
          }}
        >
          {searchOpen ? <X /> : <Search />}
        </Button>
      </header>

      {connectionState !== "connected" ? (
        <div
          role="status"
          className="bg-amber-500/15 text-amber-900 dark:text-amber-200 px-3 py-1 text-center text-xs"
        >
          {connectionState === "connecting" ? t("connecting") : t("reconnecting")}
        </div>
      ) : null}

      {searchOpen ? (
        <div className="bg-popover absolute inset-x-0 top-14 z-30 mx-auto max-w-2xl border-b shadow-lg md:relative md:top-0 md:mt-0 md:rounded-b-lg">
          <div className="flex items-center gap-2 px-3 py-2">
            <Search className="text-muted-foreground size-4" />
            <input
              autoFocus
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={t("searchMessagesPlaceholder")}
              aria-label={t("searchMessages")}
              className="bg-transparent flex-1 py-1 text-sm outline-none"
            />
            {searchQuery.isFetching ? <Loader2 className="size-4 animate-spin" /> : null}
          </div>

          {debouncedSearch.trim().length >= 2 ? (
            <div className="max-h-64 overflow-y-auto border-t">
              {searchQuery.isError ? (
                <QueryError className="px-3 py-4" onRetry={() => void searchQuery.refetch()} />
              ) : searchQuery.data?.messages.length ? (
                searchQuery.data.messages.map((message) => (
                  <button
                    key={message.id}
                    type="button"
                    className="hover:bg-accent flex w-full flex-col items-start gap-0.5 px-3 py-2 text-start"
                    onClick={() => void jumpToSearchResult(message.id)}
                  >
                    <span className="flex w-full items-center justify-between gap-2 text-xs">
                      <span className="font-medium">{message.senderName}</span>
                      <span className="text-muted-foreground">
                        {formatDayLabel(message.createdAt, locale, t("today"), t("yesterday"))}{" "}
                        {formatTime(message.createdAt, locale)}
                      </span>
                    </span>
                    <span className="text-muted-foreground line-clamp-1 text-xs">
                      {message.type === "image"
                        ? t("photo")
                        : message.type === "voice"
                          ? t("voiceNote")
                          : message.text}
                    </span>
                  </button>
                ))
              ) : searchQuery.isFetching ? null : (
                <p className="text-muted-foreground px-3 py-4 text-center text-xs">
                  {t("noSearchResults")}
                </p>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="bg-destructive/10 text-destructive px-3 py-1 text-center text-xs"
        >
          {t("messageFailed")}
        </div>
      ) : null}

      {messagesQuery.isLoading ? (
        <div className="text-muted-foreground grid flex-1 place-items-center">
          <Loader2 className="size-6 animate-spin" />
        </div>
      ) : messagesQuery.isError ? (
        <QueryError
          className="grid flex-1 place-content-center"
          onRetry={() => void messagesQuery.refetch()}
        />
      ) : (
        <MessageList
          messages={messages}
          currentUserId={currentUser.id}
          otherUserId={otherUser?.id}
          groupMemberCount={isGroup ? group?.memberCount : undefined}
          locale={locale}
          hasNextPage={Boolean(messagesQuery.hasNextPage)}
          isFetchingNextPage={messagesQuery.isFetchingNextPage}
          focusMessageId={focusMessageId}
          onLoadOlder={() => void messagesQuery.fetchNextPage()}
          onReply={(message) => {
            setReplyTo(message);
            setEditing(null);
          }}
          onEdit={(message) => {
            setEditing(message);
            setReplyTo(null);
          }}
          onDelete={handleDelete}
          onReact={handleReact}
        />
      )}

      <div role="status" aria-live="polite" className="text-muted-foreground h-5 px-3 text-xs">
        {typingNames.length === 1 ? t("typing", { name: typingNames[0] ?? "" }) : null}
        {typingNames.length > 1 ? t("typingMultiple") : null}
      </div>

      <MessageComposer
        key={editing?.id ?? "composer"}
        conversationId={conversation.id}
        currentUser={currentUser}
        replyTo={replyTo}
        editing={editing}
        onCancelReply={() => setReplyTo(null)}
        onCancelEdit={() => setEditing(null)}
      />

      {!isGroup || group ? (
        <CallHistoryDialog
          conversationId={conversation.id}
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          currentUserId={currentUser.id}
        />
      ) : null}

      {isGroup && group ? (
        <GroupInfoDialog
          groupId={group.id}
          open={infoOpen}
          onClose={() => setInfoOpen(false)}
          currentUserId={currentUser.id}
          onLeft={() => {
            setInfoOpen(false);
            onBack();
          }}
        />
      ) : null}
    </div>
  );
}
