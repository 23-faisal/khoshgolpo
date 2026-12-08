import { spawn } from "node:child_process";
import path from "node:path";

import { MongoMemoryServer } from "mongodb-memory-server";

process.env.MONGOMS_VERSION ??= "8.2.6";

const port = Number(process.env.E2E_PORT ?? 3100);
const baseUrl = `http://127.0.0.1:${port}`;
const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");

const mongod = await MongoMemoryServer.create();
const env = {
  ...process.env,
  MONGODB_URI: mongod.getUri("khoshgolpo_e2e"),
  AUTH_SECRET: "khoshgolpo-e2e-secret-khoshgolpo-e2e-secret",
  AUTH_URL: baseUrl,
  AUTH_TRUST_HOST: "true",
  NEXT_PUBLIC_APP_URL: baseUrl,
  NEXT_PUBLIC_SOCKET_URL: "http://127.0.0.1:4000",
};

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

await runNext(["build"]);

const server = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
  env,
  stdio: "inherit",
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  server.kill(signal);
  await mongod.stop();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

server.on("error", async (error) => {
  console.error(error);
  await mongod.stop();
  process.exit(1);
});

server.on("exit", async (code) => {
  if (!shuttingDown) {
    await mongod.stop();
    process.exit(code ?? 0);
  }
});
