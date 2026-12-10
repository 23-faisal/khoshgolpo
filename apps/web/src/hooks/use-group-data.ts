"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import type {
  CreateGroupInput,
  CreateInviteInput,
  GroupRole,
  UpdateGroupInput,
} from "@khoshgolpo/shared";

import { chatKeys } from "@/lib/chat/cache";
import {
  addGroupMember,
  createGroup,
  createInvite,
  deleteGroup,
  discoverGroups,
  fetchGroup,
  fetchGroups,
  joinPublicGroup,
  joinViaInvite,
  leaveGroup,
  previewInvite,
  removeGroupMember,
  revokeInvite,
  transferGroupOwnership,
  updateGroup,
  updateGroupMemberRole,
} from "@/lib/groups/api";

export const groupKeys = {
  groups: ["groups"] as const,
  discover: (query: string) => ["group-discover", query] as const,
  detail: (groupId: string) => ["group", groupId] as const,
  invite: (token: string) => ["invite", token] as const,
};

function invalidateGroupData(queryClient: QueryClient, groupId?: string): void {
  void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
  void queryClient.invalidateQueries({ queryKey: groupKeys.groups });
  if (groupId) {
    void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
  }
}

export function useGroupsQuery() {
  return useQuery({
    queryKey: groupKeys.groups,
    queryFn: fetchGroups,
  });
}

export function useGroupQuery(groupId: string | null) {
  return useQuery({
    queryKey: groupKeys.detail(groupId ?? "none"),
    queryFn: () => fetchGroup(groupId as string),
    enabled: Boolean(groupId),
  });
}

export function useDiscoverGroupsQuery(query: string) {
  return useQuery({
    queryKey: groupKeys.discover(query),
    queryFn: () => discoverGroups(query),
    enabled: true,
    staleTime: 10_000,
  });
}

export function useCreateGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateGroupInput) => createGroup(input),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(group.id), { group });
      invalidateGroupData(queryClient, group.id);
    },
  });
}

export function useUpdateGroupMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateGroupInput) => updateGroup(groupId, input),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(groupId), { group });
      invalidateGroupData(queryClient, groupId);
    },
  });
}

export function useDeleteGroupMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => deleteGroup(groupId),
    onSuccess: () => invalidateGroupData(queryClient, groupId),
  });
}

export function useJoinPublicGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => joinPublicGroup(groupId),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(group.id), { group });
      invalidateGroupData(queryClient, group.id);
    },
  });
}

export function useLeaveGroupMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => leaveGroup(groupId),
    onSuccess: () => invalidateGroupData(queryClient, groupId),
  });
}

export function useAddGroupMemberMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => addGroupMember(groupId, userId),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(groupId), { group });
      invalidateGroupData(queryClient, groupId);
    },
  });
}

export function useRemoveGroupMemberMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => removeGroupMember(groupId, userId),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(groupId), { group });
      invalidateGroupData(queryClient, groupId);
    },
  });
}

export function useUpdateGroupMemberRoleMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Exclude<GroupRole, "owner"> }) =>
      updateGroupMemberRole(groupId, userId, role),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(groupId), { group });
      invalidateGroupData(queryClient, groupId);
    },
  });
}

export function useTransferOwnershipMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => transferGroupOwnership(groupId, userId),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(groupId), { group });
      invalidateGroupData(queryClient, groupId);
    },
  });
}

export function useCreateInviteMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateInviteInput) => createInvite(groupId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
    },
  });
}

export function useRevokeInviteMutation(groupId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (inviteId: string) => revokeInvite(groupId, inviteId),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(groupId), { group });
    },
  });
}

export function useInvitePreviewQuery(token: string) {
  return useQuery({
    queryKey: groupKeys.invite(token),
    queryFn: () => previewInvite(token),
    retry: false,
  });
}

export function useJoinViaInviteMutation(token: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => joinViaInvite(token),
    onSuccess: ({ group }) => {
      queryClient.setQueryData(groupKeys.detail(group.id), { group });
      invalidateGroupData(queryClient, group.id);
    },
  });
}
