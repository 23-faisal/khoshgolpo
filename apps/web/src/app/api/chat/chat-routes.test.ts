import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Conversation, Message, User, verifySocketToken } from "@khoshgolpo/shared/server";
import type { MessageDocument, UserDocument } from "@khoshgolpo/shared/server";
import { Types } from "mongoose";

import { clearTestDB, startTestDB, stopTestDB } from "@/test/mongo";
import { resetRateLimit } from "@/lib/rate-limit";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));

vi.mock("@/auth", () => ({ auth: authMock }));

import { GET as getSocketToken } from "@/app/api/socket-token/route";
import { GET as getConversations, POST as createConversation } from "@/app/api/conversations/route";
import { GET as getMessages } from "@/app/api/conversations/[id]/messages/route";
import { GET as searchMessagesRoute } from "@/app/api/messages/search/route";
import { GET as searchUsersRoute } from "@/app/api/users/search/route";
import { POST as uploadSignatureRoute } from "@/app/api/uploads/signature/route";

beforeAll(async () => {
  await startTestDB();
  await Promise.all([User.init(), Conversation.init(), Message.init()]);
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

async function makeUser(name: string, email?: string, isGuest = false): Promise<UserDocument> {
  return User.create({
    displayName: name,
    email: email ?? `${name.replace(/\s+/g, "-").toLowerCase()}-${Date.now()}@example.com`,
    isGuest,
  });
}

async function makeConversation(a: UserDocument, b: UserDocument) {
  return Conversation.create({
    type: "direct",
    directKey: [a._id.toString(), b._id.toString()].sort().join(":"),
    members: [{ userId: a._id }, { userId: b._id }],
  });
}

function createMessage(
  conversation: { _id: Types.ObjectId },
  sender: UserDocument,
  text: string,
  createdAt: Date,
  overrides: Record<string, unknown> = {},
): Promise<MessageDocument> {
  return Message.create({
    conversationId: conversation._id,
    senderId: sender._id,
    type: "text",
    text,
    readBy: [sender._id],
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  });
}

function jsonRequest(url: string, body?: unknown): Request {
  return new Request(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.20" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("chat API routes", () => {
  it("requires authentication", async () => {
    authMock.mockResolvedValue(null);

    const response = await getConversations();
    expect(response.status).toBe(401);
  });

  it("searches users without revealing the current user", async () => {
    const me = await makeUser("Me Myself", "me@example.com");
    await makeUser("Searchable Person", "searchable@example.com");
    authenticate(me);

    const response = await searchUsersRoute(
      jsonRequest("http://localhost/api/users/search?q=searchable"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.users).toHaveLength(1);
    expect(body.users[0].displayName).toBe("Searchable Person");

    const selfResponse = await searchUsersRoute(
      jsonRequest("http://localhost/api/users/search?q=me"),
    );
    const selfBody = await selfResponse.json();
    expect(selfBody.users).toHaveLength(0);
  });

  it("creates one direct conversation per pair and lists it", async () => {
    const me = await makeUser("Alice");
    const other = await makeUser("Bob");
    authenticate(me);

    const first = await createConversation(
      jsonRequest("http://localhost/api/conversations", { userId: other._id.toString() }),
    );
    const firstBody = await first.json();
    const second = await createConversation(
      jsonRequest("http://localhost/api/conversations", { userId: other._id.toString() }),
    );
    const secondBody = await second.json();

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(firstBody.conversation.id).toBe(secondBody.conversation.id);
    expect(firstBody.conversation.otherUser.displayName).toBe("Bob");

    const list = await getConversations();
    const listBody = await list.json();
    expect(listBody.conversations).toHaveLength(1);
  });

  it("rejects conversations with yourself or unknown users", async () => {
    const me = await makeUser("Solo");
    authenticate(me);

    const self = await createConversation(
      jsonRequest("http://localhost/api/conversations", { userId: me._id.toString() }),
    );
    const unknown = await createConversation(
      jsonRequest("http://localhost/api/conversations", {
        userId: "0123456789abcdef01234567",
      }),
    );

    expect(self.status).toBe(400);
    expect(unknown.status).toBe(404);
  });

  it("counts unread messages in the conversation list", async () => {
    const me = await makeUser("Reader");
    const sender = await makeUser("Sender");
    const conversation = await makeConversation(me, sender);
    await createMessage(conversation, sender, "unread", new Date());
    authenticate(me);

    const response = await getConversations();
    const body = await response.json();

    expect(body.conversations[0].unreadCount).toBe(1);
    expect(body.conversations[0].lastMessage).toBeUndefined();
  });

  it("paginates messages with an opaque cursor and enforces membership", async () => {
    const me = await makeUser("Member");
    const other = await makeUser("Friend");
    const outsider = await makeUser("Outsider");
    const conversation = await makeConversation(me, other);

    const base = Date.now() - 35 * 60_000;
    for (let index = 0; index < 35; index += 1) {
      await createMessage(conversation, other, `message ${index}`, new Date(base + index * 60_000));
    }

    authenticate(me);
    const first = await getMessages(
      jsonRequest(`http://localhost/api/conversations/${conversation._id}/messages`),
      { params: Promise.resolve({ id: conversation._id.toString() }) },
    );
    const firstBody = await first.json();

    expect(first.status).toBe(200);
    expect(firstBody.messages).toHaveLength(30);
    expect(firstBody.messages[0].text).toBe("message 5");
    expect(firstBody.messages[29].text).toBe("message 34");
    expect(firstBody.hasMore).toBe(true);

    const second = await getMessages(
      jsonRequest(
        `http://localhost/api/conversations/${conversation._id}/messages?cursor=${encodeURIComponent(firstBody.nextCursor)}`,
      ),
      { params: Promise.resolve({ id: conversation._id.toString() }) },
    );
    const secondBody = await second.json();

    expect(secondBody.messages).toHaveLength(5);
    expect(secondBody.hasMore).toBe(false);
    expect(secondBody.nextCursor).toBeNull();

    authenticate(outsider);
    const forbidden = await getMessages(
      jsonRequest(`http://localhost/api/conversations/${conversation._id}/messages`),
      { params: Promise.resolve({ id: conversation._id.toString() }) },
    );
    expect(forbidden.status).toBe(403);
  });

  it("searches messages only inside the user's conversations", async () => {
    const me = await makeUser("Searcher");
    const friend = await makeUser("Chatty");
    const stranger = await makeUser("Stranger");
    const mine = await makeConversation(me, friend);
    const theirs = await makeConversation(stranger, friend);

    await createMessage(mine, friend, "a hello from a friend", new Date());
    await createMessage(theirs, stranger, "a hello from a stranger", new Date());

    authenticate(me);
    const scoped = await searchMessagesRoute(
      jsonRequest(
        `http://localhost/api/messages/search?q=hello&conversationId=${mine._id.toString()}`,
      ),
    );
    const scopedBody = await scoped.json();

    expect(scopedBody.messages).toHaveLength(1);
    expect(scopedBody.messages[0].text).toBe("a hello from a friend");

    const global = await searchMessagesRoute(
      jsonRequest("http://localhost/api/messages/search?q=hello"),
    );
    const globalBody = await global.json();
    expect(globalBody.messages).toHaveLength(1);

    const forbidden = await searchMessagesRoute(
      jsonRequest(
        `http://localhost/api/messages/search?q=hello&conversationId=${theirs._id.toString()}`,
      ),
    );
    expect(forbidden.status).toBe(403);
  });

  it("issues a verifiable socket token", async () => {
    const me = await makeUser("Socket User");
    authenticate(me);

    const response = await getSocketToken();
    const body = await response.json();
    const payload = await verifySocketToken(body.token, process.env.SOCKET_TOKEN_SECRET ?? "");

    expect(response.status).toBe(200);
    expect(payload?.sub).toBe(me._id.toString());
    expect(payload?.displayName).toBe("Socket User");
  });

  it("signs uploads, blocks guest voice notes, and rejects bad input", async () => {
    const guest = await makeUser("Guest-2001", "guest-2001@example.com", true);
    authenticate(guest);

    const voice = await uploadSignatureRoute(
      jsonRequest("http://localhost/api/uploads/signature", {
        kind: "voice",
        mimeType: "audio/webm",
        bytes: 1024,
      }),
    );
    expect(voice.status).toBe(403);

    const invalid = await uploadSignatureRoute(
      jsonRequest("http://localhost/api/uploads/signature", {
        kind: "image",
        mimeType: "text/plain",
        bytes: 1024,
      }),
    );
    expect(invalid.status).toBe(400);

    const large = await uploadSignatureRoute(
      jsonRequest("http://localhost/api/uploads/signature", {
        kind: "image",
        mimeType: "image/png",
        bytes: 5 * 1024 * 1024 + 1,
      }),
    );
    expect(large.status).toBe(413);

    const member = await makeUser("Uploader", "uploader@example.com");
    authenticate(member);

    const signed = await uploadSignatureRoute(
      jsonRequest("http://localhost/api/uploads/signature", {
        kind: "image",
        mimeType: "image/png",
        bytes: 5 * 1024 * 1024,
      }),
    );
    const body = await signed.json();

    expect(signed.status).toBe(200);
    expect(body.signature.apiKey).toBe("test-key");
    expect(body.signature.maxFileSize).toBe(5 * 1024 * 1024);
    expect(body.signature.uploadUrl).toContain("/image/upload");
    expect(body.signature.signature).toEqual(expect.any(String));
  });
});
