import { Worker } from "bullmq";
import { redisConnectionOptions } from "../config/redis.js";
import { connectDatabase } from "../config/database.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { SUBMISSION_QUEUE, type SubmissionJobData } from "./queue.js";
import { judgeSubmission } from "../services/judge.service.js";
import { publishSubmissionUpdate, closePublisher } from "../socket/publisher.js";
import { isDockerAvailable } from "../executor/docker.executor.js";

/**
 * Standalone worker process. Consumes submission jobs, judges each in an
 * isolated Docker container, and publishes progress over Redis pub/sub so the
 * API process can relay it to Socket.io clients.
 */
async function main() {
  await connectDatabase();

  if (!(await isDockerAvailable())) {
    logger.warn("Docker daemon not reachable — submissions will fail until Docker is available");
  }

  const worker = new Worker<SubmissionJobData>(
    SUBMISSION_QUEUE,
    async (job) => {
      const { submissionId } = job.data;
      logger.info("Judging submission", { submissionId, jobId: job.id });
      const verdict = await judgeSubmission(submissionId, publishSubmissionUpdate);
      logger.info("Submission judged", { submissionId, verdict });
      return { verdict };
    },
    {
      connection: redisConnectionOptions,
      concurrency: env.workerConcurrency,
    }
  );

  worker.on("failed", (job, err) => {
    logger.error("Job failed", { jobId: job?.id, err: err.message });
  });

  logger.info("Worker started", { concurrency: env.workerConcurrency });

  const shutdown = async () => {
    logger.info("Worker shutting down");
    await worker.close();
    await closePublisher();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  logger.error("Worker crashed", { err: String(err) });
  process.exit(1);
});
