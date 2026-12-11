import { spawn } from "node:child_process";
import path from "node:path";

import { MongoMemoryServer } from "mongodb-memory-server";

process.env.MONGOMS_VERSION ??= "8.2.6";

const port = Number(process.env.E2E_PORT ?? 3100);
const socketPort = Number(process.env.E2E_SOCKET_PORT ?? 4100);
const baseUrl = `http://127.0.0.1:${port}`;
const socketUrl = `http://127.0.0.1:${socketPort}`;
const repoRoot = path.join(process.cwd(), "..", "..");
const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const tsxBin = path.join(repoRoot, "apps", "socket", "node_modules", ".bin", "tsx");

const secret = "khoshgolpo-e2e-secret-khoshgolpo-e2e-secret";

const mongod = await MongoMemoryServer.create();
const env = {
  ...process.env,
  MONGODB_URI: mongod.getUri("khoshgolpo_e2e"),
  AUTH_SECRET: secret,
  SOCKET_TOKEN_SECRET: secret,
  AUTH_URL: baseUrl,
  AUTH_TRUST_HOST: "true",
  NEXT_PUBLIC_APP_URL: baseUrl,
  NEXT_PUBLIC_SOCKET_URL: socketUrl,
  CLIENT_ORIGIN: baseUrl,
  RATE_LIMIT_DISABLED: "1",
};

// Calls are tested without LiveKit: the call UI must report a clear
// "not configured" state instead of joining a real room. Strip any developer
// credentials so the result does not depend on the local environment.
delete env.LIVEKIT_API_KEY;
delete env.LIVEKIT_API_SECRET;
delete env.LIVEKIT_URL;
delete env.NEXT_PUBLIC_LIVEKIT_URL;

function runNext(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [nextBin, ...args], { env, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`next ${args.join(" ")} exited with code ${code}`));
    });
  });
}

async function waitForSocket(timeoutMs = 30_000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(`${socketUrl}/health`);
      if (response.ok) return;
    } catch {
      // The socket server is still booting.
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error("Socket server did not become healthy in time.");
}

await runNext(["build"]);

const socketServer = spawn(tsxBin, ["apps/socket/src/index.ts"], {
  cwd: repoRoot,
  env: { ...env, PORT: String(socketPort) },
  stdio: "inherit",
});

await waitForSocket();

const server = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
  env,
  stdio: "inherit",
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  server.kill(signal);
  socketServer.kill(signal);
  await mongod.stop();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

socketServer.on("exit", async (code) => {
  if (!shuttingDown) {
    console.error(`socket server exited with code ${code}`);
    await mongod.stop();
    process.exit(1);
  }
});

server.on("error", async (error) => {
  console.error(error);
  socketServer.kill("SIGTERM");
  await mongod.stop();
  process.exit(1);
});

server.on("exit", async (code) => {
  if (!shuttingDown) {
    socketServer.kill("SIGTERM");
    await mongod.stop();
    process.exit(code ?? 0);
  }
});
