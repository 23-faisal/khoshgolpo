"use client";

import { Loader2, Phone, PhoneOff, Video } from "lucide-react";
import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { UserAvatar } from "@/components/chat/user-avatar";
import { CallView } from "@/components/calls/call-view";
import { useConversationsQuery } from "@/hooks/use-chat-data";
import { useCallSocket } from "@/hooks/use-call-socket";
import { useDialogFocus } from "@/hooks/use-dialog-focus";
import { useCallStore } from "@/lib/calls/store";

const ERROR_KEYS = {
  CALL_IN_PROGRESS: "callInProgress",
  CALL_FULL: "callFull",
  REMOVED: "removedFromCall",
  NOT_IN_CALL: "notAllowed",
  LIVEKIT_NOT_CONFIGURED: "notConfigured",
  RATE_LIMITED: "rateLimited",
  FORBIDDEN: "notAllowed",
  CONNECTION: "connectionFailed",
} as const;

function errorKey(code: string): (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS] | "callFailed" {
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? "callFailed";
}

export function CallManager({
  currentUser,
}: {
  currentUser: { id: string; displayName: string; isGuest: boolean };
}) {
  const t = useTranslations("calls");
  useCallSocket();

  const incoming = useCallStore((state) => state.incoming);
  const outgoing = useCallStore((state) => state.outgoing);
  const outgoingPeerName = useCallStore((state) => state.outgoingPeerName);
  const active = useCallStore((state) => state.active);
  const notice = useCallStore((state) => state.notice);
  const error = useCallStore((state) => state.error);
  const clearNotice = useCallStore((state) => state.clearNotice);
  const clearError = useCallStore((state) => state.clearError);
  const acceptIncoming = useCallStore((state) => state.acceptIncoming);
  const declineIncoming = useCallStore((state) => state.declineIncoming);
  const endActive = useCallStore((state) => state.endActive);
  const removeParticipant = useCallStore((state) => state.removeParticipant);
  const conversationsQuery = useConversationsQuery();

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(clearNotice, 5_000);
    return () => window.clearTimeout(timer);
  }, [notice, clearNotice]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(clearError, 6_000);
    return () => window.clearTimeout(timer);
  }, [error, clearError]);

  const activePeerName =
    outgoingPeerName ??
    active?.participants.find((participant) => participant.userId !== currentUser.id)
      ?.displayName ??
    active?.startedByName ??
    "";

  const activeConversation = conversationsQuery.data?.conversations.find(
    (conversation) => conversation.id === active?.conversationId,
  );
  const activeTitle =
    active?.conversationType === "group" ? active.conversationName : activePeerName;
  const canModerate =
    activeConversation?.type === "group" &&
    (activeConversation.group?.myRole === "owner" || activeConversation.group?.myRole === "admin");

  const incomingGroup = incoming?.conversationType === "group";

  const toast = error ? t(errorKey(error)) : notice ? t(notice) : null;

  return (
    <>
      {incoming ? (
        <CallDialog
          name={incomingGroup ? incoming.conversationName : incoming.startedByName}
          title={t(
            incomingGroup
              ? incoming.mode === "video"
                ? "incomingGroupVideoCall"
                : "incomingGroupAudioCall"
              : incoming.mode === "video"
                ? "incomingVideoCall"
                : "incomingAudioCall",
            { name: incoming.startedByName },
          )}
          mode={incoming.mode}
        >
          <button
            type="button"
            onClick={declineIncoming}
            className="grid size-14 place-items-center rounded-full bg-red-600 text-white transition hover:bg-red-500"
            aria-label={t("decline")}
            title={t("decline")}
          >
            <PhoneOff />
          </button>
          <button
            type="button"
            onClick={acceptIncoming}
            className="grid size-14 place-items-center rounded-full bg-emerald-600 text-white transition hover:bg-emerald-500"
            aria-label={t("accept")}
            title={t("accept")}
          >
            {incoming.mode === "video" ? <Video /> : <Phone />}
            <span className="sr-only">{t("accept")}</span>
          </button>
        </CallDialog>
      ) : null}

      {outgoing ? (
        <CallDialog
          name={outgoingPeerName ?? ""}
          title={t("calling", { name: outgoingPeerName ?? "" })}
          mode={outgoing.mode}
          onClose={endActive}
        >
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" />
            {t("ringing")}
          </div>
          <button
            type="button"
            onClick={endActive}
            className="grid size-14 place-items-center rounded-full bg-red-600 text-white transition hover:bg-red-500"
            aria-label={t("endCall")}
            title={t("endCall")}
          >
            <PhoneOff />
          </button>
        </CallDialog>
      ) : null}

      {active ? (
        <CallView
          call={active}
          title={activeTitle}
          currentUser={currentUser}
          canModerate={canModerate}
          onRemoveParticipant={removeParticipant}
          onEnded={endActive}
        />
      ) : null}

      {toast && !incoming && !outgoing && !active ? (
        <div
          role="status"
          className="bg-foreground text-background fixed bottom-5 left-1/2 z-[75] -translate-x-1/2 rounded-full px-4 py-2 text-sm shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}

function CallDialog({
  name,
  title,
  mode,
  onClose,
  children,
}: {
  name: string;
  title: string;
  mode: "audio" | "video";
  onClose?: () => void;
  children: React.ReactNode;
}) {
  const panelRef = useDialogFocus<HTMLDivElement>(true, onClose);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="bg-card text-card-foreground w-full max-w-sm rounded-2xl border p-6 text-center shadow-2xl outline-none"
      >
        <div className="relative mx-auto mb-3 w-fit">
          <UserAvatar name={name} size={72} />
          <span className="bg-primary text-primary-foreground absolute -end-2 -bottom-2 grid size-7 place-items-center rounded-full">
            {mode === "video" ? <Video className="size-3.5" /> : <Phone className="size-3.5" />}
          </span>
        </div>

        <p className="truncate text-lg font-semibold">{name}</p>
        <p className="text-muted-foreground mb-6 text-sm">{title}</p>

        <div className="flex items-center justify-center gap-6">{children}</div>
      </div>
    </div>
  );
}
