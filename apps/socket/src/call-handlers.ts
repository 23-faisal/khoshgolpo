import {
  CALL_RING_TIMEOUT_MS,
  callActionSchema,
  startCallSchema,
  type CallSessionDTO,
  type SocketAck,
} from "@khoshgolpo/shared";
import { CallLog, Conversation, serializeCall, type LeanCall } from "@khoshgolpo/shared/server";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import { socketRateLimit } from "./rate-limit.js";
import type { ChatServer, ChatSocket } from "./types.js";

const { Types } = mongoose;

type Ack<T> = ((result: SocketAck<T>) => void) | undefined;

const START_LIMIT = { count: 10, windowMs: 60_000 };
const ACTION_LIMIT = { count: 60, windowMs: 60_000 };

const ringTimers = new Map<string, ReturnType<typeof setTimeout>>();

function fail<T>(ack: Ack<T>, error: string): void {
  ack?.({ ok: false, error });
}

function done<T>(ack: Ack<T>, data: T): void {
  ack?.({ ok: true, data });
}

async function conversationFor(conversationId: string) {
  if (!Types.ObjectId.isValid(conversationId)) return null;
  return Conversation.findById(conversationId).select("members type").lean();
}

async function memberIdsOf(conversationId: string): Promise<string[]> {
  const conversation = await conversationFor(conversationId);
  return conversation?.members.map((member) => member.userId.toString()) ?? [];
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

async function serializeCallById(callId: string): Promise<CallSessionDTO | null> {
  const call = await CallLog.findById(callId).lean();
  return call ? serializeCall(call as unknown as LeanCall) : null;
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

        // Phase 4 covers one-to-one calls. Group calls arrive in Phase 5.
        if (conversation.type !== "direct") return fail(ack, "FORBIDDEN");

        const inProgress = await CallLog.findOne({
          conversationId: parsed.data.conversationId,
          status: { $in: ["ringing", "active"] },
        })
          .select("_id status startedAt")
          .lean();

        if (inProgress) {
          const ringingFor = Date.now() - new Date(inProgress.startedAt ?? 0).getTime();
          const stale = inProgress.status === "ringing" && ringingFor > CALL_RING_TIMEOUT_MS;

          // Timers live in memory, so a restart can leave a call ringing forever.
          // Recover the stale call instead of blocking the conversation.
          if (!stale) return fail(ack, "CALL_IN_PROGRESS");

          await finishCall(server, inProgress._id.toString(), null, "timeout");
        }

        const call = await CallLog.create({
          conversationId: parsed.data.conversationId,
          roomName: `call-${randomUUID()}`,
          startedBy: user.id,
          startedByName: user.displayName,
          mode: parsed.data.mode,
          status: "ringing",
          participants: [{ userId: user.id, displayName: user.displayName }],
        });

        const timer = setTimeout(() => {
          ringTimers.delete(call._id.toString());
          void finishCall(server, call._id.toString(), null, "timeout").catch((error: unknown) => {
            console.error("[socket] call ring timeout failed", error);
          });
        }, CALL_RING_TIMEOUT_MS);
        timer.unref?.();
        ringTimers.set(call._id.toString(), timer);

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

        const memberIds = await memberIdsOf(call.conversationId.toString());
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");
        if (call.startedBy.toString() === user.id) return fail(ack, "FORBIDDEN");
        if (call.status !== "ringing") return fail(ack, "CALL_ALREADY_ANSWERED");

        call.status = "active";
        call.answeredAt = new Date();

        const participant = call.participants.find((entry) => entry.userId.toString() === user.id);
        if (participant) {
          participant.joinedAt = participant.joinedAt ?? new Date();
        } else {
          call.participants.push({
            userId: new Types.ObjectId(user.id),
            displayName: user.displayName,
            joinedAt: new Date(),
          });
        }

        await call.save();
        clearRingTimer(call._id.toString());

        const dto = await serializeCallById(call._id.toString());
        if (!dto) return fail(ack, "INTERNAL");

        emitToMembers(server, memberIds, "call:accepted", { call: dto });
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

        const memberIds = await memberIdsOf(call.conversationId.toString());
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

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

        const memberIds = await memberIdsOf(call.conversationId.toString());
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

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

        await call.save();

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

        // One-to-one calls end as soon as either side hangs up.
        await finishCall(server, call._id.toString(), user.id, "ended");
        done(ack, { callId: call._id.toString() });
      } catch (error) {
        console.error("[socket] call:leave failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });
}

/** Ends any call the user was part of when their socket disconnects. */
export async function endCallsForUser(server: ChatServer, userId: string): Promise<void> {
  try {
    const calls = await CallLog.find({
      status: { $in: ["ringing", "active"] },
      $or: [{ startedBy: userId }, { "participants.userId": userId }],
    })
      .select("_id")
      .lean();

    for (const call of calls) {
      await finishCall(server, call._id.toString(), userId, "ended");
    }
  } catch (error) {
    console.error("[socket] failed to end calls on disconnect", error);
  }
}

export function resetCallTimers(): void {
  for (const timer of ringTimers.values()) clearTimeout(timer);
  ringTimers.clear();
}
