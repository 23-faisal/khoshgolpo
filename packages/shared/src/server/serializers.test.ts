import { describe, expect, it } from "vitest";

import { serializeCall, serializeConversation } from "./serializers";

function ref(id: string) {
  return { toString: () => id };
}

const conversationId = "64b7f9c2a1b2c3d4e5f60718";
const aliceId = "64b7f9c2a1b2c3d4e5f60719";
const bobId = "64b7f9c2a1b2c3d4e5f6071a";

describe("serializeCall", () => {
  it("includes the conversation context for group calls", () => {
    const call = serializeCall({
      _id: ref("call-1"),
      conversationId: ref(conversationId),
      conversationType: "group",
      conversationName: "Design team",
      roomName: "call-room",
      startedBy: ref(aliceId),
      startedByName: "Alice",
      mode: "video",
      status: "ringing",
      participants: [
        { userId: ref(aliceId), displayName: "Alice", joinedAt: new Date("2026-01-01T10:00:00Z") },
      ],
      startedAt: new Date("2026-01-01T09:59:00Z"),
    });

    expect(call).toMatchObject({
      id: "call-1",
      conversationId,
      conversationType: "group",
      conversationName: "Design team",
      mode: "video",
      startedByName: "Alice",
    });
    expect(call.participants[0]?.joinedAt).toBe("2026-01-01T10:00:00.000Z");
  });

  it("defaults missing conversation context to a direct call", () => {
    const call = serializeCall({
      _id: ref("call-2"),
      conversationId: ref(conversationId),
      startedBy: ref(aliceId),
    });

    expect(call.conversationType).toBe("direct");
    expect(call.conversationName).toBe("");
    expect(call.mode).toBe("audio");
    expect(call.status).toBe("ringing");
  });
});

describe("serializeConversation", () => {
  it("exposes the requesting user's group role for call moderation", () => {
    const conversation = serializeConversation(
      {
        _id: ref(conversationId),
        type: "group",
        members: [
          { userId: ref(aliceId), role: "owner" },
          { userId: ref(bobId), role: "member" },
        ],
        groupId: {
          _id: ref("group-1"),
          name: "Design team",
          description: "",
          visibility: "public",
          ownerId: ref(aliceId),
          memberships: [
            { userId: ref(aliceId), role: "owner" },
            { userId: ref(bobId), role: "member" },
          ],
          conversationId: ref(conversationId),
        },
      },
      new Map(),
      0,
      bobId,
    );

    expect(conversation.group).toMatchObject({
      id: "group-1",
      name: "Design team",
      memberCount: 2,
      myRole: "member",
    });
  });

  it("falls back to member when the role is missing", () => {
    const conversation = serializeConversation(
      {
        _id: ref(conversationId),
        type: "group",
        members: [{ userId: ref(bobId) }],
        groupId: {
          _id: ref("group-1"),
          name: "Design team",
          memberships: [{ userId: ref(bobId) }],
        },
      },
      new Map(),
      0,
      bobId,
    );

    expect(conversation.group?.myRole).toBe("member");
  });
});
