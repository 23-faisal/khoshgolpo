import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MongoMemoryServer } from "mongodb-memory-server";
import { io as createClient, type Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CallLog,
  Conversation,
  Group,
  Message,
  User,
  connectDatabase,
  createSocketToken,
  disconnectDatabase,
} from "@khoshgolpo/shared/server";
import {
  CALL_RING_TIMEOUT_MS,
  type CallSessionDTO,
  type MessageDTO,
  type SocketAck,
} from "@khoshgolpo/shared";
import { Types } from "mongoose";
import { randomUUID } from "node:crypto";

import { createApp, createSocketServer } from "./app.js";
import { resetCallTimers } from "./call-handlers.js";
import { resetPresence } from "./presence.js";
import { resetSocketRateLimit } from "./rate-limit.js";
import type { ChatServer } from "./types.js";

const secret = process.env.SOCKET_TOKEN_SECRET ?? "";

let mongod: MongoMemoryServer;
let httpServer: HttpServer;
let server: ChatServer;
let port: number;
const clients: Socket[] = [];

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDatabase(mongod.getUri("khoshgolpo_socket_test"));

  httpServer = createServer(createApp());
  server = createSocketServer(httpServer);
  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  port = (httpServer.address() as AddressInfo).port;

  await Promise.all([
    User.init(),
    Conversation.init(),
    Message.init(),
    Group.init(),
    CallLog.init(),
  ]);
}, 120_000);

afterAll(async () => {
  server.close();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  await disconnectDatabase();
  await mongod.stop();
});

beforeEach(async () => {
  resetPresence();
  resetSocketRateLimit();
  resetCallTimers();
  await Promise.all([
    User.deleteMany({}),
    Conversation.deleteMany({}),
    Message.deleteMany({}),
    Group.deleteMany({}),
    CallLog.deleteMany({}),
  ]);
});

afterEach(() => {
  for (const client of clients.splice(0)) client.disconnect();
});

async function makeUser(name: string) {
  return User.create({
    displayName: name,
    email: `${name.replace(/\s+/g, "-").toLowerCase()}-${Date.now()}@example.com`,
    isGuest: false,
  });
}

async function makeConversation(a: { _id: unknown }, b: { _id: unknown }) {
  return Conversation.create({
    type: "direct",
    directKey: [String(a._id), String(b._id)].sort().join(":"),
    members: [{ userId: a._id }, { userId: b._id }],
  });
}

async function makeGroupConversation(
  owner: { _id: Types.ObjectId },
  members: { _id: Types.ObjectId }[],
) {
  const group = await Group.create({
    name: "Socket group",
    visibility: "public",
    ownerId: owner._id,
    memberships: [owner, ...members].map((user, index) => ({
      userId: user._id,
      role: index === 0 ? "owner" : "member",
    })),
  });

  const conversation = await Conversation.create({
    type: "group",
    groupId: group._id,
    members: [owner, ...members].map((user, index) => ({
      userId: user._id,
      role: index === 0 ? "owner" : "member",
    })),
  });

  group.conversationId = conversation._id;
  await group.save();

  return { group, conversation };
}

async function tokenFor(user: { _id: unknown; displayName: string }) {
  return createSocketToken(
    { sub: String(user._id), displayName: user.displayName, isGuest: false },
    secret,
  );
}

function connect(token?: string): Promise<Socket> {
  const client = createClient(`http://127.0.0.1:${port}`, {
    transports: ["websocket"],
    reconnection: false,
    auth: token ? { token } : {},
  });
  clients.push(client);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("connect timeout")), 5_000);
    client.once("connect", () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function waitFor<T>(client: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), 5_000);
    client.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function sendMessage(
  client: Socket,
  payload: unknown,
): Promise<SocketAck<{ message: MessageDTO }>> {
  return new Promise((resolve) => client.emit("message:send", payload, resolve));
}

