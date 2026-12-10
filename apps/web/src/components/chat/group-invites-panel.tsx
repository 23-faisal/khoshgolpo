"use client";

import type { GroupDTO } from "@khoshgolpo/shared";
import { Copy, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useCreateInviteMutation, useRevokeInviteMutation } from "@/hooks/use-group-data";

export function GroupInvitesPanel({ group }: { group: GroupDTO }) {
  const t = useTranslations("chat");
  const locale = useLocale();
  const createMutation = useCreateInviteMutation(group.id);
  const revokeMutation = useRevokeInviteMutation(group.id);
  const [expiry, setExpiry] = useState<"never" | "day" | "week" | "month">("week");
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const invites = group.inviteLinks ?? [];

  function expiryHours(): number | null {
    if (expiry === "day") return 24;
    if (expiry === "week") return 24 * 7;
    if (expiry === "month") return 24 * 30;
    return null;
  }

  function inviteUrl(token: string): string {
    return `${window.location.origin}/${locale}/join/${token}`;
  }

  function create() {
    setError(null);
    createMutation.mutate(
      { expiresInHours: expiryHours() },
      { onError: () => setError(t("groupActionFailed")) },
    );
  }

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(inviteUrl(token));
      setCopiedToken(token);
      window.setTimeout(() => setCopiedToken(null), 2_000);
    } catch {
      setError(t("copyInviteFailed"));
    }
  }

  function revoke(inviteId: string) {
    setError(null);
    revokeMutation.mutate(inviteId, { onError: () => setError(t("groupActionFailed")) });
  }

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground text-xs">{t("inviteExpiry")}</span>
          <select
            value={expiry}
            onChange={(event) => setExpiry(event.target.value as typeof expiry)}
            className="border-input bg-background rounded-md border px-2 py-1.5 text-sm"
          >
            <option value="never">{t("inviteNever")}</option>
            <option value="day">{t("inviteDay")}</option>
            <option value="week">{t("inviteWeek")}</option>
            <option value="month">{t("inviteMonth")}</option>
          </select>
        </label>

        <Button type="button" onClick={create} disabled={createMutation.isPending}>
          {createMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          {t("createInvite")}
        </Button>
      </div>

      {invites.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("inviteListEmpty")}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {invites.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center gap-2 px-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-xs">{inviteUrl(invite.token)}</p>
                <p className="text-muted-foreground text-[11px]">
                  {invite.revokedAt
                    ? t("inviteRevoked")
                    : invite.active
                      ? invite.expiresAt
                        ? `${t("inviteActive")} · ${new Date(invite.expiresAt).toLocaleDateString(locale)}`
                        : t("inviteNever")
                      : t("inviteExpired")}
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void copy(invite.token)}
                disabled={!invite.active}
              >
                <Copy className="size-3.5" />
                {copiedToken === invite.token ? t("inviteCopied") : t("copyInvite")}
              </Button>

              {invite.active ? (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive size-8"
                  aria-label={t("revokeInvite")}
                  onClick={() => revoke(invite.id)}
                  disabled={revokeMutation.isPending}
                >
                  <Trash2 className="size-4" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
