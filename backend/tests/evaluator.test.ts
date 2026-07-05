import { describe, it, expect } from "vitest";
import { normalizeOutput, evaluateRun, aggregateVerdict } from "../src/executor/evaluator.js";
import { Verdict, type RunOutcome } from "../src/types/index.js";

function outcome(partial: Partial<RunOutcome>): RunOutcome {
  return {
    stdout: "",
    stderr: "",
    exitCode: 0,
    timedOut: false,
    oomKilled: false,
    timeMs: 12,
    memoryKb: 2048,
    ...partial,
  };
}

describe("normalizeOutput", () => {
  it("normalizes CRLF and trims trailing whitespace/newlines", () => {
    expect(normalizeOutput("5\r\n")).toBe("5");
    expect(normalizeOutput("a \nb\t\n\n\n")).toBe("a\nb");
  });

  it("preserves meaningful internal blank lines", () => {
    expect(normalizeOutput("a\n\nb\n")).toBe("a\n\nb");
  });
});

describe("evaluateRun", () => {
  it("returns Accepted when normalized output matches", () => {
    const r = evaluateRun(0, outcome({ stdout: "5\n" }), "5", { hidden: false });
    expect(r.verdict).toBe(Verdict.Accepted);
  });

  it("returns Wrong Answer with a diff for sample cases", () => {
    const r = evaluateRun(0, outcome({ stdout: "4\n" }), "5", { hidden: false });
    expect(r.verdict).toBe(Verdict.WrongAnswer);
    expect(r.message).toContain("Expected");
  });

  it("hides diff details for hidden cases", () => {
    const r = evaluateRun(0, outcome({ stdout: "4\n" }), "5", { hidden: true });
    expect(r.verdict).toBe(Verdict.WrongAnswer);
    expect(r.message).toBeUndefined();
  });

  it("maps timeouts to Time Limit Exceeded", () => {
    const r = evaluateRun(0, outcome({ timedOut: true, exitCode: 124 }), "5", { hidden: false });
    expect(r.verdict).toBe(Verdict.TimeLimitExceeded);
  });

  it("maps OOM kills to Memory Limit Exceeded", () => {
    const r = evaluateRun(0, outcome({ oomKilled: true, exitCode: 137 }), "5", { hidden: false });
    expect(r.verdict).toBe(Verdict.MemoryLimitExceeded);
  });

  it("maps peak memory over the limit to MLE even without an OOM kill", () => {
    const r = evaluateRun(0, outcome({ stdout: "5\n", memoryKb: 300_000 }), "5", {
      hidden: false,
      memoryLimitKb: 256 * 1024,
    });
    expect(r.verdict).toBe(Verdict.MemoryLimitExceeded);
  });

  it("stays Accepted when memory is under the limit", () => {
    const r = evaluateRun(0, outcome({ stdout: "5\n", memoryKb: 10_000 }), "5", {
      hidden: false,
      memoryLimitKb: 256 * 1024,
    });
    expect(r.verdict).toBe(Verdict.Accepted);
  });

  it("maps non-zero exit codes to Runtime Error", () => {
    const r = evaluateRun(0, outcome({ exitCode: 1, stderr: "boom" }), "5", { hidden: false });
    expect(r.verdict).toBe(Verdict.RuntimeError);
    expect(r.message).toContain("boom");
  });

  it("prioritizes OOM over timeout when both are set", () => {
    const r = evaluateRun(0, outcome({ oomKilled: true, timedOut: true }), "5", { hidden: false });
    expect(r.verdict).toBe(Verdict.MemoryLimitExceeded);
  });
});

describe("aggregateVerdict", () => {
  it("is Accepted only when all cases pass", () => {
    const results = [0, 1, 2].map((index) => ({
      index,
      verdict: Verdict.Accepted,
      timeMs: 1,
      memoryKb: 1,
    }));
    expect(aggregateVerdict(results)).toBe(Verdict.Accepted);
  });

  it("returns the first failing verdict", () => {
    const results = [
      { index: 0, verdict: Verdict.Accepted, timeMs: 1, memoryKb: 1 },
      { index: 1, verdict: Verdict.WrongAnswer, timeMs: 1, memoryKb: 1 },
      { index: 2, verdict: Verdict.TimeLimitExceeded, timeMs: 1, memoryKb: 1 },
    ];
    expect(aggregateVerdict(results)).toBe(Verdict.WrongAnswer);
  });

  it("returns Internal Error for an empty result set", () => {
    expect(aggregateVerdict([])).toBe(Verdict.InternalError);
  });
});
