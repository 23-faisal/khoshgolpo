"use client";

import type { GroupDTO, GroupMemberDTO } from "@khoshgolpo/shared";
import { Loader2, Search, UserMinus, UserPlus } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { UserAvatar } from "@/components/chat/user-avatar";
import { Button } from "@/components/ui/button";
import {
  useAddGroupMemberMutation,
  useRemoveGroupMemberMutation,
  useTransferOwnershipMutation,
  useUpdateGroupMemberRoleMutation,
} from "@/hooks/use-group-data";
import { useUserSearchQuery } from "@/hooks/use-chat-data";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

export function GroupMembersPanel({
  group,
  currentUserId,
}: {
  group: GroupDTO;
  currentUserId: string;
}) {
  const t = useTranslations("chat");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 300);
  const searchQuery = useUserSearchQuery(debounced);
  const addMutation = useAddGroupMemberMutation(group.id);
  const removeMutation = useRemoveGroupMemberMutation(group.id);
  const roleMutation = useUpdateGroupMemberRoleMutation(group.id);
  const transferMutation = useTransferOwnershipMutation(group.id);
  const [error, setError] = useState<string | null>(null);

  function roleLabel(role: GroupMemberDTO["role"]) {
    if (role === "owner") return t("ownerRole");
    if (role === "admin") return t("adminRole");
    return t("memberRole");
  }

  const isOwner = group.myRole === "owner";
  const canManage = isOwner || group.myRole === "admin";
  const memberIds = new Set(group.members.map((member) => member.id));

  function handleError() {
    setError(t("groupActionFailed"));
  }

  function removeMember(member: GroupMemberDTO) {
    if (!window.confirm(t("removeGroupMemberConfirm", { name: member.displayName }))) return;
    setError(null);
    removeMutation.mutate(member.id, { onError: handleError });
  }

  function transfer(member: GroupMemberDTO) {
    if (!window.confirm(t("transferOwnershipConfirm", { name: member.displayName }))) return;
    setError(null);
    transferMutation.mutate(member.id, { onError: handleError });
  }

  function addMember(userId: string) {
    setError(null);
    addMutation.mutate(userId, {
      onSuccess: () => setSearch(""),
      onError: handleError,
    });
  }

  const results = (searchQuery.data?.users ?? []).filter((user) => !memberIds.has(user.id));

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      {canManage ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("addGroupMember")}</p>
          <div className="border-input bg-background focus-within:border-ring flex items-center gap-2 rounded-md border px-2 focus-within:ring-[3px]">
            <Search className="text-muted-foreground size-4 shrink-0" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("groupMemberSearch")}
              aria-label={t("groupMemberSearch")}
              className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
            />
          </div>

          {debounced.trim().length > 0 && results.length > 0 ? (
            <ul className="max-h-40 overflow-y-auto rounded-md border">
              {results.map((user) => (
                <li
                  key={user.id}
                  className="flex items-center gap-2 border-b px-2 py-1.5 last:border-b-0"
                >
                  <UserAvatar name={user.displayName} image={user.image} size={28} />
                  <span className="min-w-0 flex-1 truncate text-sm">{user.displayName}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={addMutation.isPending}
                    onClick={() => addMember(user.id)}
                  >
                    <UserPlus className="size-3.5" />
                    {t("add")}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-sm font-medium">
          {t("groupMembers")} ({group.members.length})
        </p>

        {group.members.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("groupMembersEmpty")}</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {group.members.map((member) => {
              const isSelf = member.id === currentUserId;
              const canRemove =
                canManage &&
                !isSelf &&
                member.role !== "owner" &&
                (isOwner || member.role === "member");

              return (
                <li key={member.id} className="flex items-center gap-2 px-2 py-2">
                  <UserAvatar name={member.displayName} image={member.image} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {member.displayName}
                      {isSelf ? (
                        <span className="text-muted-foreground ms-1 text-xs">({t("you")})</span>
                      ) : null}
                    </p>
                    <p className="text-muted-foreground text-xs">{roleLabel(member.role)}</p>
                  </div>

                  {isOwner && !isSelf && member.role !== "owner" ? (
                    <select
                      value={member.role}
                      onChange={(event) =>
                        roleMutation.mutate({
                          userId: member.id,
                          role: event.target.value as "admin" | "member",
                        })
                      }
                      aria-label={`${member.displayName} role`}
                      className="border-input bg-background rounded-md border px-1.5 py-1 text-xs"
                    >
                      <option value="member">{t("memberRole")}</option>
                      <option value="admin">{t("adminRole")}</option>
                    </select>
                  ) : null}

                  {isOwner && !isSelf && member.role !== "owner" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => transfer(member)}
                      disabled={transferMutation.isPending}
                    >
                      {t("transferOwnership")}
                    </Button>
                  ) : null}

                  {canRemove ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive size-7"
                      aria-label={`${t("removeGroupMember")} ${member.displayName}`}
                      onClick={() => removeMember(member)}
                      disabled={removeMutation.isPending}
                    >
                      <UserMinus className="size-4" />
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {addMutation.isPending ||
      removeMutation.isPending ||
      roleMutation.isPending ||
      transferMutation.isPending ? (
        <div className="text-muted-foreground flex items-center gap-2 text-xs">
          <Loader2 className="size-3.5 animate-spin" />
          {t("connecting")}
        </div>
      ) : null}
    </div>
  );
}
