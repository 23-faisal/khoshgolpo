import {
  CALL_RING_TIMEOUT_MS,
  MAX_CALL_PARTICIPANTS,
  callActionSchema,
  removeCallParticipantSchema,
  startCallSchema,
  type CallSessionDTO,
  type SocketAck,
} from "@khoshgolpo/shared";
import {
  CallLog,
  Conversation,
  serializeCall,
  type CallLogDocument,
  type LeanCall,
} from "@khoshgolpo/shared/server";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import { removeLiveKitParticipant } from "./livekit.js";
import { socketRateLimit } from "./rate-limit.js";
import type { ChatServer, ChatSocket } from "./types.js";

const { Types } = mongoose;

type Ack<T> = ((result: SocketAck<T>) => void) | undefined;

/** Active calls older than this are considered abandoned after a restart. */
const CALL_STALE_MS = 12 * 60 * 60 * 1000;

const START_LIMIT = { count: 10, windowMs: 60_000 };
const ACTION_LIMIT = { count: 60, windowMs: 60_000 };

const ringTimers = new Map<string, ReturnType<typeof setTimeout>>();

interface CallConversationLean {
  type: "direct" | "group";
  members: { userId: { toString(): string }; role?: string }[];
  groupId?: { name?: string } | null;
}

function fail<T>(ack: Ack<T>, error: string): void {
  ack?.({ ok: false, error });
}

function done<T>(ack: Ack<T>, data: T): void {
  ack?.({ ok: true, data });
}

async function conversationFor(conversationId: string): Promise<CallConversationLean | null> {
  if (!Types.ObjectId.isValid(conversationId)) return null;

  const conversation = await Conversation.findById(conversationId)
    .select("members type groupId")
    .populate({ path: "groupId", select: "name" })
    .lean();

  return (conversation as unknown as CallConversationLean | null) ?? null;
}

async function memberIdsOf(conversationId: string): Promise<string[]> {
  const conversation = await conversationFor(conversationId);
  return conversation?.members.map((member) => member.userId.toString()) ?? [];
}

function isModerator(conversation: CallConversationLean, userId: string): boolean {
  const role = conversation.members.find((member) => member.userId.toString() === userId)?.role;
  return role === "owner" || role === "admin";
}

function activeParticipantCount(call: CallLogDocument): number {
  return call.participants.filter((participant) => participant.joinedAt && !participant.leftAt)
    .length;
}

function isRemoved(call: CallLogDocument, userId: string): boolean {
  return call.removedUserIds.some((id) => id.toString() === userId);
}

function isParticipantActive(call: CallLogDocument, userId: string): boolean {
  return call.participants.some(
    (participant) =>
      participant.userId.toString() === userId && participant.joinedAt && !participant.leftAt,
  );
}

function markJoined(call: CallLogDocument, user: { id: string; displayName: string }): void {
  const participant = call.participants.find((entry) => entry.userId.toString() === user.id);

  if (participant) {
    participant.joinedAt = participant.joinedAt ?? new Date();
    participant.leftAt = undefined;
  } else {
    call.participants.push({
      userId: new Types.ObjectId(user.id),
      displayName: user.displayName,
      joinedAt: new Date(),
    });
  }
}

/** Returns true when the participant was actively in the call. */
function markLeft(call: CallLogDocument, userId: string): boolean {
  const participant = call.participants.find((entry) => entry.userId.toString() === userId);
  if (!participant || !participant.joinedAt || participant.leftAt) return false;

  participant.leftAt = new Date();
  return true;
}

function emitToMembers<T>(
  server: ChatServer,
  memberIds: string[],
  event: "call:incoming" | "call:accepted" | "call:updated" | "call:ended",
  payload: T,
  excludeUserId?: string,
): void {
  for (const memberId of memberIds) {
    if (memberId === excludeUserId) continue;
    server.to(`user:${memberId}`).emit(event, payload as never);
  }
}

function clearRingTimer(callId: string): void {
  const timer = ringTimers.get(callId);
  if (timer) {
    clearTimeout(timer);
    ringTimers.delete(callId);
  }
}

