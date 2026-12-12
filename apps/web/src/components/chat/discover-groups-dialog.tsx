"use client";

import { Loader2, Search } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { DialogShell } from "@/components/chat/dialog-shell";
import { QueryError } from "@/components/query-error";
import { Button } from "@/components/ui/button";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useDiscoverGroupsQuery, useJoinPublicGroupMutation } from "@/hooks/use-group-data";

export function DiscoverGroupsDialog({
  open,
  onClose,
  onJoined,
}: {
  open: boolean;
  onClose: () => void;
  onJoined: (conversationId: string) => void;
}) {
  const t = useTranslations("chat");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 300);
  const query = useDiscoverGroupsQuery(debounced.trim());
  const joinMutation = useJoinPublicGroupMutation();
  const [error, setError] = useState<string | null>(null);

  function close() {
    setSearch("");
    setError(null);
    onClose();
  }

  function join(groupId: string) {
    setError(null);
    joinMutation.mutate(groupId, {
      onSuccess: ({ group }) => {
        onJoined(group.conversationId);
        setSearch("");
      },
      onError: () => setError(t("groupActionFailed")),
    });
  }

  return (
    <DialogShell open={open} onClose={close} title={t("discoverTitle")}>
      <div className="space-y-3">
        <p className="text-muted-foreground text-sm">{t("discoverHint")}</p>

        <div className="border-input bg-background focus-within:border-ring flex items-center gap-2 rounded-md border px-2 focus-within:ring-[3px]">
          <Search className="text-muted-foreground size-4 shrink-0" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchGroupsPlaceholder")}
            aria-label={t("searchGroupsPlaceholder")}
            className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
          />
        </div>

        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}

        {query.isLoading ? (
          <div className="text-muted-foreground flex justify-center py-6">
            <Loader2 className="size-4 animate-spin" />
          </div>
        ) : query.isError ? (
          <QueryError onRetry={() => void query.refetch()} />
        ) : query.data?.groups.length ? (
          <ul className="flex flex-col gap-2">
            {query.data.groups.map((group) => (
              <li key={group.id} className="flex items-center gap-2 rounded-md border px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{group.name}</p>
                  {group.description ? (
                    <p className="text-muted-foreground line-clamp-1 text-xs">
                      {group.description}
                    </p>
                  ) : null}
                  <p className="text-muted-foreground text-[11px]">
                    {t("memberCount", { count: group.memberCount })}
                  </p>
                </div>

                {group.isMember ? (
                  <span className="bg-secondary text-secondary-foreground shrink-0 rounded-full px-2 py-0.5 text-[11px]">
                    {t("joinedGroup")}
                  </span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={joinMutation.isPending}
                    onClick={() => join(group.id)}
                  >
                    {joinMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                    {joinMutation.isPending ? t("joiningGroup") : t("joinGroup")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground py-6 text-center text-sm">{t("noGroupsFound")}</p>
        )}
      </div>
    </DialogShell>
  );
}
