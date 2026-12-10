import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Conversation, Group, Message, User } from "@khoshgolpo/shared/server";
import type { UserDocument } from "@khoshgolpo/shared/server";
import type { GroupDTO } from "@khoshgolpo/shared";
import { Types } from "mongoose";

import { clearTestDB, startTestDB, stopTestDB } from "@/test/mongo";
import { resetRateLimit } from "@/lib/rate-limit";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));

vi.mock("@/auth", () => ({ auth: authMock }));

import { GET as listGroups, POST as createGroupRoute } from "@/app/api/groups/route";
import { GET as discoverGroupsRoute } from "@/app/api/groups/discover/route";
import {
  DELETE as deleteGroupRoute,
  GET as getGroupRoute,
  PATCH as updateGroupRoute,
} from "@/app/api/groups/[id]/route";
import { POST as addMemberRoute } from "@/app/api/groups/[id]/members/route";
import {
  DELETE as removeMemberRoute,
  PATCH as updateRoleRoute,
} from "@/app/api/groups/[id]/members/[userId]/route";
import { POST as transferRoute } from "@/app/api/groups/[id]/transfer/route";
import { POST as leaveRoute } from "@/app/api/groups/[id]/leave/route";
import { POST as joinPublicRoute } from "@/app/api/groups/[id]/join/route";
import { POST as createInviteRoute } from "@/app/api/groups/[id]/invites/route";
import { DELETE as revokeInviteRoute } from "@/app/api/groups/[id]/invites/[inviteId]/route";
import {
  GET as previewInviteRoute,
  POST as joinInviteRoute,
} from "@/app/api/invites/[token]/route";
import { GET as listConversations } from "@/app/api/conversations/route";

beforeAll(async () => {
  await startTestDB();
  await Promise.all([User.init(), Conversation.init(), Message.init(), Group.init()]);
});
afterAll(stopTestDB);
beforeEach(async () => {
  resetRateLimit();
  authMock.mockReset();
  await clearTestDB();
});

function authenticate(user: UserDocument): void {
  authMock.mockResolvedValue({
    user: { id: user._id.toString(), displayName: user.displayName, isGuest: user.isGuest },
  });
}

async function makeUser(name: string, isGuest = false): Promise<UserDocument> {
  return User.create({
    displayName: name,
    email: `${name.replace(/\s+/g, "-").toLowerCase()}-${Date.now()}@example.com`,
    isGuest,
  });
}

