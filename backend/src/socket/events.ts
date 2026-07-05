import type { SubmissionDoc } from "../models/Submission.js";

/** Channel used to fan submission updates from the worker to the API process. */
export const SUBMISSION_CHANNEL = "capsule:submission-updates";

/** Shape broadcast to clients over Socket.io (and across the Redis bridge). */
export interface SubmissionUpdate {
  id: string;
  problem: string;
  language: string;
  status: string;
  passedCount: number;
  totalCount: number;
  maxTimeMs: number;
  maxMemoryKb: number;
  message?: string;
  results: Array<{
    index: number;
    verdict: string;
    timeMs: number;
    memoryKb: number;
    message?: string;
  }>;
}

export function toSubmissionUpdate(sub: SubmissionDoc): SubmissionUpdate {
  return {
    id: String(sub._id),
    problem: String(sub.problem),
    language: sub.language,
    status: sub.status,
    passedCount: sub.passedCount,
    totalCount: sub.totalCount,
    maxTimeMs: sub.maxTimeMs,
    maxMemoryKb: sub.maxMemoryKb,
    message: sub.message ?? undefined,
    results: (sub.results ?? []).map((r) => ({
      index: r.index,
      verdict: r.verdict,
      timeMs: r.timeMs,
      memoryKb: r.memoryKb,
      message: r.message ?? undefined,
    })),
  };
}

export function roomFor(submissionId: string): string {
  return `submission:${submissionId}`;
}
