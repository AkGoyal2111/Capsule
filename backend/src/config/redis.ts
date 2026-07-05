import { Redis } from "ioredis";
import { env } from "./env.js";

/**
 * BullMQ requires `maxRetriesPerRequest: null` on the connection it uses for
 * blocking commands. We expose a factory so the queue and worker each get their
 * own connection (BullMQ recommends not sharing a single client).
 */
export function createRedisConnection(): Redis {
  return new Redis({
    host: env.redis.host,
    port: env.redis.port,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
}

export const redisConnectionOptions = {
  host: env.redis.host,
  port: env.redis.port,
  maxRetriesPerRequest: null as null,
  enableReadyCheck: false,
};
