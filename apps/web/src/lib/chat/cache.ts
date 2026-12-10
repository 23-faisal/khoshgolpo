import type { InfiniteData } from "@tanstack/react-query";
import type { ConversationDTO, MessageDTO, MessagePage } from "@khoshgolpo/shared";

export type MessagesData = InfiniteData<MessagePage, string | null>;
export interface ConversationsData {
  conversations: ConversationDTO[];
}

export const chatKeys = {
  conversations: ["conversations"] as const,
  messages: (conversationId: string) => ["messages", conversationId] as const,
  userSearch: (query: string) => ["user-search", query] as const,
  messageSearch: (conversationId: string, query: string) =>
    ["message-search", conversationId, query] as const,
};

export function flattenMessages(data: MessagesData | undefined): MessageDTO[] {
  if (!data) return [];
  return [...data.pages].reverse().flatMap((page) => page.messages);
}

export function appendMessage(
  data: MessagesData | undefined,
  message: MessageDTO,
): MessagesData | undefined {
  if (!data) return data;

  const pages = data.pages.map((page, index) => {
    if (index !== 0) return page;

    const messages = page.messages.filter(
      (existing) =>
        existing.id !== message.id && !(message.clientId && existing.clientId === message.clientId),
    );

    return { ...page, messages: [...messages, message] };
  });

  return { ...data, pages };
}

export function replaceMessage(
  data: MessagesData | undefined,
  message: MessageDTO,
): MessagesData | undefined {
  if (!data) return data;

  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      messages: page.messages.map((existing) =>
        existing.id === message.id || (message.clientId && existing.clientId === message.clientId)
          ? message
          : existing,
      ),
    })),
  };
}

export function removeMessage(
  data: MessagesData | undefined,
  conversationId: string,
  messageId: string,
): MessagesData | undefined {
  if (!data) return data;

  const marker = new Date().toISOString();

  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      messages: page.messages.map((message) =>
        message.id === messageId
          ? {
              ...message,
              text: "",
              mediaUrl: undefined,
              mediaWidth: undefined,
              mediaHeight: undefined,
              mediaDurationMs: undefined,
              replyTo: undefined,
              reactions: [],
              deletedAt: marker,
              conversationId,
            }
          : message,
      ),
    })),
  };
}

export function dropMessage(
  data: MessagesData | undefined,
  messageId: string,
): MessagesData | undefined {
  if (!data) return data;

  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      messages: page.messages.filter((message) => message.id !== messageId),
    })),
  };
}

export function applyReadReceipt(
  data: MessagesData | undefined,
  readerId: string,
  targetCreatedAt: string,
): MessagesData | undefined {
  if (!data) return data;

  const target = new Date(targetCreatedAt).getTime();

  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      messages: page.messages.map((message) => {
        if (message.senderId === readerId) return message;
        if (new Date(message.createdAt).getTime() > target) return message;
        if (message.readBy.includes(readerId)) return message;
        return { ...message, readBy: [...message.readBy, readerId] };
      }),
    })),
  };
}

export function applyNewMessageToConversations(
  data: ConversationsData | undefined,
  message: MessageDTO,
  currentUserId: string,
  activeConversationId: string | null,
): ConversationsData | undefined {
  if (!data) return data;

  const existing = data.conversations.find(
    (conversation) => conversation.id === message.conversationId,
  );
  if (!existing) return data;

  const isActive = activeConversationId === message.conversationId;
  const fromMe = message.senderId === currentUserId;

  const updated: ConversationDTO = {
    ...existing,
    lastMessage: {
      id: message.id,
      senderId: message.senderId,
      senderName: message.senderName,
      type: message.type,
      text: message.text,
      createdAt: message.createdAt,
    },
    unreadCount: isActive || fromMe ? 0 : existing.unreadCount + 1,
    updatedAt: message.createdAt,
  };

  return {
    conversations: [
      updated,
      ...data.conversations.filter((conversation) => conversation.id !== updated.id),
    ],
  };
}

export function applyMessageUpdateToConversations(
  data: ConversationsData | undefined,
  message: MessageDTO,
): ConversationsData | undefined {
  if (!data) return data;

  return {
    ...data,
    conversations: data.conversations.map((conversation) => {
      if (conversation.id !== message.conversationId) return conversation;
      if (conversation.lastMessage?.id !== message.id) return conversation;

      return {
        ...conversation,
        lastMessage: {
          id: message.id,
          senderId: message.senderId,
          senderName: message.senderName,
          type: message.type,
          text: message.text,
          createdAt: message.createdAt,
        },
      };
    }),
  };
}

export function applyDeletedMessageToConversations(
  data: ConversationsData | undefined,
  conversationId: string,
  messageId: string,
): ConversationsData | undefined {
  if (!data) return data;

  return {
    ...data,
    conversations: data.conversations.map((conversation) => {
      if (conversation.id !== conversationId) return conversation;
      if (conversation.lastMessage?.id !== messageId) return conversation;

      return {
        ...conversation,
        lastMessage: {
          ...conversation.lastMessage,
          type: "text",
          text: "",
        },
      };
    }),
  };
}

export function clearUnread(
  data: ConversationsData | undefined,
  conversationId: string,
): ConversationsData | undefined {
  if (!data) return data;

  return {
    ...data,
    conversations: data.conversations.map((conversation) =>
      conversation.id === conversationId ? { ...conversation, unreadCount: 0 } : conversation,
    ),
  };
}
