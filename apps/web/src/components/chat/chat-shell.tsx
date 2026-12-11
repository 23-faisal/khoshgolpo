"use client";

import { MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { ChatWindow } from "@/components/chat/chat-window";
import { CallManager } from "@/components/calls/call-manager";
import { ConversationList } from "@/components/chat/conversation-list";
import { useConversationsQuery } from "@/hooks/use-chat-data";
import { useChatSocket } from "@/hooks/use-chat-socket";
import { useChatStore } from "@/lib/chat/store";
import { cn } from "@/lib/utils";

export function ChatShell({
  currentUser,
  initialConversationId,
}: {
  currentUser: { id: string; displayName: string; image?: string; isGuest: boolean };
  initialConversationId?: string;
}) {
  const t = useTranslations("chat");
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId ?? null);
  const conversationsQuery = useConversationsQuery();
  const setActiveConversation = useChatStore((state) => state.setActiveConversation);

  useChatSocket(currentUser.id);

  useEffect(() => {
    setActiveConversation(selectedId);
  }, [selectedId, setActiveConversation]);

  const selected =
    conversationsQuery.data?.conversations.find((conversation) => conversation.id === selectedId) ??
    null;

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] w-full overflow-hidden">
      <aside
        className={cn(
          "bg-card/40 min-h-0 w-full flex-col border-e md:flex md:w-80 lg:w-96",
          selected ? "hidden md:flex" : "flex",
        )}
      >
        <ConversationList
          currentUser={currentUser}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </aside>

      <section
        className={cn(
          "bg-background relative min-h-0 min-w-0 flex-1 flex-col",
          selected ? "flex" : "hidden md:flex",
        )}
      >
        {selected ? (
          <ChatWindow
            key={selected.id}
            conversation={selected}
            currentUser={currentUser}
            onBack={() => setSelectedId(null)}
          />
        ) : (
          <div className="text-muted-foreground grid h-full flex-1 place-items-center px-8 text-center">
            <div className="max-w-sm">
              <span className="bg-secondary text-secondary-foreground mx-auto mb-4 grid size-14 place-items-center rounded-full">
                <MessageCircle className="size-7" />
              </span>
              <h2 className="text-foreground text-lg font-semibold">{t("selectConversation")}</h2>
              <p className="mt-1 text-sm">{t("selectConversationHint")}</p>
            </div>
          </div>
        )}
      </section>

      <CallManager currentUser={currentUser} />
    </div>
  );
}