function editMessage(
  client: Socket,
  payload: unknown,
): Promise<SocketAck<{ message: MessageDTO }>> {
  return new Promise((resolve) => client.emit("message:edit", payload, resolve));
}

function deleteMessage(
  client: Socket,
  payload: unknown,
): Promise<SocketAck<{ messageId: string }>> {
  return new Promise((resolve) => client.emit("message:delete", payload, resolve));
}

function reactMessage(
  client: Socket,
  payload: unknown,
): Promise<SocketAck<{ message: MessageDTO }>> {
  return new Promise((resolve) => client.emit("message:react", payload, resolve));
}

function readMessages(client: Socket, payload: unknown): Promise<SocketAck<{ readAt: string }>> {
  return new Promise((resolve) => client.emit("message:read", payload, resolve));
}

function startCall(client: Socket, payload: unknown): Promise<SocketAck<{ call: CallSessionDTO }>> {
  return new Promise((resolve) => client.emit("call:start", payload, resolve));
}

function answerCall(
  client: Socket,
  payload: unknown,
): Promise<SocketAck<{ call: CallSessionDTO }>> {
  return new Promise((resolve) => client.emit("call:answer", payload, resolve));
}

function declineCall(client: Socket, payload: unknown): Promise<SocketAck<{ callId: string }>> {
  return new Promise((resolve) => client.emit("call:decline", payload, resolve));
}

function endCall(client: Socket, payload: unknown): Promise<SocketAck<{ callId: string }>> {
  return new Promise((resolve) => client.emit("call:end", payload, resolve));
}

function joinCall(client: Socket, payload: unknown): Promise<SocketAck<{ callId: string }>> {
  return new Promise((resolve) => client.emit("call:join", payload, resolve));
}

