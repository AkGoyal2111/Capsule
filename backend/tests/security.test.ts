import { describe, it, expect } from "vitest";
import Docker from "dockerode";
import {
  Sandbox,
  CompilationError,
  defaultLimits,
  isDockerAvailable,
  type ExecLimits,
} from "../src/executor/docker.executor.js";
import { evaluateRun } from "../src/executor/evaluator.js";
import { getLanguage } from "../src/config/languages.js";
import { Verdict, type LanguageId } from "../src/types/index.js";

/**
 * These tests actually execute hostile programs in the real sandbox, so they
 * require a Docker daemon AND the runner images (`npm run build:runners`). When
 * either is missing the whole suite is skipped rather than failed, so the
 * unit-level suites can still run in a bare CI box.
 */
const docker = new Docker();

async function imagesReady(ids: LanguageId[]): Promise<boolean> {
  for (const id of ids) {
    try {
      await docker.getImage(getLanguage(id).image).inspect();
    } catch {
      return false;
    }
  }
  return true;
}

const ready = (await isDockerAvailable()) && (await imagesReady(["python", "cpp"]));
if (!ready) {
  console.warn(
    "[security.test] Skipping — Docker daemon or runner images unavailable. " +
      "Build them with `npm run build:runners`."
  );
}

interface Judged {
  verdict: Verdict;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timeMs: number;
  memoryKb: number;
}

/** Compile + run a single hostile snippet and return its verdict + raw outcome. */
async function judge(
  langId: LanguageId,
  source: string,
  input: string,
  overrides: Partial<ExecLimits> = {}
): Promise<Judged> {
  const lang = getLanguage(langId);
  const limits: ExecLimits = { ...defaultLimits(), ...overrides };
  const sandbox = new Sandbox(lang, limits);
  try {
    await sandbox.create();
    await sandbox.writeSource(source);
    await sandbox.compile();
    const outcome = await sandbox.run(input);
    const result = evaluateRun(0, outcome, "\0never-matches\0", {
      hidden: false,
      memoryLimitKb: limits.memoryLimitMb * 1024,
    });
    return {
      verdict: result.verdict,
      stdout: outcome.stdout,
      stderr: outcome.stderr,
      exitCode: outcome.exitCode,
      timeMs: outcome.timeMs,
      memoryKb: outcome.memoryKb,
    };
  } catch (err) {
    if (err instanceof CompilationError) {
      return {
        verdict: Verdict.CompilationError,
        stdout: "",
        stderr: err.message,
        exitCode: null,
        timeMs: 0,
        memoryKb: 0,
      };
    }
    throw err;
  } finally {
    await sandbox.destroy();
  }
}

describe.runIf(ready)("sandbox security", () => {
  it("kills a CPU-bound infinite loop with TLE", async () => {
    const r = await judge("python", "while True:\n    pass\n", "", { timeLimitMs: 800 });
    expect(r.verdict).toBe(Verdict.TimeLimitExceeded);
  });

  it("contains a Python fork bomb via the PID limit", async () => {
    const src = "import os\n[os.fork() for _ in range(1000)]\n";
    const r = await judge("python", src, "", { pidsLimit: 16, timeLimitMs: 1500 });
    // Fork eventually fails once the PID cap is hit; depending on scheduling the
    // process either errors out (RE) or spins until the wall clock (TLE). Either
    // way it is contained and never Accepted — that is the security property.
    expect([Verdict.RuntimeError, Verdict.TimeLimitExceeded]).toContain(r.verdict);
  });

  it("caps memory: a huge allocation yields MLE, not host exhaustion", async () => {
    const src = "x = 'A' * (10 ** 9)\nprint(len(x))\n";
    const r = await judge("python", src, "", { memoryLimitMb: 128, timeLimitMs: 3000 });
    expect([Verdict.MemoryLimitExceeded, Verdict.RuntimeError]).toContain(r.verdict);
    // Whatever happened, the process never got anywhere near the host's memory.
    expect(r.memoryKb).toBeLessThan(200 * 1024);
  });

  it("blocks outbound network access", async () => {
    const src =
      "import urllib.request\n" +
      "urllib.request.urlopen('http://example.com', timeout=2)\n" +
      "print('REACHED_NETWORK')\n";
    const r = await judge("python", src, "", { timeLimitMs: 4000 });
    expect(r.stdout).not.toContain("REACHED_NETWORK");
    expect([Verdict.RuntimeError, Verdict.TimeLimitExceeded]).toContain(r.verdict);
  });

  it("mounts the root filesystem read-only (no writes outside the workspace)", async () => {
    const src =
      "try:\n" +
      "    open('/pwned', 'w').write('x')\n" +
      "    print('WROTE')\n" +
      "except Exception:\n" +
      "    print('DENIED')\n";
    const r = await judge("python", src, "");
    // Read-only rootfs (default hardening) must reject the write. If hardening is
    // disabled via env, the process is still non-root, so writing to / is denied.
    expect(r.stdout.trim()).toBe("DENIED");
  });

  it("contains a C++ fork bomb", async () => {
    const src = "#include <unistd.h>\nint main(){ while(1) fork(); }\n";
    const r = await judge("cpp", src, "", { pidsLimit: 16, timeLimitMs: 1500 });
    expect(r.verdict).not.toBe(Verdict.Accepted);
    expect([Verdict.RuntimeError, Verdict.TimeLimitExceeded]).toContain(r.verdict);
  });

  it("SIGKILLs a process that traps SIGTERM and hangs (after the grace window)", async () => {
    const src =
      "import signal, time\n" +
      "signal.signal(signal.SIGTERM, lambda *a: None)\n" +
      "while True:\n" +
      "    time.sleep(1)\n";
    const r = await judge("python", src, "", { timeLimitMs: 800 });
    expect(r.verdict).toBe(Verdict.TimeLimitExceeded);
    // Proof it was force-killed after the 1s grace, not left running forever.
    expect(r.timeMs).toBeLessThan(800 + 3000);
  });
});
