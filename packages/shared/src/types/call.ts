import type { CallMode } from "./user";

export type CallStatus = "ringing" | "active" | "ended";
export type CallEndReason = "ended" | "declined" | "timeout" | "missed" | "failed";

export interface CallParticipantDTO {
  userId: string;
  displayName: string;
  joinedAt?: string;
  leftAt?: string;
}

export interface CallSessionDTO {
  id: string;
  conversationId: string;
  roomName: string;
  mode: CallMode;
  status: CallStatus;
  startedBy: string;
  startedByName: string;
  participants: CallParticipantDTO[];
  startedAt: string;
  answeredAt?: string;
  endedAt?: string;
  endedBy?: string;
  endReason?: CallEndReason;
}

export interface CallTokenDTO {
  token: string;
  url: string;
  roomName: string;
}

export interface CallHistoryEntry {
  id: string;
  conversationId: string;
  mode: CallMode;
  status: CallStatus;
  startedBy: string;
  startedByName: string;
  startedAt: string;
  answeredAt?: string;
  endedAt?: string;
  endReason?: CallEndReason;
  participantCount: number;
}
