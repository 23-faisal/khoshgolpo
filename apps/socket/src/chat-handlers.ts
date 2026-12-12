import {
  MAX_IMAGE_BYTES,
  MAX_VOICE_NOTE_BYTES,
  deleteMessageSchema,
  editMessageSchema,
  hasVisibleText,
  isSingleEmoji,
  reactionSchema,
  readMessagesSchema,
  sanitizeMessageText,
  sendMessageSchema,
  typingSchema,
  type MessageDTO,
  type SocketAck,
} from "@khoshgolpo/shared";
import {
  Conversation,
  Message,
  isAllowedMediaMime,
  isAllowedMediaUrl,
  messagePopulateOptions,
  serializeMessage,
  type LeanMessage,
} from "@khoshgolpo/shared/server";
import mongoose from "mongoose";
import type { Types as MongooseTypes } from "mongoose";

import { env } from "./env.js";
import { socketRateLimit } from "./rate-limit.js";
import type { ChatServer, ChatSocket } from "./types.js";

const { Types } = mongoose;

type Ack<T> = ((result: SocketAck<T>) => void) | undefined;

const SEND_LIMIT = { count: 20, windowMs: 10_000 };
const MUTATE_LIMIT = { count: 30, windowMs: 60_000 };
const READ_LIMIT = { count: 60, windowMs: 60_000 };
const TYPING_LIMIT = { count: 40, windowMs: 10_000 };

function fail<T>(ack: Ack<T>, error: string): void {
  ack?.({ ok: false, error });
}

function done<T>(ack: Ack<T>, data: T): void {
  ack?.({ ok: true, data });
}

async function memberIdsOf(conversationId: string): Promise<string[] | null> {
  if (!Types.ObjectId.isValid(conversationId)) return null;

  const conversation = await Conversation.findById(conversationId).select("members").lean();
  if (!conversation) return null;

  return conversation.members.map((member) => member.userId.toString());
}

function emitToMembers<T>(
  server: ChatServer,
  memberIds: string[],
  event: "message:new" | "message:updated" | "message:deleted" | "message:read" | "typing:update",
  payload: T,
  excludeUserId?: string,
): void {
  for (const memberId of memberIds) {
    if (memberId === excludeUserId) continue;
    server.to(`user:${memberId}`).emit(event, payload as never);
  }
}

async function serializedMessage(messageId: MongooseTypes.ObjectId): Promise<MessageDTO> {
  const populated = await Message.findById(messageId).populate(messagePopulateOptions()).lean();
  if (!populated) throw new Error("Message disappeared after write.");

  return serializeMessage(populated as unknown as LeanMessage);
}

function previewText(text: string): string {
  return text.slice(0, 160);
}

