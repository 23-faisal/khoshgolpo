"use client";

import type { CallMode, CallSessionDTO } from "@khoshgolpo/shared";
import { create } from "zustand";

import { getChatSocket } from "@/lib/chat/socket";

export type CallNotice =
  "callEnded" | "callDeclined" | "noAnswer" | "connectionFailed" | "removedFromCall";

interface CallState {
  incoming: CallSessionDTO | null;
  outgoing: CallSessionDTO | null;
  outgoingPeerName: string | null;
  active: CallSessionDTO | null;
  /** Translation key suffix for a short banner, such as callEnded or noAnswer. */
  notice: CallNotice | null;
  /** Error code returned by the socket or the token API. */
  error: string | null;
  startCall: (conversationId: string, mode: CallMode, peerName: string) => void;
  acceptIncoming: () => void;
  declineIncoming: () => void;
  endActive: () => void;
  receiveIncoming: (call: CallSessionDTO) => void;
  markAccepted: (call: CallSessionDTO) => void;
  updateCall: (call: CallSessionDTO) => void;
  markEnded: (callId: string, reason: string) => void;
  markRemoved: (callId: string) => void;
  removeParticipant: (userId: string) => void;
  clearError: () => void;
  clearNotice: () => void;
}

function reasonNotice(reason: string): CallNotice {
  if (reason === "declined") return "callDeclined";
  if (reason === "timeout" || reason === "missed") return "noAnswer";
  if (reason === "failed") return "connectionFailed";
  return "callEnded";
}

export const useCallStore = create<CallState>((set, get) => ({
  incoming: null,
  outgoing: null,
  outgoingPeerName: null,
  active: null,
  notice: null,
  error: null,

  startCall: (conversationId, mode, peerName) => {
    const socket = getChatSocket();
    if (!socket.connected) {
      set({ error: "CONNECTION" });
      return;
    }

    set({ error: null, notice: null });
    socket.emit("call:start", { conversationId, mode }, (ack) => {
      if (ack.ok) {
        const call = ack.data.call;

        // Group calls open the room immediately for the starter; direct calls
        // wait in the ringing dialog until the other side answers.
        set(
          call.conversationType === "group"
            ? { active: call, outgoing: null, outgoingPeerName: null, error: null, notice: null }
            : {
                outgoing: call,
                outgoingPeerName: peerName,
                error: null,
                notice: null,
              },
        );
      } else {
        set({ error: ack.error });
      }
    });
  },

  acceptIncoming: () => {
    const call = get().incoming;
    if (!call) return;

    getChatSocket().emit("call:answer", { callId: call.id }, (ack) => {
      if (ack.ok) {
        set({
          incoming: null,
          active: ack.data.call,
          error: null,
          notice: null,
        });
      } else {
        set({ incoming: null, error: ack.error });
      }
    });
  },

  declineIncoming: () => {
    const call = get().incoming;
    set({ incoming: null });
    if (!call) return;
    getChatSocket().emit("call:decline", { callId: call.id });
  },

  endActive: () => {
    const state = get();
    const call = state.active ?? state.outgoing;
    set({
      active: null,
      outgoing: null,
      outgoingPeerName: null,
      notice: "callEnded",
    });

    if (!call) return;

    // Leaving a group call keeps it running for the remaining participants.
    if (call.conversationType === "group") {
      getChatSocket().emit("call:leave", { callId: call.id });
    } else {
      getChatSocket().emit("call:end", { callId: call.id });
    }
  },

  receiveIncoming: (call) => {
    const state = get();

    // Busy: politely decline instead of stacking call dialogs.
    if (state.active || state.outgoing) {
      getChatSocket().emit("call:decline", { callId: call.id });
      return;
    }

    set({ incoming: call, error: null, notice: null });
  },

  markAccepted: (call) => {
    const state = get();
    if (state.outgoing?.id === call.id) {
      set({
        outgoing: null,
        outgoingPeerName: null,
        active: call,
        error: null,
      });
    } else if (state.active?.id === call.id) {
      set({ active: call });
    }
  },

  updateCall: (call) => {
    const state = get();
    if (state.active?.id === call.id) set({ active: call });
    else if (state.outgoing?.id === call.id) set({ outgoing: call });
    else if (state.incoming?.id === call.id) set({ incoming: call });
  },

  markEnded: (callId, reason) => {
    const state = get();
    const wasActive =
      state.active?.id === callId || state.outgoing?.id === callId || state.incoming?.id === callId;
    if (!wasActive) return;

    set({
      incoming: state.incoming?.id === callId ? null : state.incoming,
      active: state.active?.id === callId ? null : state.active,
      outgoing: state.outgoing?.id === callId ? null : state.outgoing,
      outgoingPeerName: state.outgoing?.id === callId ? null : state.outgoingPeerName,
      notice: reasonNotice(reason),
    });
  },

  markRemoved: (callId) => {
    const state = get();
    const wasInCall =
      state.active?.id === callId || state.outgoing?.id === callId || state.incoming?.id === callId;
    if (!wasInCall) return;

    set({
      incoming: null,
      active: null,
      outgoing: null,
      outgoingPeerName: null,
      notice: "removedFromCall",
    });
  },

  removeParticipant: (userId) => {
    const call = get().active;
    if (!call) return;

    getChatSocket().emit("call:remove", { callId: call.id, userId }, (ack) => {
      if (!ack.ok) set({ error: ack.error });
    });
  },

  clearError: () => set({ error: null }),
  clearNotice: () => set({ notice: null }),
}));
