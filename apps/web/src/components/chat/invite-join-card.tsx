"use client";

import type { InvitePreviewDTO } from "@khoshgolpo/shared";
import { Loader2, Users } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useJoinViaInviteMutation } from "@/hooks/use-group-data";
import { Link, useRouter } from "@/i18n/navigation";
import { GroupApiError } from "@/lib/groups/api";

export function InviteJoinCard({
  token,
  preview,
  isGuest,
}: {
  token: string;
  preview: InvitePreviewDTO;
  isGuest: boolean;
}) {
  const t = useTranslations("invite");
  const tc = useTranslations("chat");
  const router = useRouter();
  const joinMutation = useJoinViaInviteMutation(token);
  const [error, setError] = useState<string | null>(null);

  const group = preview.group;
  const conversationId = group?.conversationId;

  function openGroup() {
    router.push(conversationId ? `/chat?conversation=${conversationId}` : "/chat");
  }

  function join() {
    setError(null);
    joinMutation.mutate(undefined, {
      onSuccess: ({ group: joined }) => {
        router.push(`/chat?conversation=${joined.conversationId}`);
      },
      onError: (mutationError) => {
        if (mutationError instanceof GroupApiError && mutationError.code === "GUEST_FORBIDDEN") {
          setError(t("guestRestricted"));
        } else if (mutationError instanceof GroupApiError && mutationError.code === "GROUP_FULL") {
          setError(tc("groupFull"));
        } else {
          setError(tc("groupActionFailed"));
        }
      },
    });
  }

  function statusMessage(): string | null {
    if (!group) return t("notFound");
    if (preview.isMember) return t("alreadyMember");
    if (preview.status === "expired") return t("expired");
    if (preview.status === "revoked") return t("revoked");
    if (preview.status === "not_found") return t("notFound");
    return null;
  }

  const message = statusMessage();
  const guestBlocked = isGuest && !preview.isMember && !preview.guestAllowed;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-10">
      <Card className="w-full">
        <CardContent className="space-y-4 text-center">
          <span className="bg-secondary text-secondary-foreground mx-auto grid size-14 place-items-center rounded-full">
            <Users className="size-7" />
          </span>

          {group ? (
            <div>
              <h1 className="text-xl font-semibold">{group.name}</h1>
              <p className="text-muted-foreground mt-1 text-sm">
                {t("description", { name: group.name })}
              </p>
              {group.description ? (
                <p className="text-muted-foreground mt-1 text-xs">{group.description}</p>
              ) : null}
              <p className="text-muted-foreground mt-2 text-xs">
                {t("memberCount", { count: group.memberCount })} ·{" "}
                {group.visibility === "public" ? t("publicGroup") : t("privateGroup")}
              </p>
            </div>
          ) : (
            <h1 className="text-xl font-semibold">{t("title")}</h1>
          )}

          {message ? (
            <p role="alert" className="text-muted-foreground text-sm">
              {message}
            </p>
          ) : null}

          {guestBlocked ? (
            <div className="space-y-1">
              <p role="alert" className="text-destructive text-sm">
                {t("guestRestricted")}
              </p>
              <p className="text-muted-foreground text-xs">{t("guestHint")}</p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}

          {preview.isMember ? (
            <Button type="button" className="w-full" onClick={openGroup}>
              {t("open")}
            </Button>
          ) : preview.status === "active" && !guestBlocked ? (
            <Button
              type="button"
              className="w-full"
              onClick={join}
              disabled={joinMutation.isPending}
            >
              {joinMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {joinMutation.isPending ? t("joining") : t("join")}
            </Button>
          ) : null}

          <Button type="button" variant="ghost" className="w-full" asChild>
            <Link href="/chat">{t("back")}</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