function jsonRequest(url: string, body?: unknown, method?: string): Request {
  return new Request(url, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.21" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function groupParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

function memberParams(id: string, userId: string) {
  return { params: Promise.resolve({ id, userId }) };
}

function inviteParams(id: string, inviteId: string) {
  return { params: Promise.resolve({ id, inviteId }) };
}

function tokenParams(token: string) {
  return { params: Promise.resolve({ token }) };
}

async function createGroup(
  owner: UserDocument,
  overrides: Record<string, unknown> = {},
): Promise<GroupDTO> {
  authenticate(owner);
  const response = await createGroupRoute(
    jsonRequest("http://localhost/api/groups", {
      name: "Test group",
      visibility: "private",
      ...overrides,
    }),
  );
  expect(response.status).toBe(201);
  return ((await response.json()) as { group: GroupDTO }).group;
}

async function addMember(actor: UserDocument, groupId: string, userId: string): Promise<Response> {
  authenticate(actor);
  return addMemberRoute(
    jsonRequest(`http://localhost/api/groups/${groupId}/members`, { userId }),
    groupParams(groupId),
  );
}

async function createInvite(
  actor: UserDocument,
  groupId: string,
  expiresInHours: number | null = null,
) {
  authenticate(actor);
  const response = await createInviteRoute(
    jsonRequest(`http://localhost/api/groups/${groupId}/invites`, { expiresInHours }),
    groupParams(groupId),
  );
  expect(response.status).toBe(201);
  return (await response.json()) as {
    invite: { id: string; token: string; active: boolean };
  };
}

describe("group API routes", () => {
  it("creates a group conversation and lists it for the owner", async () => {
    const owner = await makeUser("Owner");
    const group = await createGroup(owner, {
      name: "Weekend football",
      description: "Saturday at the park",
      visibility: "public",
    });

    expect(group.name).toBe("Weekend football");
    expect(group.myRole).toBe("owner");
    expect(group.memberCount).toBe(1);
    expect(group.conversationId).toBeTruthy();

    const conversation = await Conversation.findById(group.conversationId).lean();
    expect(conversation?.type).toBe("group");
    expect(conversation?.groupId?.toString()).toBe(group.id);

    const groups = await listGroups();
    const groupsBody = (await groups.json()) as { groups: GroupDTO[] };
    expect(groupsBody.groups).toHaveLength(1);

    const conversations = await listConversations();
    const body = (await conversations.json()) as {
      conversations: { id: string; type: string; group?: { name: string; memberCount: number } }[];
    };
    expect(body.conversations).toHaveLength(1);
    expect(body.conversations[0]?.type).toBe("group");
    expect(body.conversations[0]?.group?.name).toBe("Weekend football");
    expect(body.conversations[0]?.group?.memberCount).toBe(1);
  });

  it("blocks guests from creating groups", async () => {
    const guest = await makeUser("Guest-3001", true);
    authenticate(guest);

    const response = await createGroupRoute(
      jsonRequest("http://localhost/api/groups", { name: "Guest group" }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "GUEST_FORBIDDEN" });
  });

  it("enforces owner and admin role hierarchy", async () => {
    const owner = await makeUser("Owner");
    const adminA = await makeUser("Admin A");
    const adminB = await makeUser("Admin B");
    const member = await makeUser("Member");
    const outsider = await makeUser("Outsider");
    const group = await createGroup(owner);

    expect((await addMember(owner, group.id, adminA._id.toString())).status).toBe(201);
    expect((await addMember(owner, group.id, adminB._id.toString())).status).toBe(201);
    expect((await addMember(owner, group.id, member._id.toString())).status).toBe(201);

    authenticate(owner);
    for (const user of [adminA, adminB]) {
      const response = await updateRoleRoute(
        jsonRequest(`http://localhost/api/groups/${group.id}/members/${user._id}`, {
          role: "admin",
        }),
        memberParams(group.id, user._id.toString()),
      );
      expect(response.status).toBe(200);
    }

    authenticate(member);
    const memberAdd = await addMemberRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/members`, {
        userId: outsider._id.toString(),
      }),
      groupParams(group.id),
    );
    expect(memberAdd.status).toBe(403);

    authenticate(adminA);
    const removeAdmin = await removeMemberRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/members/${adminB._id}`),
      memberParams(group.id, adminB._id.toString()),
    );
    expect(removeAdmin.status).toBe(403);

    const removeMember = await removeMemberRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/members/${member._id}`),
      memberParams(group.id, member._id.toString()),
    );
    expect(removeMember.status).toBe(200);
    const removedBody = (await removeMember.json()) as { group: GroupDTO };
    expect(removedBody.group.memberCount).toBe(3);

    authenticate(adminA);
    const updateSettings = await updateGroupRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}`, { name: "Renamed" }, "PATCH"),
      groupParams(group.id),
    );
    expect(updateSettings.status).toBe(403);

    authenticate(owner);
    const removeAdminAsOwner = await removeMemberRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/members/${adminB._id}`),
      memberParams(group.id, adminB._id.toString()),
    );
    expect(removeAdminAsOwner.status).toBe(200);

    const conversation = await Conversation.findById(group.conversationId).lean();
    expect(conversation?.members.map((entry) => entry.userId.toString()).sort()).toEqual(
      [owner._id.toString(), adminA._id.toString()].sort(),
    );
  });

  it("enforces the 100 member limit on additions and joins", async () => {
    const owner = await makeUser("Owner");
    const group = await createGroup(owner, { visibility: "public" });

    const others = await Promise.all(
      Array.from({ length: 99 }, (_, index) => makeUser(`Bulk ${index}`)),
    );
    await Group.updateOne(
      { _id: group.id },
      {
        $push: {
          memberships: {
            $each: others.map((user) => ({ userId: user._id, role: "member" })),
          },
        },
      },
    );

    const newcomer = await makeUser("Newcomer");
    const addResponse = await addMember(owner, group.id, newcomer._id.toString());
    expect(addResponse.status).toBe(409);
    expect(await addResponse.json()).toEqual({ error: "GROUP_FULL" });

    authenticate(newcomer);
    const joinResponse = await joinPublicRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/join`),
      groupParams(group.id),
    );
    expect(joinResponse.status).toBe(409);
  });

  it("discovers public groups and lets members and guests join them", async () => {
    const owner = await makeUser("Owner");
    const publicGroup = await createGroup(owner, {
      name: "Public hangout",
      visibility: "public",
    });
    const privateGroup = await createGroup(owner, {
      name: "Private hangout",
      visibility: "private",
    });

    const outsider = await makeUser("Outsider");
    authenticate(outsider);
    const discovered = await discoverGroupsRoute(
      jsonRequest("http://localhost/api/groups/discover?q=hangout"),
    );
    const discoveredBody = (await discovered.json()) as {
      groups: { id: string; isMember: boolean }[];
    };
    expect(discoveredBody.groups.map((entry) => entry.id)).toEqual([publicGroup.id]);
    expect(discoveredBody.groups[0]?.isMember).toBe(false);

    const joinPublic = await joinPublicRoute(
      jsonRequest(`http://localhost/api/groups/${publicGroup.id}/join`),
      groupParams(publicGroup.id),
    );
    expect(joinPublic.status).toBe(200);
    const joinedBody = (await joinPublic.json()) as { group: GroupDTO };
    expect(joinedBody.group.myRole).toBe("member");

    const joinPrivate = await joinPublicRoute(
      jsonRequest(`http://localhost/api/groups/${privateGroup.id}/join`),
      groupParams(privateGroup.id),
    );
    expect(joinPrivate.status).toBe(403);
    expect(await joinPrivate.json()).toEqual({ error: "NOT_PUBLIC" });

    const guest = await makeUser("Guest-4001", true);
    authenticate(guest);
    const guestJoin = await joinPublicRoute(
      jsonRequest(`http://localhost/api/groups/${publicGroup.id}/join`),
      groupParams(publicGroup.id),
    );
    expect(guestJoin.status).toBe(200);
  });

  it("previews, joins, expires, and revokes invite links", async () => {
    const owner = await makeUser("Owner");
    const invitee = await makeUser("Invitee");
    const lateJoiner = await makeUser("Late Joiner");
    const guest = await makeUser("Guest-5001", true);
    const group = await createGroup(owner);

    const created = await createInvite(owner, group.id);
    expect(created.invite.active).toBe(true);

    authenticate(invitee);
    const preview = await previewInviteRoute(
      jsonRequest(`http://localhost/api/invites/${created.invite.token}`),
      tokenParams(created.invite.token),
    );
    const previewBody = (await preview.json()) as {
      preview: { status: string; group: { name: string }; guestAllowed: boolean };
    };
    expect(previewBody.preview.status).toBe("active");
    expect(previewBody.preview.group.name).toBe("Test group");
    expect(previewBody.preview.guestAllowed).toBe(false);

    const join = await joinInviteRoute(
      jsonRequest(`http://localhost/api/invites/${created.invite.token}`, {}),
      tokenParams(created.invite.token),
    );
    expect(join.status).toBe(200);
    const joined = (await join.json()) as { group: GroupDTO };
    expect(joined.group.memberCount).toBe(2);

    const repeated = await joinInviteRoute(
      jsonRequest(`http://localhost/api/invites/${created.invite.token}`, {}),
      tokenParams(created.invite.token),
    );
    expect(repeated.status).toBe(200);

    authenticate(guest);
    const guestJoin = await joinInviteRoute(
      jsonRequest(`http://localhost/api/invites/${created.invite.token}`, {}),
      tokenParams(created.invite.token),
    );
    expect(guestJoin.status).toBe(403);
    expect(await guestJoin.json()).toEqual({ error: "GUEST_FORBIDDEN" });

    const expiring = await createInvite(owner, group.id, 1);
    await Group.updateOne(
      { _id: group.id, "inviteLinks._id": new Types.ObjectId(expiring.invite.id) },
      { $set: { "inviteLinks.$.expiresAt": new Date(Date.now() - 1000) } },
    );

    const expiredPreview = await previewInviteRoute(
      jsonRequest(`http://localhost/api/invites/${expiring.invite.token}`),
      tokenParams(expiring.invite.token),
    );
    expect(((await expiredPreview.json()) as { preview: { status: string } }).preview.status).toBe(
      "expired",
    );

    authenticate(lateJoiner);
    const expiredJoin = await joinInviteRoute(
      jsonRequest(`http://localhost/api/invites/${expiring.invite.token}`, {}),
      tokenParams(expiring.invite.token),
    );
    expect(expiredJoin.status).toBe(410);
    expect(await expiredJoin.json()).toEqual({ error: "INVITE_EXPIRED" });

    const revocable = await createInvite(owner, group.id);
    authenticate(owner);
    const revoked = await revokeInviteRoute(
      jsonRequest(
        `http://localhost/api/groups/${group.id}/invites/${revocable.invite.id}`,
        undefined,
        "DELETE",
      ),
      inviteParams(group.id, revocable.invite.id),
    );
    expect(revoked.status).toBe(200);

    authenticate(lateJoiner);
    const revokedJoin = await joinInviteRoute(
      jsonRequest(`http://localhost/api/invites/${revocable.invite.token}`, {}),
      tokenParams(revocable.invite.token),
    );
    expect(revokedJoin.status).toBe(410);
    expect(await revokedJoin.json()).toEqual({ error: "INVITE_REVOKED" });
  });

  it("transfers ownership, protects leaving, and deletes an abandoned group", async () => {
    const owner = await makeUser("Owner");
    const member = await makeUser("Member");
    const group = await createGroup(owner);
    await addMember(owner, group.id, member._id.toString());

    authenticate(owner);
    const ownerLeave = await leaveRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/leave`, {}),
      groupParams(group.id),
    );
    expect(ownerLeave.status).toBe(409);
    expect(await ownerLeave.json()).toEqual({ error: "OWNER_MUST_TRANSFER" });

    const transfer = await transferRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/transfer`, {
        userId: member._id.toString(),
      }),
      groupParams(group.id),
    );
    expect(transfer.status).toBe(200);
    const transferBody = (await transfer.json()) as { group: GroupDTO };
    expect(transferBody.group.myRole).toBe("admin");
    expect(
      transferBody.group.members.find((entry) => entry.id === member._id.toString())?.role,
    ).toBe("owner");

    const oldOwnerLeave = await leaveRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/leave`, {}),
      groupParams(group.id),
    );
    expect(oldOwnerLeave.status).toBe(200);

    await Message.create({
      conversationId: group.conversationId,
      senderId: member._id,
      type: "text",
      text: "last message",
      readBy: [member._id],
    });

    authenticate(member);
    const finalLeave = await leaveRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}/leave`, {}),
      groupParams(group.id),
    );
    expect(finalLeave.status).toBe(200);
    expect(await finalLeave.json()).toEqual({ deleted: true });

    expect(await Group.findById(group.id)).toBeNull();
    expect(await Conversation.findById(group.conversationId)).toBeNull();
    expect(await Message.countDocuments({ conversationId: group.conversationId })).toBe(0);
  });

  it("lets only the owner delete a group and blocks invalid invite tokens", async () => {
    const owner = await makeUser("Owner");
    const member = await makeUser("Member");
    const group = await createGroup(owner);
    await addMember(owner, group.id, member._id.toString());

    authenticate(member);
    const forbidden = await deleteGroupRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}`, undefined, "DELETE"),
      groupParams(group.id),
    );
    expect(forbidden.status).toBe(403);

    authenticate(owner);
    const deleted = await deleteGroupRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}`, undefined, "DELETE"),
      groupParams(group.id),
    );
    expect(deleted.status).toBe(200);
    expect(await Group.findById(group.id)).toBeNull();

    const invalid = await previewInviteRoute(
      jsonRequest("http://localhost/api/invites/not-a-token"),
      tokenParams("not-a-token"),
    );
    expect(invalid.status).toBe(404);

    const details = await getGroupRoute(
      jsonRequest(`http://localhost/api/groups/${group.id}`),
      groupParams(group.id),
    );
    expect(details.status).toBe(404);
  });
});
