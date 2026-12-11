import { liveKitConfig } from "@khoshgolpo/shared/server";
import { RoomServiceClient } from "livekit-server-sdk";

/**
 * Disconnects a participant from the LiveKit room. Best effort: the call log is
 * the source of truth, so a LiveKit error should not fail the moderation action.
 */
export async function removeLiveKitParticipant(roomName: string, identity: string): Promise<void> {
  const config = liveKitConfig();
  if (!config) return;

  try {
    const client = new RoomServiceClient(config.apiUrl, config.apiKey, config.apiSecret);
    await client.removeParticipant(roomName, identity);
  } catch (error) {
    console.error("[socket] could not remove participant from LiveKit", error);
  }
}