describe("socket chat", () => {
  it("rejects connections without a valid token", async () => {
    await expect(connect()).rejects.toThrow(/UNAUTHORIZED/);
  });

  it("delivers a message to the other member and stores it", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const [aliceSocket, bobSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
    ]);

    const received = waitFor<{ message: MessageDTO }>(bobSocket, "message:new");
    const ack = await sendMessage(aliceSocket, {
      conversationId: conversation._id.toString(),
      clientId: "client-1",
      type: "text",
      text: "  hello bob  ",
    });
    const event = await received;

    expect(ack.ok).toBe(true);
    if (!ack.ok) return;
    expect(event.message.id).toBe(ack.data.message.id);
    expect(event.message.text).toBe("hello bob");

    const stored = await Message.findById(ack.data.message.id).lean();
    expect(stored?.text).toBe("hello bob");

    const updatedConversation = await Conversation.findById(conversation._id).lean();
    expect(updatedConversation?.lastMessage?.text).toBe("hello bob");
  });

  it("blocks non-members and invalid payloads", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const stranger = await makeUser("Stranger");
    const conversation = await makeConversation(alice, bob);

    const [aliceSocket, strangerSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(stranger)),
    ]);

    const forbidden = await sendMessage(strangerSocket, {
      conversationId: conversation._id.toString(),
      clientId: "client-1",
      type: "text",
      text: "let me in",
    });
    expect(forbidden).toEqual({ ok: false, error: "FORBIDDEN" });

    const invalid = await sendMessage(aliceSocket, {
      conversationId: conversation._id.toString(),
      clientId: "client-1",
      type: "text",
      text: "   ",
    });
    expect(invalid).toEqual({ ok: false, error: "VALIDATION" });
  });

  it("edits, reacts to, and deletes messages with permissions", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const [aliceSocket, bobSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
    ]);

    const sent = await sendMessage(aliceSocket, {
      conversationId: conversation._id.toString(),
      clientId: "client-1",
      type: "text",
      text: "original",
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const messageId = sent.data.message.id;

    const updatedEvent = waitFor<{ message: MessageDTO }>(bobSocket, "message:updated");
    const edited = await editMessage(aliceSocket, { messageId, text: "edited text" });
    expect(edited.ok).toBe(true);
    await expect(updatedEvent).resolves.toMatchObject({ message: { text: "edited text" } });

    const reactionEvent = waitFor<{ message: MessageDTO }>(aliceSocket, "message:updated");
    const reacted = await reactMessage(bobSocket, { messageId, emoji: "👍" });
    expect(reacted.ok).toBe(true);
    const reactionPayload = await reactionEvent;
    expect(reactionPayload.message.reactions).toEqual([
      { emoji: "👍", userIds: [bob._id.toString()] },
    ]);

    const removedReaction = await reactMessage(bobSocket, { messageId, emoji: "👍" });
    expect(removedReaction.ok).toBe(true);
    if (removedReaction.ok) {
      expect(removedReaction.data.message.reactions).toEqual([]);
    }

    const forbiddenDelete = await deleteMessage(bobSocket, { messageId });
    expect(forbiddenDelete).toEqual({ ok: false, error: "FORBIDDEN" });

    const deletedEvent = waitFor<{ conversationId: string; messageId: string }>(
      bobSocket,
      "message:deleted",
    );
    const deleted = await deleteMessage(aliceSocket, { messageId });
    expect(deleted.ok).toBe(true);
    await expect(deletedEvent).resolves.toEqual({
      conversationId: conversation._id.toString(),
      messageId,
    });

    const stored = await Message.findById(messageId).lean();
    expect(stored?.deletedAt).toBeInstanceOf(Date);
    expect(stored?.text).toBe("");
  });

  it("marks messages as read and tells the sender", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const [aliceSocket, bobSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
    ]);

    const sent = await sendMessage(aliceSocket, {
      conversationId: conversation._id.toString(),
      clientId: "client-1",
      type: "text",
      text: "did you see this?",
    });
    if (!sent.ok) throw new Error("send failed");
    const messageId = sent.data.message.id;

    const readEvent = waitFor<{ userId: string; messageId: string }>(aliceSocket, "message:read");
    const ack = await readMessages(bobSocket, {
      conversationId: conversation._id.toString(),
      messageId,
    });

    expect(ack.ok).toBe(true);
    await expect(readEvent).resolves.toMatchObject({ userId: bob._id.toString(), messageId });

    const stored = await Message.findById(messageId).lean();
    expect(stored?.readBy.map(String)).toContain(bob._id.toString());
  });

  it("broadcasts typing indicators to the other member", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const [aliceSocket, bobSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
    ]);

    const typingEvent = waitFor<{ userId: string; displayName: string; isTyping: boolean }>(
      bobSocket,
      "typing:update",
    );
    aliceSocket.emit("typing:start", { conversationId: conversation._id.toString() });

    await expect(typingEvent).resolves.toMatchObject({
      userId: alice._id.toString(),
      displayName: "Alice",
      isTyping: true,
    });
  });

  it("broadcasts presence changes", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");

    const aliceSocket = await connect(await tokenFor(alice));
    const presenceEvent = waitFor<{ userId: string; online: boolean }>(
      aliceSocket,
      "presence:update",
    );

    await connect(await tokenFor(bob));

    await expect(presenceEvent).resolves.toMatchObject({
      userId: bob._id.toString(),
      online: true,
    });
  });

  it("delivers group messages to every member with sender names", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const charlie = await makeUser("Charlie");
    const stranger = await makeUser("Stranger");
    const { conversation } = await makeGroupConversation(alice, [bob, charlie]);

    const [aliceSocket, bobSocket, charlieSocket, strangerSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
      connect(await tokenFor(charlie)),
      connect(await tokenFor(stranger)),
    ]);

    const bobEvent = waitFor<{ message: MessageDTO }>(bobSocket, "message:new");
    const charlieEvent = waitFor<{ message: MessageDTO }>(charlieSocket, "message:new");

    const ack = await sendMessage(aliceSocket, {
      conversationId: conversation._id.toString(),
      clientId: "group-1",
      type: "text",
      text: "hello group",
    });

    expect(ack.ok).toBe(true);
    const [bobPayload, charliePayload] = await Promise.all([bobEvent, charlieEvent]);
    expect(bobPayload.message.text).toBe("hello group");
    expect(charliePayload.message.id).toBe(bobPayload.message.id);

    const stored = await Conversation.findById(conversation._id).lean();
    expect(stored?.lastMessage?.senderName).toBe("Alice");

    const forbidden = await sendMessage(strangerSocket, {
      conversationId: conversation._id.toString(),
      clientId: "group-2",
      type: "text",
      text: "let me in",
    });
    expect(forbidden).toEqual({ ok: false, error: "FORBIDDEN" });

    const readEvent = waitFor<{ userId: string; messageId: string }>(aliceSocket, "message:read");
    await readMessages(bobSocket, {
      conversationId: conversation._id.toString(),
      messageId: bobPayload.message.id,
    });
    await expect(readEvent).resolves.toMatchObject({
      userId: bob._id.toString(),
      messageId: bobPayload.message.id,
    });
  });

  it("rate limits rapid message sending", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const aliceSocket = await connect(await tokenFor(alice));

    const results: SocketAck<{ message: MessageDTO }>[] = [];
    for (let index = 0; index < 21; index += 1) {
      results.push(
        await sendMessage(aliceSocket, {
          conversationId: conversation._id.toString(),
          clientId: `client-${index}`,
          type: "text",
          text: `message ${index}`,
        }),
      );
    }

    expect(results.slice(0, 20).every((result) => result.ok)).toBe(true);
    expect(results[20]).toEqual({ ok: false, error: "RATE_LIMITED" });
  });
});

