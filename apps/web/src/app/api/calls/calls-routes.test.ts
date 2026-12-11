import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CallLog, Conversation, Group, User, type UserDocument } from "@khoshgolpo/shared/server";
import { Types } from "mongoose";

import { clearTestDB, startTestDB, stopTestDB } from "@/test/mongo";
import { resetRateLimit } from "@/lib/rate-limit";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));

vi.mock("@/auth", () => ({ auth: authMock }));

import { POST as tokenRoute } from "@/app/api/calls/[id]/token/route";
import { GET as historyRoute } from "@/app/api/calls/route";

beforeAll(async () => {
  await startTestDB();
  await Promise.all([User.init(), Conversation.init(), Group.init(), CallLog.init()]);
});
afterAll(stopTestDB);
beforeEach(async () => {
  resetRateLimit();
  authMock.mockReset();
  await clearTestDB();
});

function authenticate(user: UserDocument): void {
  authMock.mockResolvedValue({
    user: {
      id: user._id.toString(),
      displayName: user.displayName,
      isGuest: user.isGuest,
    },
  });
}

async function makeUser(name: string): Promise<UserDocument> {
  return User.create({
    displayName: name,
    email: `${name.replace(/\s+/g, "-").toLowerCase()}-${Date.now()}@example.com`,
    isGuest: false,
  });
}

async function makeConversation(a: UserDocument, b: UserDocument) {
  return Conversation.create({
    type: "direct",
    directKey: [a._id.toString(), b._id.toString()].sort().join(":"),
    members: [{ userId: a._id }, { userId: b._id }],
  });
}

async function makeGroupConversation(owner: UserDocument, members: UserDocument[]) {
  const metadata = [owner, ...members].map((user, index) => ({
    userId: user._id,
    role: index === 0 ? ("owner" as const) : ("member" as const),
  }));

  const group = await Group.create({
    name: "Call group",
    visibility: "private",
    ownerId: owner._id,
    memberships: metadata,
  });
  const conversation = await Conversation.create({
    type: "group",
    groupId: group._id,
    members: metadata,
  });

  group.conversationId = conversation._id;
  await group.save();

  return { group, conversation };
}

async function makeCall(
  conversation: { _id: Types.ObjectId },
  starter: UserDocument,
  overrides: Record<string, unknown> = {},
) {
  return CallLog.create({
    conversationId: conversation._id,
    roomName: `call-${new Types.ObjectId().toString()}`,
    startedBy: starter._id,
    startedByName: starter.displayName,
    mode: "video",
    status: "ringing",
    participants: [{ userId: starter._id, displayName: starter.displayName }],
    ...overrides,
  });
}

function postToken(callId: string): Promise<Response> {
  return tokenRoute(new Request(`http://localhost/api/calls/${callId}/token`, { method: "POST" }), {
    params: Promise.resolve({ id: callId }),
  });
}