function clearRingTimerWhenLive(call: CallLogDocument): void {
  if (activeParticipantCount(call) >= 2) clearRingTimer(call._id.toString());
}

async function serializeCallById(callId: string): Promise<CallSessionDTO | null> {
  const call = await CallLog.findById(callId).lean();
  return call ? serializeCall(call as unknown as LeanCall) : null;
}

async function broadcastUpdate(server: ChatServer, call: CallLogDocument): Promise<void> {
  const dto = await serializeCallById(call._id.toString());
  if (!dto) return;

  const memberIds = await memberIdsOf(call.conversationId.toString());
  emitToMembers(server, memberIds, "call:updated", { call: dto });
}

async function finishCall(
  server: ChatServer,
  callId: string,
  endedBy: string | null,
  reason: "ended" | "declined" | "timeout" | "missed" | "failed",
): Promise<CallSessionDTO | null> {
  const call = await CallLog.findById(callId);
  if (!call || call.status === "ended") return null;

  call.status = "ended";
  call.endedAt = new Date();
  call.endReason = reason;
  if (endedBy) call.endedBy = new Types.ObjectId(endedBy);
  await call.save();

  clearRingTimer(callId);

  const memberIds = await memberIdsOf(call.conversationId.toString());
  emitToMembers(server, memberIds, "call:ended", {
    callId: call._id.toString(),
    conversationId: call.conversationId.toString(),
    reason,
  });

  return serializeCallById(call._id.toString());
}

function scheduleRingTimeout(server: ChatServer, call: CallLogDocument): void {
  const callId = call._id.toString();

  const timer = setTimeout(() => {
    ringTimers.delete(callId);

    void (async () => {
      const fresh = await CallLog.findById(callId);
      if (!fresh || fresh.status === "ended") return;

      // A group call is live as soon as someone besides the starter joined.
      if (fresh.conversationType === "group" && activeParticipantCount(fresh) >= 2) return;

      await finishCall(server, callId, null, "timeout");
    })().catch((error: unknown) => {
      console.error("[socket] call ring timeout failed", error);
    });
  }, CALL_RING_TIMEOUT_MS);

  timer.unref?.();
  ringTimers.set(callId, timer);
}

/**
 * Leaves a call. Direct calls end for both sides; group calls keep running
 * until the last participant leaves.
 */
async function leaveCall(
  server: ChatServer,
  call: CallLogDocument,
  userId: string,
  reason: "ended",
): Promise<void> {
  if (call.conversationType !== "group") {
    await finishCall(server, call._id.toString(), userId, reason);
    return;
  }

  const wasActive = markLeft(call, userId);
  const remaining = activeParticipantCount(call);

  if (remaining === 0) {
    await finishCall(server, call._id.toString(), userId, reason);
    return;
  }

  if (wasActive) await call.save();
  await broadcastUpdate(server, call);
}

