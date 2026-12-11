export interface LiveKitConfig {
  apiKey: string;
  apiSecret: string;
  /** WebSocket URL used by the browser client (wss://...). */
  url: string;
  /** HTTP API URL used by the server SDK (https://...). */
  apiUrl: string;
}

function apiUrlFor(url: string): string {
  if (url.startsWith("wss://")) return `https://${url.slice("wss://".length)}`;
  if (url.startsWith("ws://")) return `http://${url.slice("ws://".length)}`;
  return url;
}

/**
 * Reads LiveKit credentials at call time. They are optional so the app (and the
 * test suite) can run without calls configured; the token API reports a clear
 * error in that case. The URL is read at request time so the single-container
 * deployment does not depend on NEXT_PUBLIC_* build-time values.
 */
export function liveKitConfig(
  env: Record<string, string | undefined> = process.env,
): LiveKitConfig | null {
  const apiKey = env.LIVEKIT_API_KEY?.trim();
  const apiSecret = env.LIVEKIT_API_SECRET?.trim();
  const url = (env.LIVEKIT_URL ?? env.NEXT_PUBLIC_LIVEKIT_URL)?.trim();

  if (!apiKey || !apiSecret || !url) return null;
  if (!url.startsWith("wss://") && !url.startsWith("ws://")) return null;

  return { apiKey, apiSecret, url, apiUrl: apiUrlFor(url) };
}
