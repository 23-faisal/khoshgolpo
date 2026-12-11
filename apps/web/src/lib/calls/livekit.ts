export interface LiveKitConfig {
  apiKey: string;
  apiSecret: string;
  url: string;
}

/**
 * LiveKit is optional until Phase 4 credentials are provided. The URL is read
 * at request time so it works in the single-container deployment, where
 * NEXT_PUBLIC_* values are not baked into the image at build time.
 */
export function liveKitConfig(
  env: Record<string, string | undefined> = process.env,
): LiveKitConfig | null {
  const apiKey = env.LIVEKIT_API_KEY?.trim();
  const apiSecret = env.LIVEKIT_API_SECRET?.trim();
  const url = (env.LIVEKIT_URL ?? env.NEXT_PUBLIC_LIVEKIT_URL)?.trim();

  if (!apiKey || !apiSecret || !url) return null;
  if (!url.startsWith("wss://") && !url.startsWith("ws://")) return null;

  return { apiKey, apiSecret, url };
}