function getHistory(query: string): Promise<Response> {
  return historyRoute(new Request(`http://localhost/api/calls?${query}`));
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split(".")[1];
  if (!part) throw new Error("token has no payload");
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

describe("call API routes", () => {
  it("requires authentication", async () => {
    authMock.mockResolvedValue(null);

    expect((await postToken(new Types.ObjectId().toString())).status).toBe(401);
    expect((await getHistory("conversationId=64b7f9c2a1b2c3d4e5f60718")).status).toBe(401);
  });

  it("issues a LiveKit token only to conversation members", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const stranger = await makeUser("Stranger");
    const conversation = await makeConversation(alice, bob);
    const call = await makeCall(conversation, alice);

    authenticate(stranger);
    expect((await postToken(call._id.toString())).status).toBe(403);

    authenticate(bob);
    const response = await postToken(call._id.toString());
    expect(response.status).toBe(200);

    const body = (await response.json()) as { token: string; url: string; roomName: string };
    expect(body.url).toBe("wss://test.livekit.cloud");
    expect(body.roomName).toBe(call.roomName);

    const payload = decodeJwtPayload(body.token);
    expect(payload.sub).toBe(bob._id.toString());
    expect(payload.iss).toBe("test-livekit-key");
    expect(payload.video).toMatchObject({ room: call.roomName, roomJoin: true });
  });

  it("rejects ended and unknown calls", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);
    const ended = await makeCall(conversation, alice, {
      status: "ended",
      endedAt: new Date(),
      endReason: "ended",
    });

    authenticate(alice);
    expect((await postToken(ended._id.toString())).status).toBe(409);
    expect((await postToken(new Types.ObjectId().toString())).status).toBe(404);
    expect((await postToken("not-an-object-id")).status).toBe(404);
  });

  it("reports missing LiveKit configuration", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);
    const call = await makeCall(conversation, alice);

    const saved = {
      key: process.env.LIVEKIT_API_KEY,
      secret: process.env.LIVEKIT_API_SECRET,
      url: process.env.LIVEKIT_URL,
      publicUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL,
    };

    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
    delete process.env.LIVEKIT_URL;
    delete process.env.NEXT_PUBLIC_LIVEKIT_URL;

    try {
      authenticate(alice);
      const response = await postToken(call._id.toString());
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "LIVEKIT_NOT_CONFIGURED" });
    } finally {
      process.env.LIVEKIT_API_KEY = saved.key;
      process.env.LIVEKIT_API_SECRET = saved.secret;
      process.env.LIVEKIT_URL = saved.url;
      process.env.NEXT_PUBLIC_LIVEKIT_URL = saved.publicUrl;
    }
  });

  it("lists call history for members only", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const stranger = await makeUser("Stranger");
    const conversation = await makeConversation(alice, bob);

    const first = await makeCall(conversation, alice, {
      status: "ended",
      startedAt: new Date("2026-01-01T10:00:00Z"),
      endedAt: new Date("2026-01-01T10:02:00Z"),
      endReason: "ended",
    });
    const second = await makeCall(conversation, bob, {
      status: "ended",
      startedAt: new Date("2026-01-02T10:00:00Z"),
      endedAt: new Date("2026-01-02T10:01:00Z"),
      endReason: "declined",
    });

    authenticate(bob);
    const response = await getHistory(`conversationId=${conversation._id.toString()}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as { calls: { id: string }[] };
    expect(body.calls.map((call) => call.id)).toEqual([
      second._id.toString(),
      first._id.toString(),
    ]);

    authenticate(stranger);
    expect((await getHistory(`conversationId=${conversation._id.toString()}`)).status).toBe(403);
  });

  it("validates the history query", async () => {
    const alice = await makeUser("Alice");
    authenticate(alice);

    expect((await getHistory("conversationId=nope")).status).toBe(400);
    expect((await getHistory("limit=5")).status).toBe(400);
  });

  it("issues group call tokens with the room participant limit", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const { conversation } = await makeGroupConversation(alice, [bob]);
    const call = await makeCall(conversation, alice, {
      conversationType: "group",
      conversationName: "Call group",
      participants: [{ userId: alice._id, displayName: alice.displayName, joinedAt: new Date() }],
    });

    authenticate(bob);
    const response = await postToken(call._id.toString());
    expect(response.status).toBe(200);

    const body = (await response.json()) as { token: string };
    const payload = decodeJwtPayload(body.token);
    expect(payload.video).toMatchObject({ room: call.roomName, roomJoin: true });
    expect(payload.roomConfig).toMatchObject({ maxParticipants: 10 });
  });

  it("fills a group call up to ten participants", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const { conversation } = await makeGroupConversation(alice, [bob]);
    const call = await makeCall(conversation, alice, {
      conversationType: "group",
      conversationName: "Call group",
      participants: Array.from({ length: 10 }, (_, index) => ({
        userId: new Types.ObjectId(),
        displayName: `Member ${index}`,
        joinedAt: new Date(),
      })),
    });

    authenticate(bob);
    const full = await postToken(call._id.toString());
    expect(full.status).toBe(409);
    expect(await full.json()).toEqual({ error: "CALL_FULL" });

    // A slot opens when someone leaves, and an already-joined member may reconnect.
    await CallLog.updateOne({ _id: call._id }, { $set: { "participants.0.leftAt": new Date() } });
    expect((await postToken(call._id.toString())).status).toBe(200);

    await CallLog.updateOne(
      { _id: call._id },
      {
        $push: {
          participants: {
            userId: bob._id,
            displayName: bob.displayName,
            joinedAt: new Date(),
          },
        },
      },
    );
    expect((await postToken(call._id.toString())).status).toBe(200);
  });

  it("blocks members removed from the call", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const { conversation } = await makeGroupConversation(alice, [bob]);
    const call = await makeCall(conversation, alice, {
      conversationType: "group",
      conversationName: "Call group",
      removedUserIds: [bob._id],
    });

    authenticate(bob);
    const response = await postToken(call._id.toString());
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "REMOVED" });

    authenticate(alice);
    expect((await postToken(call._id.toString())).status).toBe(200);
  });

  it("includes the conversation context in call history", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const { conversation } = await makeGroupConversation(alice, [bob]);
    await makeCall(conversation, alice, {
      conversationType: "group",
      conversationName: "Call group",
      status: "ended",
      endedAt: new Date(),
      endReason: "ended",
    });

    authenticate(bob);
    const response = await getHistory(`conversationId=${conversation._id.toString()}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      calls: { conversationType: string; conversationName: string }[];
    };
    expect(body.calls[0]).toMatchObject({
      conversationType: "group",
      conversationName: "Call group",
    });
  });
});
