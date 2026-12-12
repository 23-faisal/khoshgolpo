"use client";

import type { ConversationDTO } from "@khoshgolpo/shared";
import { Loader2, LogOut, Plus, Search, Users, X } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { logoutAction } from "@/app/actions/auth";
import { CreateGroupDialog } from "@/components/chat/create-group-dialog";
import { DiscoverGroupsDialog } from "@/components/chat/discover-groups-dialog";
import { Button } from "@/components/ui/button";
import { QueryError } from "@/components/query-error";
import { UserAvatar } from "@/components/chat/user-avatar";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  useConversationsQuery,
  useStartConversationMutation,
  useUserSearchQuery,
} from "@/hooks/use-chat-data";
import { useChatStore } from "@/lib/chat/store";
import { formatTime } from "@/lib/chat/time";
import { cn } from "@/lib/utils";
import { useLocale } from "next-intl";

function conversationTitle(conversation: ConversationDTO, fallback: string): string {
  if (conversation.type === "group") return conversation.group?.name ?? fallback;
  return conversation.otherUser?.displayName ?? fallback;
}

export function ConversationList({
  currentUser,
  selectedId,
  onSelect,
}: {
  currentUser: { id: string; displayName: string; isGuest: boolean };
  selectedId: string | null;
  onSelect: (conversationId: string) => void;
}) {
  const t = useTranslations("chat");
  const tc = useTranslations("common");
  const locale = useLocale();
  const onlineUserIds = useChatStore((state) => state.onlineUserIds);

  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);
  const conversationsQuery = useConversationsQuery();
  const searchQuery = useUserSearchQuery(debouncedSearch);
  const startMutation = useStartConversationMutation();

  const searching = search.trim().length > 0;

  function startChat(userId: string) {
    startMutation.mutate(userId, {
      onSuccess: ({ conversation }) => {
        onSelect(conversation.id);
        setSearch("");
      },
    });
  }

  return (
    <>
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between gap-2 p-3 pb-2">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">{t("conversations")}</h1>
            <p className="text-muted-foreground text-xs">
              {t("signedInAs", { name: currentUser.displayName })}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("newGroup")}
              title={currentUser.isGuest ? t("guestGroupRestricted") : t("newGroup")}
              disabled={currentUser.isGuest}
              onClick={() => setCreateOpen(true)}
            >
              <Plus />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("discoverGroups")}
              title={t("discoverGroups")}
              onClick={() => setDiscoverOpen(true)}
            >
              <Users />
            </Button>
            {currentUser.isGuest ? (
              <span className="bg-secondary text-secondary-foreground rounded-full px-2 py-0.5 text-[11px] font-medium">
                {t("guestBadge")}
              </span>
            ) : null}
          </div>
        </div>

        <div className="px-3 pb-2">
          <div className="border-input bg-background focus-within:border-ring focus-within:ring-ring/50 flex items-center gap-2 rounded-md border px-2 focus-within:ring-[3px]">
            <Search className="text-muted-foreground size-4 shrink-0" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("searchPeoplePlaceholder")}
              aria-label={t("searchPeople")}
              className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
            />
            {search ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6"
                aria-label={t("deleteSearch")}
                onClick={() => setSearch("")}
              >
                <X className="size-3.5" />
              </Button>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {searching ? (
            <div>
              <p className="text-muted-foreground px-2 py-1 text-xs font-medium uppercase">
                {t("people")}
              </p>

              {searchQuery.isLoading ? (
                <div className="text-muted-foreground flex justify-center py-6">
                  <Loader2 className="size-4 animate-spin" />
                </div>
              ) : searchQuery.isError ? (
                <QueryError onRetry={() => void searchQuery.refetch()} />
              ) : searchQuery.data?.users.length ? (
                <ul className="flex flex-col gap-0.5">
                  {searchQuery.data.users.map((user) => (
                    <li key={user.id}>
                      <button
                        type="button"
                        disabled={startMutation.isPending}
                        onClick={() => startChat(user.id)}
                        className="hover:bg-accent flex w-full items-center gap-2 rounded-md px-2 py-2 text-start disabled:opacity-60"
                      >
                        <UserAvatar
                          name={user.displayName}
                          image={user.image}
                          online={onlineUserIds.includes(user.id)}
                          size={36}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium">{user.displayName}</span>
                            {user.isGuest ? (
                              <span className="bg-secondary text-secondary-foreground rounded-full px-1.5 text-[10px]">
                                {t("guestBadge")}
                              </span>
                            ) : null}
                          </span>
                          <span className="text-muted-foreground block text-xs">
                            {t("startChat")}
                          </span>
                        </span>
                        {startMutation.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground px-2 py-6 text-center text-sm">
                  {t("noPeople")}
                </p>
              )}
            </div>
          ) : conversationsQuery.isLoading ? (
            <div className="text-muted-foreground flex justify-center py-6">
              <Loader2 className="size-4 animate-spin" />
            </div>
          ) : conversationsQuery.isError ? (
            <QueryError onRetry={() => void conversationsQuery.refetch()} />
          ) : conversationsQuery.data?.conversations.length ? (
            <ul className="flex flex-col gap-0.5">
              {conversationsQuery.data.conversations.map((conversation) => {
                const title = conversationTitle(conversation, t("title"));
                const otherUser =
                  conversation.type === "direct" ? conversation.otherUser : undefined;
                const last = conversation.lastMessage;
                const previewText = last
                  ? last.type === "image"
                    ? t("photo")
                    : last.type === "voice"
                      ? t("voiceNote")
                      : last.text || t("deletedMessage")
                  : t("noMessages");
                const preview =
                  conversation.type === "group" &&
                  last?.senderName &&
                  last.senderId !== currentUser.id
                    ? `${last.senderName}: ${previewText}`
                    : previewText;

                return (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(conversation.id)}
                      aria-current={selectedId === conversation.id ? "true" : undefined}
                      className={cn(
                        "hover:bg-accent flex w-full items-center gap-2 rounded-md px-2 py-2 text-start",
                        selectedId === conversation.id && "bg-accent",
                      )}
                    >
                      <UserAvatar
                        name={title}
                        image={otherUser?.image}
                        online={otherUser ? onlineUserIds.includes(otherUser.id) : false}
                        size={40}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{title}</span>
                          {last ? (
                            <span className="text-muted-foreground shrink-0 text-[11px]">
                              {formatTime(last.createdAt, locale)}
                            </span>
                          ) : null}
                        </span>
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground truncate text-xs">{preview}</span>
                          {conversation.unreadCount > 0 ? (
                            <span className="bg-primary text-primary-foreground grid min-w-5 shrink-0 place-items-center rounded-full px-1 text-[10px] font-semibold">
                              {conversation.unreadCount}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="text-muted-foreground px-4 py-10 text-center">
              <p className="text-sm font-medium">{t("noConversations")}</p>
              <p className="mt-1 text-xs">{t("noConversationsHint")}</p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t p-3">
          <UserAvatar name={currentUser.displayName} size={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{currentUser.displayName}</p>
            {currentUser.isGuest ? (
              <p className="text-muted-foreground truncate text-[11px]">{t("guestLimits")}</p>
            ) : null}
          </div>
          <form action={logoutAction}>
            <Button type="submit" variant="ghost" size="icon" aria-label={tc("signOut")}>
              <LogOut />
            </Button>
          </form>
        </div>
      </div>

      <CreateGroupDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(conversationId) => {
          setCreateOpen(false);
          onSelect(conversationId);
        }}
      />
      <DiscoverGroupsDialog
        open={discoverOpen}
        onClose={() => setDiscoverOpen(false)}
        onJoined={(conversationId) => {
          setDiscoverOpen(false);
          onSelect(conversationId);
        }}
      />
    </>
  );
}
