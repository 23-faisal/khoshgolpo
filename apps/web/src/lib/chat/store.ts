"use client";

import { create } from "zustand";

interface TypingEntry {
  displayName: string;
  expiresAt: number;
}

interface ChatState {
  activeConversationId: string | null;
  onlineUserIds: string[];
  typingByConversation: Record<string, Record<string, TypingEntry>>;
  connectionState: "connecting" | "connected" | "disconnected";
  setActiveConversation: (conversationId: string | null) => void;
  setPresenceSnapshot: (userIds: string[]) => void;
  setPresence: (userId: string, online: boolean) => void;
  setTyping: (
    conversationId: string,
    userId: string,
    displayName: string,
    isTyping: boolean,
  ) => void;
  setConnectionState: (state: ChatState["connectionState"]) => void;
  pruneTyping: (now: number) => void;
}

export const useChatStore = create<ChatState>((set) => ({
  activeConversationId: null,
  onlineUserIds: [],
  typingByConversation: {},
  connectionState: "connecting",

  setActiveConversation: (conversationId) => set({ activeConversationId: conversationId }),

  setPresenceSnapshot: (userIds) => set({ onlineUserIds: userIds }),

  setPresence: (userId, online) =>
    set((state) => {
      const others = state.onlineUserIds.filter((id) => id !== userId);
      return { onlineUserIds: online ? [...others, userId] : others };
    }),

  setTyping: (conversationId, userId, displayName, isTyping) =>
    set((state) => {
      const conversation = { ...(state.typingByConversation[conversationId] ?? {}) };

      if (isTyping) {
        conversation[userId] = { displayName, expiresAt: Date.now() + 6_000 };
      } else {
        delete conversation[userId];
      }

      return {
        typingByConversation: {
          ...state.typingByConversation,
          [conversationId]: conversation,
        },
      };
    }),

  setConnectionState: (connectionState) => set({ connectionState }),

  pruneTyping: (now) =>
    set((state) => {
      let changed = false;
      const next: ChatState["typingByConversation"] = {};

      for (const [conversationId, users] of Object.entries(state.typingByConversation)) {
        const alive = Object.fromEntries(
          Object.entries(users).filter(([, entry]) => entry.expiresAt > now),
        );

        if (Object.keys(alive).length !== Object.keys(users).length) changed = true;
        if (Object.keys(alive).length > 0) next[conversationId] = alive;
      }

      return changed ? { typingByConversation: next } : {};
    }),
}));
