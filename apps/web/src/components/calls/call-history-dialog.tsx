"use client";

import type { CallSessionDTO } from "@khoshgolpo/shared";
import { Loader2, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { DialogShell } from "@/components/chat/dialog-shell";
import { QueryError } from "@/components/query-error";
import { useCallHistoryQuery } from "@/hooks/use-call-data";

function formatDuration(startedAt: string, endedAt?: string): string {
  if (!endedAt) return "";
  const seconds = Math.max(
    0,
    Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000),
  );
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function CallHistoryDialog({
  conversationId,
  open,
  onClose,
  currentUserId,
}: {
  conversationId: string;
  open: boolean;
  onClose: () => void;
  currentUserId: string;
}) {
  const t = useTranslations("calls");
  const locale = useLocale();
  const query = useCallHistoryQuery(conversationId, open);
  const calls = query.data?.calls ?? [];

  return (
    <DialogShell open={open} onClose={onClose} title={t("callHistory")}>
      {query.isLoading ? (
        <div className="text-muted-foreground flex justify-center py-10">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : query.isError ? (
        <QueryError onRetry={() => void query.refetch()} />
      ) : calls.length === 0 ? (
        <div className="text-muted-foreground py-8 text-center">
          <Phone className="mx-auto mb-3 size-6" />
          <p className="text-sm font-medium">{t("noCalls")}</p>
          <p className="mt-1 text-xs">{t("historyEmptyHint")}</p>
        </div>
      ) : (
        <ul className="divide-y">
          {calls.map((call) => (
            <CallRow key={call.id} call={call} currentUserId={currentUserId} locale={locale} />
          ))}
        </ul>
      )}
    </DialogShell>
  );
}

function CallRow({
  call,
  currentUserId,
  locale,
}: {
  call: CallSessionDTO;
  currentUserId: string;
  locale: string;
}) {
  const t = useTranslations("calls");
  const outgoing = call.startedBy === currentUserId;
  const missed = !call.answeredAt;
  const label =
    call.conversationType === "group"
      ? t("groupCall")
      : missed && !outgoing
        ? t("missedCall")
        : outgoing
          ? t("outgoingCall")
          : t("incomingCall");
  const statusText = missed
    ? t("callNotAnswered")
    : call.endedAt
      ? formatDuration(call.startedAt, call.endedAt)
      : t("callEnded");

  const Icon = missed ? PhoneMissed : outgoing ? PhoneOutgoing : PhoneIncoming;
  const formattedDate = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(call.startedAt));

  return (
    <li className="flex items-center gap-3 py-3">
      <span className="bg-secondary text-secondary-foreground grid size-9 shrink-0 place-items-center rounded-full">
        <Icon className="size-4" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className="text-muted-foreground text-xs">
          {formattedDate}
          {call.conversationType === "group"
            ? ` · ${t("participants", { count: call.participants.length })}`
            : ""}
        </p>
      </div>

      <div className="text-muted-foreground flex shrink-0 items-center gap-2 text-xs">
        {call.mode === "video" ? <Video className="size-4" /> : <Phone className="size-4" />}
        <span>{statusText}</span>
      </div>
    </li>
  );
}
