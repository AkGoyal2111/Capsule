import { Redis } from "ioredis";
import rateLimit from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

/**
 * Per-IP rate limit for submission creation, backed by Redis (already a hard
 * dependency) rather than in-memory — so the limit holds even with multiple
 * API instances behind a load balancer, and survives process restarts.
 *
 * Submissions are the expensive path: each one spins up a real Docker
 * container. BullMQ smooths *execution* concurrency, but nothing upstream of
 * it stops a client from enqueueing faster than workers can drain — that
 * starves every other user of queue and worker capacity. This is admission
 * control for that specific cost, not a generic API shield.
 *
 * This uses its own Redis connection rather than the shared BullMQ one
 * (`config/redis.ts`), which sets `maxRetriesPerRequest: null` and queues
 * commands indefinitely while disconnected — correct for a worker that must
 * never drop a job, but fatal here: it would make every rate-limited request
 * *hang* (not fail) for as long as Redis is unreachable. `enableOfflineQueue:
 * false` + a bounded retry strategy make this connection fail fast instead,
 * and `passOnStoreError: true` lets requests through if the store is down —
 * a rate limiter should never be a harder single point of failure than the
 * thing it protects.
 */
const redisClient = new Redis({
  host: env.redis.host,
  port: env.redis.port,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
  retryStrategy: (times) => (times > 5 ? null : Math.min(times * 200, 2000)),
  lazyConnect: false,
});
redisClient.on("error", (err) => {
  logger.warn("Rate limit Redis connection error — failing open", { err: err.message });
});

function sendCommand(...args: string[]): Promise<RedisReply> {
  return redisClient.call(...(args as [string, ...string[]])) as Promise<RedisReply>;
}

export const submissionRateLimit = rateLimit({
  windowMs: env.rateLimit.submissionWindowMs,
  limit: env.rateLimit.submissionMax,
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  message: { error: "Too many submissions — please slow down and try again shortly." },
  store: new RedisStore({ prefix: "capsule:rl:submissions:", sendCommand }),
});

/** Looser limit for problem creation — an authoring action, not the hot path. */
export const problemRateLimit = rateLimit({
  windowMs: env.rateLimit.problemWindowMs,
  limit: env.rateLimit.problemMax,
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  message: { error: "Too many problem creations — please slow down and try again shortly." },
  store: new RedisStore({ prefix: "capsule:rl:problems:", sendCommand }),
});
