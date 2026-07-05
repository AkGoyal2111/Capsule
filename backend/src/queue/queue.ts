import { Queue } from "bullmq";
import { redisConnectionOptions } from "../config/redis.js";

export const SUBMISSION_QUEUE = "capsule-submissions";

export interface SubmissionJobData {
  submissionId: string;
}

/** Producer-side queue handle used by the API to enqueue submissions. */
export const submissionQueue = new Queue<SubmissionJobData>(SUBMISSION_QUEUE, {
  connection: redisConnectionOptions,
  defaultJobOptions: {
    attempts: 1, // judging is not idempotent to retry blindly; surface failures
    removeOnComplete: 1000,
    removeOnFail: 1000,
  },
});

export async function enqueueSubmission(submissionId: string): Promise<void> {
  await submissionQueue.add(
    "judge",
    { submissionId },
    { jobId: submissionId } // dedupe: one job per submission
  );
}
