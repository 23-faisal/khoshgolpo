import { createServer } from "node:http";

import { createApp, createSocketServer } from "./app.js";
import { env } from "./env.js";

const app = createApp();
const httpServer = createServer(app);

createSocketServer(httpServer);

httpServer.listen(env.PORT, () => {
  console.log(`[khoshgolpo-socket] listening on http://localhost:${env.PORT}`);
});