export function registerCallHandlers(server: ChatServer, socket: ChatSocket): void {
  const user = socket.data.user;

  socket.on("call:start", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`call-start:${user.id}`, START_LIMIT.count, START_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = startCallSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const conversation = await conversationFor(parsed.data.conversationId);
        if (!conversation) return fail(ack, "NOT_FOUND");

        const memberIds = conversation.members.map((member) => member.userId.toString());
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

        const inProgress = await CallLog.findOne({
          conversationId: parsed.data.conversationId,
          status: { $in: ["ringing", "active"] },
        })
          .select("_id status startedAt updatedAt")
          .lean();

        if (inProgress) {
          const startedAt = new Date(inProgress.startedAt ?? 0).getTime();
          const lastActivity = new Date(
            inProgress.updatedAt ?? inProgress.startedAt ?? 0,
          ).getTime();
          const stale =
            (inProgress.status === "ringing" && Date.now() - startedAt > CALL_RING_TIMEOUT_MS) ||
            (inProgress.status === "active" && Date.now() - lastActivity > CALL_STALE_MS);

          // Timers live in memory, so a restart can leave a call stuck. Recover
          // the stale call instead of blocking the conversation forever.
          if (!stale) return fail(ack, "CALL_IN_PROGRESS");

          await finishCall(server, inProgress._id.toString(), null, "timeout");
        }

        const call = await CallLog.create({
          conversationId: parsed.data.conversationId,
          conversationType: conversation.type,
          conversationName: conversation.type === "group" ? (conversation.groupId?.name ?? "") : "",
          roomName: `call-${randomUUID()}`,
          startedBy: user.id,
          startedByName: user.displayName,
          mode: parsed.data.mode,
          status: "ringing",
          participants: [{ userId: user.id, displayName: user.displayName }],
        });

        scheduleRingTimeout(server, call);

        const dto = serializeCall(call.toObject() as unknown as LeanCall);
        emitToMembers(server, memberIds, "call:incoming", { call: dto }, user.id);
        done(ack, { call: dto });
      } catch (error) {
        console.error("[socket] call:start failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("call:answer", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`call-answer:${user.id}`, ACTION_LIMIT.count, ACTION_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = callActionSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const call = await CallLog.findById(parsed.data.callId);
        if (!call) return fail(ack, "NOT_FOUND");
        if (call.status === "ended") return fail(ack, "CALL_ENDED");
        if (isRemoved(call, user.id)) return fail(ack, "REMOVED");

        const conversation = await conversationFor(call.conversationId.toString());
        const memberIds = conversation?.members.map((member) => member.userId.toString()) ?? [];
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

        const isGroup = call.conversationType === "group";

        if (!isGroup) {
          if (call.startedBy.toString() === user.id) return fail(ack, "FORBIDDEN");
          if (call.status !== "ringing") return fail(ack, "CALL_ALREADY_ANSWERED");
        }

        if (
          !isParticipantActive(call, user.id) &&
          activeParticipantCount(call) >= MAX_CALL_PARTICIPANTS
        ) {
          return fail(ack, "CALL_FULL");
        }

        if (call.status === "ringing") {
          call.status = "active";
          call.answeredAt = new Date();
        }

        markJoined(call, user);
        await call.save();
        clearRingTimerWhenLive(call);

        const dto = await serializeCallById(call._id.toString());
        if (!dto) return fail(ack, "INTERNAL");

        if (isGroup) emitToMembers(server, memberIds, "call:updated", { call: dto });
        else emitToMembers(server, memberIds, "call:accepted", { call: dto });

        done(ack, { call: dto });
      } catch (error) {
        console.error("[socket] call:answer failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("call:decline", (payload, ack) => {
    void (async () => {
      try {
        if (
          !socketRateLimit(`call-decline:${user.id}`, ACTION_LIMIT.count, ACTION_LIMIT.windowMs)
        ) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = callActionSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const call = await CallLog.findById(parsed.data.callId);
        if (!call) return fail(ack, "NOT_FOUND");

        const memberIds = await memberIdsOf(call.conversationId.toString());
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");
        if (call.status === "ended") return done(ack, { callId: call._id.toString() });

        // Declining one group invite leaves the call running for everyone else.
        if (call.conversationType === "group") return done(ack, { callId: call._id.toString() });

        await finishCall(server, call._id.toString(), user.id, "declined");
        done(ack, { callId: call._id.toString() });
      } catch (error) {
        console.error("[socket] call:decline failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("call:end", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`call-end:${user.id}`, ACTION_LIMIT.count, ACTION_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = callActionSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const call = await CallLog.findById(parsed.data.callId);
        if (!call) return fail(ack, "NOT_FOUND");

        const conversation = await conversationFor(call.conversationId.toString());
        if (!conversation) return fail(ack, "NOT_FOUND");

        const memberIds = conversation.members.map((member) => member.userId.toString());
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

        // In groups only owners/admins can end the call for everyone.
        if (call.conversationType === "group" && !isModerator(conversation, user.id)) {
          await leaveCall(server, call, user.id, "ended");
          return done(ack, { callId: call._id.toString() });
        }

        await finishCall(server, call._id.toString(), user.id, "ended");
        done(ack, { callId: call._id.toString() });
      } catch (error) {
        console.error("[socket] call:end failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("call:join", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`call-join:${user.id}`, ACTION_LIMIT.count, ACTION_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = callActionSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const call = await CallLog.findById(parsed.data.callId);
        if (!call) return fail(ack, "NOT_FOUND");
        if (call.status === "ended") return fail(ack, "CALL_ENDED");
        if (isRemoved(call, user.id)) return fail(ack, "REMOVED");

        const memberIds = await memberIdsOf(call.conversationId.toString());
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

        if (
          !isParticipantActive(call, user.id) &&
          activeParticipantCount(call) >= MAX_CALL_PARTICIPANTS
        ) {
          return fail(ack, "CALL_FULL");
        }

        markJoined(call, user);

        // The group call becomes active once two people are in the room.
        if (
          call.conversationType === "group" &&
          call.status === "ringing" &&
          activeParticipantCount(call) >= 2
        ) {
          call.status = "active";
          call.answeredAt = call.answeredAt ?? new Date();
        }

        await call.save();
        clearRingTimerWhenLive(call);

        const dto = await serializeCallById(call._id.toString());
        if (!dto) return fail(ack, "INTERNAL");

        emitToMembers(server, memberIds, "call:updated", { call: dto });
        done(ack, { callId: call._id.toString() });
      } catch (error) {
        console.error("[socket] call:join failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("call:leave", (payload, ack) => {
    void (async () => {
      try {
        const parsed = callActionSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const call = await CallLog.findById(parsed.data.callId);
        if (!call) return fail(ack, "NOT_FOUND");

        const memberIds = await memberIdsOf(call.conversationId.toString());
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

        await leaveCall(server, call, user.id, "ended");
        done(ack, { callId: call._id.toString() });
      } catch (error) {
        console.error("[socket] call:leave failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("call:remove", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`call-remove:${user.id}`, ACTION_LIMIT.count, ACTION_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = removeCallParticipantSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const { callId, userId: targetId } = parsed.data;
        if (targetId === user.id) return fail(ack, "FORBIDDEN");

        const call = await CallLog.findById(callId);
        if (!call) return fail(ack, "NOT_FOUND");
        if (call.status === "ended") return fail(ack, "CALL_ENDED");
        if (call.conversationType !== "group") return fail(ack, "FORBIDDEN");

        const conversation = await conversationFor(call.conversationId.toString());
        if (!conversation) return fail(ack, "NOT_FOUND");
        if (!isModerator(conversation, user.id)) return fail(ack, "FORBIDDEN");

        const participant = call.participants.find((entry) => entry.userId.toString() === targetId);
        if (!participant || !participant.joinedAt || participant.leftAt) {
          return fail(ack, "NOT_IN_CALL");
        }

        participant.leftAt = new Date();
        if (!isRemoved(call, targetId)) {
          call.removedUserIds.push(new Types.ObjectId(targetId));
        }

        await call.save();
        await removeLiveKitParticipant(call.roomName, targetId);

        if (activeParticipantCount(call) === 0) {
          await finishCall(server, call._id.toString(), user.id, "ended");
        } else {
          await broadcastUpdate(server, call);
          server.to(`user:${targetId}`).emit("call:removed", {
            callId: call._id.toString(),
            conversationId: call.conversationId.toString(),
            userId: targetId,
          });
        }

        done(ack, { callId: call._id.toString(), userId: targetId });
      } catch (error) {
        console.error("[socket] call:remove failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });
}

/** Ends or leaves any call the user was part of when their socket disconnects. */
export async function endCallsForUser(server: ChatServer, userId: string): Promise<void> {
  try {
    const calls = await CallLog.find({
      status: { $in: ["ringing", "active"] },
      $or: [{ startedBy: userId }, { "participants.userId": userId }],
    })
      .select("_id")
      .lean();

    for (const item of calls) {
      const call = await CallLog.findById(item._id);
      if (call) await leaveCall(server, call, userId, "ended");
    }
  } catch (error) {
    console.error("[socket] failed to end calls on disconnect", error);
  }
}

export function resetCallTimers(): void {
  for (const timer of ringTimers.values()) clearTimeout(timer);
  ringTimers.clear();
}