export function registerChatHandlers(server: ChatServer, socket: ChatSocket): void {
  const user = socket.data.user;

  socket.on("conversation:join", async (payload, ack) => {
    const parsed = typingSchema.safeParse(payload);
    if (!parsed.success) return fail(ack, "VALIDATION");

    const memberIds = await memberIdsOf(parsed.data.conversationId);
    if (!memberIds) return fail(ack, "NOT_FOUND");
    if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

    await socket.join(`conversation:${parsed.data.conversationId}`);
    done(ack, { conversationId: parsed.data.conversationId });
  });

  socket.on("conversation:leave", (payload) => {
    const parsed = typingSchema.safeParse(payload);
    if (!parsed.success) return;
    void socket.leave(`conversation:${parsed.data.conversationId}`);
  });

  socket.on("message:send", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`send:${user.id}`, SEND_LIMIT.count, SEND_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = sendMessageSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const input = parsed.data;
        const text = sanitizeMessageText(input.text ?? "");
        if (input.type === "text" && !hasVisibleText(text)) return fail(ack, "VALIDATION");

        const memberIds = await memberIdsOf(input.conversationId);
        if (!memberIds) return fail(ack, "NOT_FOUND");
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

        if (input.media) {
          const mediaKind = input.type === "image" ? "image" : "voice";
          if (
            !isAllowedMediaMime(mediaKind, input.media.mimeType) ||
            !isAllowedMediaUrl(input.media.url, env.CLOUDINARY_CLOUD_NAME)
          ) {
            return fail(ack, "VALIDATION");
          }

          // Cloudinary cannot enforce a size cap on signed direct uploads, so
          // reject oversized attachments when they are attached to a message.
          const maxBytes = mediaKind === "image" ? MAX_IMAGE_BYTES : MAX_VOICE_NOTE_BYTES;
          if (input.media.bytes !== undefined && input.media.bytes > maxBytes) {
            return fail(ack, "FILE_TOO_LARGE");
          }
        }

        if (input.replyToId) {
          const reply = await Message.findOne({
            _id: input.replyToId,
            conversationId: input.conversationId,
          })
            .select("_id")
            .lean();
          if (!reply) return fail(ack, "NOT_FOUND");
        }

        const message = await Message.create({
          conversationId: input.conversationId,
          senderId: user.id,
          type: input.type,
          text,
          mediaUrl: input.media?.url,
          mediaPublicId: input.media?.publicId,
          mediaMimeType: input.media?.mimeType,
          mediaBytes: input.media?.bytes,
          mediaWidth: input.media?.width,
          mediaHeight: input.media?.height,
          mediaDurationMs: input.media?.durationMs,
          replyTo: input.replyToId,
          readBy: [user.id],
          clientId: input.clientId,
        });

        await Conversation.updateOne(
          { _id: input.conversationId },
          {
            $set: {
              lastMessage: {
                messageId: message._id,
                senderId: user.id,
                senderName: user.displayName,
                type: message.type,
                text: previewText(text),
                createdAt: message.createdAt,
              },
            },
          },
        );

        const dto = await serializedMessage(message._id);
        emitToMembers(server, memberIds, "message:new", { message: dto });
        done(ack, { message: dto });
      } catch (error) {
        console.error("[socket] message:send failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("message:edit", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`edit:${user.id}`, MUTATE_LIMIT.count, MUTATE_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = editMessageSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const text = sanitizeMessageText(parsed.data.text);
        if (!hasVisibleText(text)) return fail(ack, "VALIDATION");

        const message = await Message.findById(parsed.data.messageId);
        if (!message || message.deletedAt) return fail(ack, "NOT_FOUND");
        if (message.senderId.toString() !== user.id) return fail(ack, "FORBIDDEN");
        if (message.type !== "text") return fail(ack, "VALIDATION");

        const memberIds = await memberIdsOf(message.conversationId.toString());
        if (!memberIds?.includes(user.id)) return fail(ack, "FORBIDDEN");

        message.text = text;
        message.editedAt = new Date();
        await message.save();

        await Conversation.updateOne(
          { _id: message.conversationId, "lastMessage.messageId": message._id },
          { $set: { "lastMessage.text": previewText(text) } },
        );

        const dto = await serializedMessage(message._id);
        emitToMembers(server, memberIds, "message:updated", { message: dto });
        done(ack, { message: dto });
      } catch (error) {
        console.error("[socket] message:edit failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("message:delete", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`delete:${user.id}`, MUTATE_LIMIT.count, MUTATE_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = deleteMessageSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const message = await Message.findById(parsed.data.messageId);
        if (!message || message.deletedAt) return fail(ack, "NOT_FOUND");
        if (message.senderId.toString() !== user.id) return fail(ack, "FORBIDDEN");

        const memberIds = await memberIdsOf(message.conversationId.toString());
        if (!memberIds?.includes(user.id)) return fail(ack, "FORBIDDEN");

        message.deletedAt = new Date();
        message.text = "";
        message.mediaUrl = undefined;
        message.mediaPublicId = undefined;
        message.mediaMimeType = undefined;
        message.mediaBytes = undefined;
        message.mediaWidth = undefined;
        message.mediaHeight = undefined;
        message.mediaDurationMs = undefined;
        message.replyTo = undefined;
        message.set("reactions", []);
        await message.save();

        await Conversation.updateOne(
          { _id: message.conversationId, "lastMessage.messageId": message._id },
          { $set: { "lastMessage.text": "", "lastMessage.type": "text" } },
        );

        emitToMembers(server, memberIds, "message:deleted", {
          conversationId: message.conversationId.toString(),
          messageId: message._id.toString(),
        });
        done(ack, { messageId: message._id.toString() });
      } catch (error) {
        console.error("[socket] message:delete failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("message:react", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`react:${user.id}`, MUTATE_LIMIT.count, MUTATE_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = reactionSchema.safeParse(payload);
        if (!parsed.success || !isSingleEmoji(parsed.data.emoji)) {
          return fail(ack, "VALIDATION");
        }

        const message = await Message.findById(parsed.data.messageId);
        if (!message || message.deletedAt) return fail(ack, "NOT_FOUND");

        const memberIds = await memberIdsOf(message.conversationId.toString());
        if (!memberIds?.includes(user.id)) return fail(ack, "FORBIDDEN");

        const existing = message.reactions ?? [];
        const hadSame = existing.some(
          (reaction) =>
            reaction.userId.toString() === user.id && reaction.emoji === parsed.data.emoji,
        );
        const withoutUser = existing.filter((reaction) => reaction.userId.toString() !== user.id);

        message.set(
          "reactions",
          hadSame
            ? withoutUser
            : [...withoutUser, { userId: new Types.ObjectId(user.id), emoji: parsed.data.emoji }],
        );
        await message.save();

        const dto = await serializedMessage(message._id);
        emitToMembers(server, memberIds, "message:updated", { message: dto });
        done(ack, { message: dto });
      } catch (error) {
        console.error("[socket] message:react failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  socket.on("message:read", (payload, ack) => {
    void (async () => {
      try {
        if (!socketRateLimit(`read:${user.id}`, READ_LIMIT.count, READ_LIMIT.windowMs)) {
          return fail(ack, "RATE_LIMITED");
        }

        const parsed = readMessagesSchema.safeParse(payload);
        if (!parsed.success) return fail(ack, "VALIDATION");

        const memberIds = await memberIdsOf(parsed.data.conversationId);
        if (!memberIds) return fail(ack, "NOT_FOUND");
        if (!memberIds.includes(user.id)) return fail(ack, "FORBIDDEN");

        const target = parsed.data.messageId
          ? await Message.findOne({
              _id: parsed.data.messageId,
              conversationId: parsed.data.conversationId,
            })
              .select("_id createdAt")
              .lean()
          : await Message.findOne({ conversationId: parsed.data.conversationId })
              .sort({ createdAt: -1, _id: -1 })
              .select("_id createdAt")
              .lean();

        if (!target) return done(ack, { readAt: new Date().toISOString() });

        const readAt = new Date();
        await Message.updateMany(
          {
            conversationId: parsed.data.conversationId,
            senderId: { $ne: new Types.ObjectId(user.id) },
            deletedAt: null,
            createdAt: { $lte: target.createdAt },
            readBy: { $ne: new Types.ObjectId(user.id) },
          },
          { $addToSet: { readBy: new Types.ObjectId(user.id) } },
        );

        emitToMembers(server, memberIds, "message:read", {
          conversationId: parsed.data.conversationId,
          userId: user.id,
          messageId: target._id.toString(),
          readAt: readAt.toISOString(),
        });
        done(ack, { readAt: readAt.toISOString() });
      } catch (error) {
        console.error("[socket] message:read failed", error);
        fail(ack, "INTERNAL");
      }
    })();
  });

  for (const event of ["typing:start", "typing:stop"] as const) {
    socket.on(event, (payload) => {
      void (async () => {
        try {
          if (!socketRateLimit(`typing:${user.id}`, TYPING_LIMIT.count, TYPING_LIMIT.windowMs)) {
            return;
          }

          const parsed = typingSchema.safeParse(payload);
          if (!parsed.success) return;

          const memberIds = await memberIdsOf(parsed.data.conversationId);
          if (!memberIds?.includes(user.id)) return;

          emitToMembers(
            server,
            memberIds,
            "typing:update",
            {
              conversationId: parsed.data.conversationId,
              userId: user.id,
              displayName: user.displayName,
              isTyping: event === "typing:start",
            },
            user.id,
          );
        } catch (error) {
          console.error(`[socket] ${event} failed`, error);
        }
      })();
    });
  }
}
