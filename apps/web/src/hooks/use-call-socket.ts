"use client";

import type { CallSessionDTO } from "@khoshgolpo/shared";
import { useEffect } from "react";

import { getChatSocket } from "@/lib/chat/socket";
import { useCallStore } from "@/lib/calls/store";

export function useCallSocket(): void {
  useEffect(() => {
    const socket = getChatSocket();
    const store = useCallStore.getState();

    const onIncoming = ({ call }: { call: CallSessionDTO }) => store.receiveIncoming(call);
    const onAccepted = ({ call }: { call: CallSessionDTO }) => store.markAccepted(call);
    const onUpdated = ({ call }: { call: CallSessionDTO }) => store.updateCall(call);
    const onEnded = ({ callId, reason }: { callId: string; reason: string }) =>
      store.markEnded(callId, reason);
    const onRemoved = ({ callId }: { callId: string }) => store.markRemoved(callId);

    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:updated", onUpdated);
    socket.on("call:ended", onEnded);
    socket.on("call:removed", onRemoved);

    return () => {
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:updated", onUpdated);
      socket.off("call:ended", onEnded);
      socket.off("call:removed", onRemoved);
    };
  }, []);
}
