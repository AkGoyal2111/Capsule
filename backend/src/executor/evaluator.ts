import { Verdict, type RunOutcome, type TestCaseResult } from "../types/index.js";

/**
 * Normalize program output for comparison against expected output.
 *
 * Judges typically ignore trailing whitespace on each line and any trailing
 * blank lines, but preserve meaningful internal structure. We:
 *   - normalize CRLF/CR to LF,
 *   - strip trailing spaces/tabs from every line,
 *   - drop trailing empty lines.
 */
export function normalizeOutput(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n+$/g, "");
}

/**
 * Turn the raw outcome of running a program on one test case into a verdict.
 * This is pure and free of Docker/Mongo concerns so it can be unit tested.
 */
export function evaluateRun(
  index: number,
  outcome: RunOutcome,
  expectedOutput: string,
  opts: { hidden: boolean; memoryLimitKb?: number }
): TestCaseResult {
  const base = { index, timeMs: outcome.timeMs, memoryKb: outcome.memoryKb };

  // MLE either when the kernel OOM-killed the process, or when the measured peak
  // memory exceeded the limit even if the process happened to exit on its own.
  const overMemoryLimit =
    opts.memoryLimitKb !== undefined && outcome.memoryKb > opts.memoryLimitKb;
  if (outcome.oomKilled || overMemoryLimit) {
    return { ...base, verdict: Verdict.MemoryLimitExceeded };
  }
  if (outcome.timedOut) {
    return { ...base, verdict: Verdict.TimeLimitExceeded };
  }
  if (outcome.exitCode !== 0) {
    return {
      ...base,
      verdict: Verdict.RuntimeError,
      message: opts.hidden ? undefined : truncate(outcome.stderr || `Exited with code ${outcome.exitCode}`),
    };
  }

  const actual = normalizeOutput(outcome.stdout);
  const expected = normalizeOutput(expectedOutput);
  if (actual === expected) {
    return { ...base, verdict: Verdict.Accepted };
  }

  return {
    ...base,
    verdict: Verdict.WrongAnswer,
    message: opts.hidden ? undefined : diffPreview(expected, actual),
  };
}

/**
 * Aggregate per-test-case results into a single submission verdict.
 * The first non-accepted verdict (in test order) determines the outcome; if all
 * pass the submission is Accepted.
 */
export function aggregateVerdict(results: TestCaseResult[]): Verdict {
  if (results.length === 0) return Verdict.InternalError;
  const failing = results.find((r) => r.verdict !== Verdict.Accepted);
  return failing ? failing.verdict : Verdict.Accepted;
}

function truncate(text: string, max = 500): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max)}…` : trimmed;
}

function diffPreview(expected: string, actual: string): string {
  return truncate(`Expected:\n${expected}\n\nGot:\n${actual}`);
}
