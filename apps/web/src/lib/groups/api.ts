import type {
  CreateGroupInput,
  CreateInviteInput,
  DiscoverableGroupDTO,
  GroupDTO,
  GroupInviteDTO,
  GroupRole,
  InvitePreviewDTO,
  UpdateGroupInput,
} from "@khoshgolpo/shared";

export class GroupApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = "GroupApiError";
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "content-type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let code = "INTERNAL";
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) code = body.error;
    } catch {
      // Keep the generic code when the response is not JSON.
    }
    throw new GroupApiError(code, response.status);
  }

  return (await response.json()) as T;
}

export function fetchGroups(): Promise<{ groups: GroupDTO[] }> {
  return request("/api/groups");
}

export function createGroup(input: CreateGroupInput): Promise<{ group: GroupDTO }> {
  return request("/api/groups", { method: "POST", body: JSON.stringify(input) });
}

export function discoverGroups(query: string): Promise<{ groups: DiscoverableGroupDTO[] }> {
  const params = new URLSearchParams({ q: query, limit: "20" });
  return request(`/api/groups/discover?${params.toString()}`);
}

export function fetchGroup(groupId: string): Promise<{ group: GroupDTO }> {
  return request(`/api/groups/${groupId}`);
}

export function updateGroup(
  groupId: string,
  input: UpdateGroupInput,
): Promise<{ group: GroupDTO }> {
  return request(`/api/groups/${groupId}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteGroup(groupId: string): Promise<{ deleted: true }> {
  return request(`/api/groups/${groupId}`, { method: "DELETE" });
}

export function joinPublicGroup(groupId: string): Promise<{ group: GroupDTO }> {
  return request(`/api/groups/${groupId}/join`, { method: "POST" });
}

export function leaveGroup(groupId: string): Promise<{ deleted: boolean }> {
  return request(`/api/groups/${groupId}/leave`, { method: "POST" });
}

export function addGroupMember(groupId: string, userId: string): Promise<{ group: GroupDTO }> {
  return request(`/api/groups/${groupId}/members`, {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export function removeGroupMember(groupId: string, userId: string): Promise<{ group: GroupDTO }> {
  return request(`/api/groups/${groupId}/members/${userId}`, { method: "DELETE" });
}

export function updateGroupMemberRole(
  groupId: string,
  userId: string,
  role: Exclude<GroupRole, "owner">,
): Promise<{ group: GroupDTO }> {
  return request(`/api/groups/${groupId}/members/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}

export function transferGroupOwnership(
  groupId: string,
  userId: string,
): Promise<{ group: GroupDTO }> {
  return request(`/api/groups/${groupId}/transfer`, {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export function createInvite(
  groupId: string,
  input: CreateInviteInput,
): Promise<{ invite: GroupInviteDTO }> {
  return request(`/api/groups/${groupId}/invites`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function revokeInvite(groupId: string, inviteId: string): Promise<{ group: GroupDTO }> {
  return request(`/api/groups/${groupId}/invites/${inviteId}`, { method: "DELETE" });
}

export function previewInvite(token: string): Promise<{ preview: InvitePreviewDTO }> {
  return request(`/api/invites/${token}`);
}

export function joinViaInvite(token: string): Promise<{ group: GroupDTO }> {
  return request(`/api/invites/${token}`, { method: "POST" });
}
