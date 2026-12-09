"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { MessageDTO } from "@khoshgolpo/shared";
import { useEffect } from "react";

import {
  appendMessage,
  applyDeletedMessageToConversations,
  applyMessageUpdateToConversations,
  applyNewMessageToConversations,
  applyReadReceipt,
  chatKeys,
  flattenMessages,
  removeMessage,
  replaceMessage,
  type ConversationsData,
  type MessagesData,
} from "@/lib/chat/cache";
import { getChatSocket } from "@/lib/chat/socket";
import { useChatStore } from "@/lib/chat/store";

export function useChatSocket(currentUserId: string): void {
  const queryClient = useQueryClient();
  const setConnectionState = useChatStore((state) => state.setConnectionState);
  const setPresence = useChatStore((state) => state.setPresence);
  const setPresenceSnapshot = useChatStore((state) => state.setPresenceSnapshot);
  const setTyping = useChatStore((state) => state.setTyping);
  const pruneTyping = useChatStore((state) => state.pruneTyping);

  useEffect(() => {
    const socket = getChatSocket();

    const onConnect = () => {
      setConnectionState("connected");
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
      const active = useChatStore.getState().activeConversationId;
      if (active) {
        void queryClient.invalidateQueries({ queryKey: chatKeys.messages(active) });
      }
    };

    const onDisconnect = () => setConnectionState("disconnected");
    const onConnectError = () => setConnectionState("disconnected");
    const onReady = () => setConnectionState("connected");

    const onNewMessage = ({ message }: { message: MessageDTO }) => {
      const active = useChatStore.getState().activeConversationId;

      queryClient.setQueryData<MessagesData>(chatKeys.messages(message.conversationId), (data) =>
        appendMessage(data, message),
      );

      queryClient.setQueryData<ConversationsData>(chatKeys.conversations, (data) =>
        applyNewMessageToConversations(data, message, currentUserId, active),
      );

      const conversations = queryClient.getQueryData<ConversationsData>(chatKeys.conversations);
      if (
        conversations &&
        !conversations.conversations.some((c) => c.id === message.conversationId)
      ) {
        void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
      }

      if (
        active === message.conversationId &&
        message.senderId !== currentUserId &&
        document.visibilityState === "visible"
      ) {
        socket.emit("message:read", {
          conversationId: message.conversationId,
          messageId: message.id,
        });
      }
    };

    const onUpdatedMessage = ({ message }: { message: MessageDTO }) => {
      queryClient.setQueryData<MessagesData>(chatKeys.messages(message.conversationId), (data) =>
        replaceMessage(data, message),
      );
      queryClient.setQueryData<ConversationsData>(chatKeys.conversations, (data) =>
        applyMessageUpdateToConversations(data, message),
      );
    };

    const onDeletedMessage = ({
      conversationId,
      messageId,
    }: {
      conversationId: string;
      messageId: string;
    }) => {
      queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (data) =>
        removeMessage(data, conversationId, messageId),
      );
      queryClient.setQueryData<ConversationsData>(chatKeys.conversations, (data) =>
        applyDeletedMessageToConversations(data, conversationId, messageId),
      );
    };

    const onRead = ({
      conversationId,
      userId,
      messageId,
    }: {
      conversationId: string;
      userId: string;
      messageId: string;
    }) => {
      const data = queryClient.getQueryData<MessagesData>(chatKeys.messages(conversationId));
      const target = flattenMessages(data).find((message) => message.id === messageId);
      if (!target) return;

      queryClient.setQueryData<MessagesData>(chatKeys.messages(conversationId), (current) =>
        applyReadReceipt(current, userId, target.createdAt),
      );
    };

    const onTyping = ({
      conversationId,
      userId,
      displayName,
      isTyping,
    }: {
      conversationId: string;
      userId: string;
      displayName: string;
      isTyping: boolean;
    }) => {
      if (userId === currentUserId) return;
      setTyping(conversationId, userId, displayName, isTyping);
    };

    const onPresence = ({
      userId,
      online,
    }: {
      userId: string;
      online: boolean;
      lastSeen?: string;
    }) => setPresence(userId, online);

    const onPresenceSnapshot = ({ userIds }: { userIds: string[] }) => setPresenceSnapshot(userIds);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("server:ready", onReady);
    socket.on("message:new", onNewMessage);
    socket.on("message:updated", onUpdatedMessage);
    socket.on("message:deleted", onDeletedMessage);
    socket.on("message:read", onRead);
    socket.on("typing:update", onTyping);
    socket.on("presence:update", onPresence);
    socket.on("presence:snapshot", onPresenceSnapshot);

    if (!socket.connected) {
      setConnectionState("connecting");
      socket.connect();
    }

    const pruneTimer = window.setInterval(() => pruneTyping(Date.now()), 2_000);

    return () => {
      window.clearInterval(pruneTimer);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("server:ready", onReady);
      socket.off("message:new", onNewMessage);
      socket.off("message:updated", onUpdatedMessage);
      socket.off("message:deleted", onDeletedMessage);
      socket.off("message:read", onRead);
      socket.off("typing:update", onTyping);
      socket.off("presence:update", onPresence);
      socket.off("presence:snapshot", onPresenceSnapshot);
    };
  }, [
    currentUserId,
    pruneTyping,
    queryClient,
    setConnectionState,
    setPresence,
    setPresenceSnapshot,
    setTyping,
  ]);
}
