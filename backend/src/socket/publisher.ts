import { createRedisConnection } from "../config/redis.js";
import { SUBMISSION_CHANNEL, type SubmissionUpdate } from "./events.js";

/**
 * Publishes submission updates from the worker process. The API process
 * subscribes to the same Redis channel and relays updates to Socket.io clients.
 * A dedicated connection is used because a subscriber connection cannot publish.
 */
let publisher: ReturnType<typeof createRedisConnection> | null = null;

function client() {
  if (!publisher) publisher = createRedisConnection();
  return publisher;
}

export async function publishSubmissionUpdate(update: SubmissionUpdate): Promise<void> {
  await client().publish(SUBMISSION_CHANNEL, JSON.stringify(update));
}

export async function closePublisher(): Promise<void> {
  if (publisher) {
    await publisher.quit();
    publisher = null;
  }
}
