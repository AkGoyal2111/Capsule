import { Submission, type SubmissionDoc } from "../models/Submission.js";
import { Problem } from "../models/Problem.js";
import { TestCase } from "../models/TestCase.js";
import { getLanguage } from "../config/languages.js";
import { Verdict, type LanguageId, type TestCaseResult } from "../types/index.js";
import { Sandbox, CompilationError, defaultLimits, type ExecLimits } from "../executor/docker.executor.js";
import { evaluateRun, aggregateVerdict } from "../executor/evaluator.js";
import { toSubmissionUpdate, type SubmissionUpdate } from "../socket/events.js";
import { logger } from "../utils/logger.js";

export type UpdateSink = (update: SubmissionUpdate) => Promise<void> | void;

/**
 * Judge a single submission end-to-end:
 *   load → Running → compile → run each test case → aggregate → persist.
 *
 * `onUpdate` is invoked after every persisted state transition so callers can
 * stream progress (the worker forwards these to Socket.io via Redis).
 */
export async function judgeSubmission(submissionId: string, onUpdate: UpdateSink): Promise<Verdict> {
  const submission = await Submission.findById(submissionId);
  if (!submission) throw new Error(`Submission ${submissionId} not found`);

  const problem = await Problem.findById(submission.problem);
  if (!problem) return fail(submission, onUpdate, "Problem no longer exists");

  const testCases = await TestCase.find({ problem: problem._id }).sort({ order: 1, _id: 1 });
  if (testCases.length === 0) return fail(submission, onUpdate, "Problem has no test cases");

  const lang = getLanguage(submission.language as LanguageId);
  const limits: ExecLimits = {
    ...defaultLimits(),
    timeLimitMs: problem.timeLimitMs,
    memoryLimitMb: problem.memoryLimitMb,
  };

  submission.status = Verdict.Running;
  submission.startedAt = new Date();
  submission.totalCount = testCases.length;
  await submission.save();
  await emit(submission, onUpdate);

  const sandbox = new Sandbox(lang, limits);
  try {
    await sandbox.create();
    await sandbox.writeSource(submission.source);
    await sandbox.compile();

    const results: TestCaseResult[] = [];
    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      const outcome = await sandbox.run(tc.input);
      const result = evaluateRun(i, outcome, tc.expectedOutput, {
        hidden: !tc.sample,
        memoryLimitKb: problem.memoryLimitMb * 1024,
      });
      results.push(result);

      submission.results = results as typeof submission.results;
      submission.passedCount = results.filter((r) => r.verdict === Verdict.Accepted).length;
      submission.maxTimeMs = Math.max(submission.maxTimeMs, result.timeMs);
      submission.maxMemoryKb = Math.max(submission.maxMemoryKb, result.memoryKb);
      await submission.save();
      await emit(submission, onUpdate);

      // Short-circuit: stop at the first failing case (standard judge behavior).
      if (result.verdict !== Verdict.Accepted) break;
    }

    const verdict = aggregateVerdict(results);
    return finalize(submission, onUpdate, verdict, verdictMessage(verdict, results));
  } catch (err) {
    if (err instanceof CompilationError) {
      return finalize(submission, onUpdate, Verdict.CompilationError, err.message);
    }
    const detail = err instanceof Error ? err.message : String(err);
    logger.error("Judge failed", { submissionId, err: detail });
    return finalize(submission, onUpdate, Verdict.InternalError, `Internal judging error: ${detail}`);
  } finally {
    await sandbox.destroy();
  }
}

function verdictMessage(verdict: Verdict, results: TestCaseResult[]): string | undefined {
  if (verdict === Verdict.Accepted) return undefined;
  const failing = results.find((r) => r.verdict !== Verdict.Accepted);
  const at = failing ? ` on test ${failing.index + 1}` : "";
  return failing?.message ? `${verdict}${at}: ${failing.message}` : `${verdict}${at}`;
}

async function finalize(
  submission: SubmissionDoc,
  onUpdate: UpdateSink,
  verdict: Verdict,
  message?: string
): Promise<Verdict> {
  submission.status = verdict;
  submission.message = message;
  submission.finishedAt = new Date();
  await submission.save();
  await emit(submission, onUpdate);
  return verdict;
}

async function fail(
  submission: SubmissionDoc,
  onUpdate: UpdateSink,
  message: string
): Promise<Verdict> {
  return finalize(submission, onUpdate, Verdict.InternalError, message);
}

async function emit(submission: SubmissionDoc, onUpdate: UpdateSink): Promise<void> {
  await onUpdate(toSubmissionUpdate(submission));
}
