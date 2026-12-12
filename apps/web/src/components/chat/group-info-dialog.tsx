"use client";

import type { GroupDTO, GroupVisibility } from "@khoshgolpo/shared";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { DialogShell } from "@/components/chat/dialog-shell";
import { QueryError } from "@/components/query-error";
import { GroupInvitesPanel } from "@/components/chat/group-invites-panel";
import { GroupMembersPanel } from "@/components/chat/group-members-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useDeleteGroupMutation,
  useGroupQuery,
  useLeaveGroupMutation,
  useUpdateGroupMutation,
} from "@/hooks/use-group-data";

export function GroupInfoDialog({
  groupId,
  open,
  onClose,
  currentUserId,
  onLeft,
}: {
  groupId: string;
  open: boolean;
  onClose: () => void;
  currentUserId: string;
  onLeft: () => void;
}) {
  const t = useTranslations("chat");
  const query = useGroupQuery(groupId);
  const group = query.data?.group;

  const leaveMutation = useLeaveGroupMutation(groupId);
  const deleteMutation = useDeleteGroupMutation(groupId);

  const [error, setError] = useState<string | null>(null);

  function handleLeave() {
    if (!window.confirm(t("leaveGroupConfirm"))) return;
    setError(null);
    leaveMutation.mutate(undefined, {
      onSuccess: () => onLeft(),
      onError: () => setError(t("groupActionFailed")),
    });
  }

  function handleDelete() {
    if (!window.confirm(t("deleteGroupConfirm"))) return;
    setError(null);
    deleteMutation.mutate(undefined, {
      onSuccess: () => onLeft(),
      onError: () => setError(t("groupActionFailed")),
    });
  }

  const isOwner = group?.myRole === "owner";
  const canManage = isOwner || group?.myRole === "admin";

  return (
    <DialogShell open={open} onClose={onClose} title={t("groupInfo")}>
      {query.isLoading || !group ? (
        query.isError ? (
          <QueryError onRetry={() => void query.refetch()} />
        ) : (
          <div className="text-muted-foreground flex justify-center py-10">
            <Loader2 className="size-5 animate-spin" />
          </div>
        )
      ) : (
        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold">{group.name}</h3>
              <span className="bg-secondary text-secondary-foreground rounded-full px-2 py-0.5 text-[11px]">
                {group.visibility === "public" ? t("publicGroup") : t("privateGroup")}
              </span>
            </div>
            <p className="text-muted-foreground mt-1 text-sm">
              {group.description || t("groupDescriptionEmpty")}
            </p>
            <p className="text-muted-foreground text-xs">
              {t("memberCount", { count: group.memberCount })}
            </p>
          </div>

          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}

          <GroupMembersPanel group={group} currentUserId={currentUserId} />

          {canManage ? (
            <section className="space-y-2">
              <h4 className="text-sm font-semibold">{t("groupInvites")}</h4>
              <GroupInvitesPanel group={group} />
            </section>
          ) : null}

          {isOwner ? (
            <section className="space-y-3">
              <h4 className="text-sm font-semibold">{t("groupSettings")}</h4>
              <GroupSettingsForm key={group.id} group={group} />
            </section>
          ) : null}

          <section className="flex flex-wrap items-center gap-2 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={handleLeave}
              disabled={leaveMutation.isPending || (isOwner && group.memberCount > 1)}
              title={isOwner && group.memberCount > 1 ? t("ownerMustTransfer") : undefined}
            >
              {leaveMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {t("leaveGroup")}
            </Button>

            {isOwner ? (
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                {t("deleteGroup")}
              </Button>
            ) : null}
          </section>
        </div>
      )}
    </DialogShell>
  );
}

function GroupSettingsForm({ group }: { group: GroupDTO }) {
  const t = useTranslations("chat");
  const updateMutation = useUpdateGroupMutation(group.id);
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description);
  const [visibility, setVisibility] = useState<GroupVisibility>(group.visibility);
  const [error, setError] = useState<string | null>(null);

  function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    updateMutation.mutate(
      { name: name.trim(), description: description.trim(), visibility },
      { onError: () => setError(t("groupActionFailed")) },
    );
  }

  return (
    <form onSubmit={saveSettings} className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="group-info-name">{t("groupName")}</Label>
        <Input
          id="group-info-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          required
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="group-info-description">{t("groupDescription")}</Label>
        <textarea
          id="group-info-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={200}
          rows={3}
          className="border-input bg-background w-full rounded-md border px-3 py-2 text-sm outline-none"
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="group-info-visibility">{t("groupVisibility")}</Label>
        <select
          id="group-info-visibility"
          value={visibility}
          onChange={(event) => setVisibility(event.target.value as GroupVisibility)}
          className="border-input bg-background w-full rounded-md border px-2 py-2 text-sm"
        >
          <option value="public">{t("publicGroup")}</option>
          <option value="private">{t("privateGroup")}</option>
        </select>
      </div>

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={updateMutation.isPending}>
        {updateMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
        {t("saveChanges")}
      </Button>
    </form>
  );
}
