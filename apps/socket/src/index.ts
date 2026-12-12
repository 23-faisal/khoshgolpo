import { createServer } from "node:http";
import { connectDatabase } from "@khoshgolpo/shared/server";

import { createApp, createSocketServer } from "./app.js";
import { env, socketSecret } from "./env.js";

if (!env.MONGODB_URI) {
  console.error("[khoshgolpo-socket] MONGODB_URI is required. Copy .env.example to .env.");
  process.exit(1);
}

if (!socketSecret()) {
  console.error("[khoshgolpo-socket] SOCKET_TOKEN_SECRET (or AUTH_SECRET) is required.");
  process.exit(1);
}

// Media validation compares the URL host/path against this cloud name, so an
// empty value silently rejects every image and voice note.
if (!env.CLOUDINARY_CLOUD_NAME) {
  console.warn(
    "[khoshgolpo-socket] CLOUDINARY_CLOUD_NAME is not set: image and voice messages will be rejected. Copy it from apps/web/.env.",
  );
}

await connectDatabase(env.MONGODB_URI);

const app = createApp();
const httpServer = createServer(app);

createSocketServer(httpServer);

httpServer.listen(env.PORT, () => {
  console.log(`[khoshgolpo-socket] listening on http://localhost:${env.PORT}`);
});

async function shutdown(): Promise<void> {
  httpServer.close();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
