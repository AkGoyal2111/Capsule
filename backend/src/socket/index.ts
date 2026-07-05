import type { Server as HttpServer } from "node:http";
import { Server as SocketServer } from "socket.io";
import { createRedisConnection } from "../config/redis.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { SUBMISSION_CHANNEL, roomFor, type SubmissionUpdate } from "./events.js";

/**
 * Attach a Socket.io server to the HTTP server and bridge submission updates
 * published by the worker (over Redis pub/sub) to subscribed browser clients.
 *
 * Clients join a per-submission room by emitting `submission:subscribe`.
 */
export function attachSocket(httpServer: HttpServer): SocketServer {
  const io = new SocketServer(httpServer, {
    cors: { origin: env.corsOrigin, methods: ["GET", "POST"] },
  });

  io.on("connection", (socket) => {
    socket.on("submission:subscribe", (payload: { submissionId?: string }) => {
      const id = payload?.submissionId;
      if (typeof id === "string" && id) socket.join(roomFor(id));
    });
    socket.on("submission:unsubscribe", (payload: { submissionId?: string }) => {
      const id = payload?.submissionId;
      if (typeof id === "string" && id) socket.leave(roomFor(id));
    });
  });

  const subscriber = createRedisConnection();
  subscriber.subscribe(SUBMISSION_CHANNEL).catch((err) => {
    logger.error("Failed to subscribe to submission channel", { err: String(err) });
  });
  subscriber.on("message", (_channel, raw) => {
    try {
      const update = JSON.parse(raw) as SubmissionUpdate;
      io.to(roomFor(update.id)).emit("submission:update", update);
    } catch (err) {
      logger.warn("Bad submission update payload", { err: String(err) });
    }
  });

  logger.info("Socket.io attached");
  return io;
}
