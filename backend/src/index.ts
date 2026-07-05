import { createServer } from "node:http";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { attachSocket } from "./socket/index.js";
import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";

/**
 * API entry point. Serves the REST API and the Socket.io endpoint. Submission
 * judging happens in a separate worker process (`npm run worker`).
 */
async function main() {
  await connectDatabase();

  const app = createApp();
  const httpServer = createServer(app);
  attachSocket(httpServer);

  httpServer.listen(env.port, () => {
    logger.info("API listening", { port: env.port, env: env.nodeEnv });
  });

  const shutdown = () => {
    logger.info("API shutting down");
    httpServer.close(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  logger.error("Failed to start API", { err: String(err) });
  process.exit(1);
});