describe("socket calls", () => {
  it("rings the other member and activates the call when answered", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const [aliceSocket, bobSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
    ]);

    const incomingEvent = waitFor<{ call: CallSessionDTO }>(bobSocket, "call:incoming");
    const startAck = await startCall(aliceSocket, {
      conversationId: conversation._id.toString(),
      mode: "video",
    });

    expect(startAck.ok).toBe(true);
    if (!startAck.ok) return;

    const incoming = await incomingEvent;
    expect(incoming.call.id).toBe(startAck.data.call.id);
    expect(incoming.call.startedByName).toBe("Alice");
    expect(incoming.call.mode).toBe("video");
    expect(incoming.call.status).toBe("ringing");

    const acceptedEvent = waitFor<{ call: CallSessionDTO }>(aliceSocket, "call:accepted");
    const answerAck = await answerCall(bobSocket, { callId: incoming.call.id });

    expect(answerAck.ok).toBe(true);
    if (!answerAck.ok) return;
    expect(answerAck.data.call.status).toBe("active");
    expect(answerAck.data.call.participants.map((entry) => entry.userId)).toContain(
      bob._id.toString(),
    );

    await expect(acceptedEvent).resolves.toMatchObject({
      call: { id: incoming.call.id, status: "active" },
    });

    const joined = await joinCall(aliceSocket, { callId: incoming.call.id });
    expect(joined.ok).toBe(true);

    const endedEvent = waitFor<{ callId: string; reason: string }>(bobSocket, "call:ended");
    const endAck = await endCall(aliceSocket, { callId: incoming.call.id });
    expect(endAck.ok).toBe(true);
    await expect(endedEvent).resolves.toMatchObject({
      callId: incoming.call.id,
      reason: "ended",
    });

    const stored = await CallLog.findById(incoming.call.id).lean();
    expect(stored?.status).toBe("ended");
    expect(stored?.endReason).toBe("ended");
    expect(stored?.answeredAt).toBeInstanceOf(Date);
  });

  it("lets the other member decline a ringing call", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const [aliceSocket, bobSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
    ]);

    const incoming = waitFor<{ call: CallSessionDTO }>(bobSocket, "call:incoming");
    const startAck = await startCall(aliceSocket, {
      conversationId: conversation._id.toString(),
      mode: "audio",
    });
    if (!startAck.ok) throw new Error("call did not start");
    const call = await incoming;

    const endedEvent = waitFor<{ callId: string; reason: string }>(aliceSocket, "call:ended");
    const declineAck = await declineCall(bobSocket, { callId: call.call.id });
    expect(declineAck.ok).toBe(true);

    await expect(endedEvent).resolves.toMatchObject({
      callId: call.call.id,
      reason: "declined",
    });

    const stored = await CallLog.findById(call.call.id).lean();
    expect(stored?.status).toBe("ended");
    expect(stored?.endReason).toBe("declined");
  });

  it("blocks strangers, group calls, and duplicate calls", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const stranger = await makeUser("Stranger");
    const conversation = await makeConversation(alice, bob);
    const { conversation: groupConversation } = await makeGroupConversation(alice, [bob]);

    const [aliceSocket, bobSocket, strangerSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
      connect(await tokenFor(stranger)),
    ]);

    const forbidden = await startCall(strangerSocket, {
      conversationId: conversation._id.toString(),
      mode: "audio",
    });
    expect(forbidden).toEqual({ ok: false, error: "FORBIDDEN" });

    const groupCall = await startCall(aliceSocket, {
      conversationId: groupConversation._id.toString(),
      mode: "video",
    });
    expect(groupCall).toEqual({ ok: false, error: "FORBIDDEN" });

    const first = await startCall(aliceSocket, {
      conversationId: conversation._id.toString(),
      mode: "audio",
    });
    expect(first.ok).toBe(true);

    const duplicate = await startCall(aliceSocket, {
      conversationId: conversation._id.toString(),
      mode: "audio",
    });
    expect(duplicate).toEqual({ ok: false, error: "CALL_IN_PROGRESS" });

    // Drain the ringing event so the socket is not left with a pending listener.
    await waitFor<{ call: CallSessionDTO }>(bobSocket, "call:incoming").catch(() => undefined);
  });

  it("recovers a call that was left ringing by a restart", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const stale = await CallLog.create({
      conversationId: conversation._id,
      roomName: `call-${randomUUID()}`,
      startedBy: alice._id,
      startedByName: alice.displayName,
      mode: "audio",
      status: "ringing",
      startedAt: new Date(Date.now() - CALL_RING_TIMEOUT_MS - 5_000),
      participants: [{ userId: alice._id, displayName: alice.displayName }],
    });

    const aliceSocket = await connect(await tokenFor(alice));
    const ack = await startCall(aliceSocket, {
      conversationId: conversation._id.toString(),
      mode: "audio",
    });

    expect(ack.ok).toBe(true);

    const stored = await CallLog.findById(stale._id).lean();
    expect(stored?.status).toBe("ended");
    expect(stored?.endReason).toBe("timeout");
  });

  it("ends an active call when a participant disconnects", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    const conversation = await makeConversation(alice, bob);

    const [aliceSocket, bobSocket] = await Promise.all([
      connect(await tokenFor(alice)),
      connect(await tokenFor(bob)),
    ]);

    const incoming = waitFor<{ call: CallSessionDTO }>(bobSocket, "call:incoming");
    const startAck = await startCall(aliceSocket, {
      conversationId: conversation._id.toString(),
      mode: "audio",
    });
    if (!startAck.ok) throw new Error("call did not start");

    const { call } = await incoming;
    const answerAck = await answerCall(bobSocket, { callId: call.id });
    expect(answerAck.ok).toBe(true);

    const endedEvent = waitFor<{ callId: string; reason: string }>(aliceSocket, "call:ended");
    bobSocket.disconnect();

    await expect(endedEvent).resolves.toMatchObject({ callId: call.id, reason: "ended" });

    const stored = await CallLog.findById(call.id).lean();
    expect(stored?.status).toBe("ended");
    expect(stored?.endReason).toBe("ended");
    expect(stored?.endedAt).toBeInstanceOf(Date);
  });
});
