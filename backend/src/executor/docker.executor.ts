import Docker from "dockerode";
import type { Duplex } from "node:stream";
import { PassThrough } from "node:stream";
import type { LanguageSpec, RunOutcome } from "../types/index.js";
import { logger } from "../utils/logger.js";
import { env } from "../config/env.js";

const docker = new Docker();

/** Exit codes produced by the `timeout` coreutil wrapper. */
const TIMEOUT_EXIT = 124; // command exceeded the wall-clock limit (SIGTERM)
const KILLED_EXIT = 137; // 128 + SIGKILL — kernel OOM kill or timeout --kill-after

export interface ExecLimits {
  timeLimitMs: number;
  memoryLimitMb: number;
  pidsLimit: number;
  cpuQuota: number;
  maxOutputBytes: number;
  compileTimeoutMs: number;
  tmpfsSizeMb: number;
}

export function defaultLimits(): ExecLimits {
  return {
    timeLimitMs: env.exec.timeLimitMs,
    memoryLimitMb: env.exec.memoryLimitMb,
    pidsLimit: env.exec.pidsLimit,
    cpuQuota: env.exec.cpuQuota,
    maxOutputBytes: env.exec.maxOutputBytes,
    compileTimeoutMs: env.exec.compileTimeoutMs,
    tmpfsSizeMb: env.exec.tmpfsSizeMb,
  };
}

/** True if a Docker daemon is reachable. Used to skip execution-bound tests. */
export async function isDockerAvailable(): Promise<boolean> {
  try {
    await docker.ping();
    return true;
  } catch {
    return false;
  }
}

export class CompilationError extends Error {}

/**
 * A sandbox is a single throwaway container dedicated to one submission. Source
 * is written once, compiled once (if the language needs it), then the program is
 * executed against each test case via `exec`.
 *
 * The container is created with no network, a hard memory cap (swap disabled), a
 * PID cap, a CPU quota, dropped capabilities and `no-new-privileges`.
 */
export class Sandbox {
  private container?: Docker.Container;

  constructor(
    private readonly lang: LanguageSpec,
    private readonly limits: ExecLimits
  ) {}

  async create(): Promise<void> {
    const memBytes = this.limits.memoryLimitMb * 1024 * 1024;
    const hardened = env.exec.readonlyRootfs;
    const uid = env.exec.runAsUid;

    // When the root fs is read-only, the compiler/interpreter still needs a
    // writable place to emit binaries and temp files, so mount tmpfs at the
    // workspace and /tmp. They are owned by the sandbox uid and mounted nosuid.
    // We also override the image USER to that uid so it can write the tmpfs.
    const tmpfsOpts = `rw,exec,nosuid,size=${this.limits.tmpfsSizeMb}m,uid=${uid},gid=${uid}`;

    this.container = await docker.createContainer({
      Image: this.lang.image,
      Cmd: ["sleep", "3600"],
      WorkingDir: "/workspace",
      Tty: false,
      NetworkDisabled: true,
      ...(hardened ? { User: `${uid}:${uid}`, Env: ["HOME=/tmp"] } : {}),
      HostConfig: {
        Memory: memBytes,
        MemorySwap: memBytes, // == Memory disables swap
        MemorySwappiness: 0,
        PidsLimit: this.limits.pidsLimit,
        CpuPeriod: 100_000,
        CpuQuota: Math.max(1, Math.round(this.limits.cpuQuota * 100_000)),
        NetworkMode: "none",
        CapDrop: ["ALL"],
        SecurityOpt: ["no-new-privileges"],
        AutoRemove: false,
        ...(hardened
          ? {
              ReadonlyRootfs: true,
              Tmpfs: {
                "/workspace": tmpfsOpts,
                "/tmp": tmpfsOpts,
              },
            }
          : {}),
      },
    });
    await this.container.start();
  }

  /** Write the user's source code into the container workspace. */
  async writeSource(source: string): Promise<void> {
    const outcome = await this.writeFile(this.lang.sourceFile, source);
    if (outcome.exitCode !== 0) {
      const detail = outcome.timedOut
        ? "timed out writing source into the container"
        : outcome.stderr.trim() ||
          `staging command exited with code ${outcome.exitCode ?? "unknown"} (no stderr)`;
      throw new Error(`Failed to stage source into ${this.lang.image}: ${detail}`);
    }
  }

  /**
   * Write a file into the container workspace by piping content over the exec
   * socket's stdin (`cat > name`). Safe for staging because the command emits no
   * stdout — see `run()` for why we never rely on this socket for a command that
   * must also return output.
   */
  private async writeFile(name: string, content: string) {
    return this.exec(["sh", "-c", `cat > ${shellQuote(name)}`], {
      stdin: content,
      timeoutMs: 10_000,
    });
  }

  /**
   * Compile the source if the language requires it. Throws `CompilationError`
   * (with compiler output) on failure.
   */
  async compile(): Promise<void> {
    if (!this.lang.compile) return;
    const outcome = await this.exec(this.lang.compile, { timeoutMs: this.limits.compileTimeoutMs });
    if (outcome.timedOut) {
      throw new CompilationError(
        `Compilation timed out after ${this.limits.compileTimeoutMs} ms`
      );
    }
    if (outcome.exitCode !== 0) {
      throw new CompilationError(
        outcome.stderr ||
          outcome.stdout ||
          `Compilation failed (exit code ${outcome.exitCode ?? "unknown"})`
      );
    }
  }

  /** Run the compiled/interpreted program once against a single stdin payload. */
  async run(stdin: string): Promise<RunOutcome> {
    // Stage the test input as a file and redirect it into the program rather than
    // streaming it over the exec socket's stdin. On a hijacked exec, stdin and
    // stdout share one socket; half-closing it to signal stdin EOF can tear down
    // the read side before the program's stdout is received, silently dropping
    // all output. Feeding input via `< input.txt` keeps the run exec stdin-free
    // so stdout is captured cleanly.
    const staged = await this.writeFile("input.txt", stdin);
    if (staged.exitCode !== 0) {
      return {
        stdout: "",
        stderr: staged.stderr || "Failed to stage test input",
        exitCode: staged.exitCode,
        timedOut: staged.timedOut,
        oomKilled: false,
        timeMs: staged.durationMs,
        memoryKb: 0,
      };
    }

    const seconds = (this.limits.timeLimitMs / 1000).toFixed(3);
    const runCmd = this.lang.run.map(shellQuote).join(" ");
    // `timeout` enforces the wall-clock limit deterministically inside the
    // container: exit 124 on TERM (TLE), 137 if a SIGKILL was needed.
    const wrapped = `timeout -k 1 ${seconds} ${runCmd} < input.txt`;

    // Sample memory throughout the run. Reading only after the process exits is
    // unreliable on cgroup v2 (WSL2/Docker Desktop), where the container's
    // `usage` drops back to idle once the child dies — the peak would be lost.
    const sampler = new MemorySampler(() => this.currentMemoryKb());
    sampler.start();
    const outcome = await this.exec(["sh", "-c", wrapped], {
      timeoutMs: this.limits.timeLimitMs + 3000, // host-side backstop
    });
    const sampledPeakKb = sampler.stop();
    const timeMs = outcome.durationMs;
    const memoryKb = Math.max(sampledPeakKb, await this.peakMemoryKb());

    // Disambiguate a SIGKILL (exit 137). It can mean three different things:
    //   - kernel OOM kill  → memory at/above the cap                → MLE
    //   - `timeout` had to escalate to SIGKILL (program ignored TERM
    //     and outlived the grace window) → wall clock hit the limit  → TLE
    //   - killed for some other reason (low mem, under time)         → RE
    const killedBySignal = outcome.exitCode === KILLED_EXIT;
    const nearMemoryCap = memoryKb * 1024 >= this.limits.memoryLimitMb * 1024 * 1024 * 0.95;
    const hitWallClock = timeMs >= this.limits.timeLimitMs;

    const oomKilled = killedBySignal && nearMemoryCap;
    const timedOut =
      outcome.exitCode === TIMEOUT_EXIT ||
      outcome.timedOut ||
      (killedBySignal && !oomKilled && hitWallClock);

    return {
      stdout: outcome.stdout,
      stderr: outcome.stderr,
      exitCode: outcome.exitCode,
      timedOut,
      oomKilled,
      timeMs,
      memoryKb,
    };
  }

  /**
   * Peak memory reported by the daemon, in KiB. On cgroup v1 this is
   * `max_usage`; cgroup v2 exposes a peak in `memory.peak` on newer kernels.
   * Falls back to the instantaneous usage. Combined with live sampling in
   * `run()` for a reliable figure across cgroup versions.
   */
  private async peakMemoryKb(): Promise<number> {
    if (!this.container) return 0;
    try {
      const stats = (await this.container.stats({ stream: false })) as {
        memory_stats?: { max_usage?: number; usage?: number; stats?: Record<string, number> };
      };
      const m = stats.memory_stats ?? {};
      const bytes = m.max_usage ?? m.stats?.["memory.peak"] ?? m.usage ?? 0;
      return Math.round(bytes / 1024);
    } catch {
      return 0;
    }
  }

  /** Instantaneous container memory (RSS-ish: usage minus reclaimable cache), KiB. */
  private async currentMemoryKb(): Promise<number> {
    if (!this.container) return 0;
    try {
      const stats = (await this.container.stats({ stream: false })) as {
        memory_stats?: { usage?: number; stats?: Record<string, number> };
      };
      const m = stats.memory_stats ?? {};
      const usage = m.usage ?? 0;
      const cache = m.stats?.["inactive_file"] ?? m.stats?.["total_inactive_file"] ?? 0;
      return Math.round(Math.max(0, usage - cache) / 1024);
    } catch {
      return 0;
    }
  }

  async destroy(): Promise<void> {
    if (!this.container) return;
    try {
      await this.container.remove({ force: true });
    } catch (err) {
      logger.warn("Failed to remove container", { err: String(err) });
    } finally {
      this.container = undefined;
    }
  }

  /**
   * Run a command inside the container, feeding optional stdin and capturing a
   * bounded amount of stdout/stderr. Enforces a host-side timeout as a backstop
   * to the in-container `timeout` wrapper.
   */
  private async exec(
    cmd: string[],
    opts: { stdin?: string; timeoutMs: number }
  ): Promise<{
    stdout: string;
    stderr: string;
    exitCode: number | null;
    timedOut: boolean;
    durationMs: number;
  }> {
    if (!this.container) throw new Error("Sandbox not created");

    const exec = await this.container.exec({
      Cmd: cmd,
      AttachStdin: opts.stdin !== undefined,
      AttachStdout: true,
      AttachStderr: true,
      Tty: false,
    });

    const stream = (await exec.start({ hijack: true, stdin: opts.stdin !== undefined })) as Duplex;

    const stdout = new BoundedBuffer(this.limits.maxOutputBytes);
    const stderr = new BoundedBuffer(this.limits.maxOutputBytes);
    const outStream = new PassThrough();
    const errStream = new PassThrough();
    outStream.on("data", (c: Buffer) => stdout.push(c));
    errStream.on("data", (c: Buffer) => stderr.push(c));
    docker.modem.demuxStream(stream, outStream, errStream);

    // Feed stdin and half-close it so readers like `cat` see EOF and terminate.
    if (opts.stdin !== undefined) {
      stream.on("error", () => {}); // ignore EPIPE if the process exits early
      stream.end(Buffer.from(opts.stdin, "utf8"));
    }

    // Wait until the multiplexed stream closes (process done producing output)
    // or the host-side backstop timeout elapses.
    const started = Date.now();
    let timedOut = false;
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        timedOut = true;
        done();
      }, opts.timeoutMs);
      stream.once("end", done);
      stream.once("close", done);
      stream.once("error", done);
    });
    const durationMs = Date.now() - started;

    const exitCode = await this.waitForExitCode(exec, timedOut);
    return { stdout: stdout.toString(), stderr: stderr.toString(), exitCode, timedOut, durationMs };
  }

  /**
   * Read the exec exit code, polling briefly because Docker may still report the
   * exec as `Running` (with a `null` ExitCode) for a moment after its output
   * stream closes. Without this the caller sees a spurious `null` exit code.
   */
  private async waitForExitCode(
    exec: Docker.Exec,
    timedOut: boolean
  ): Promise<number | null> {
    const deadline = Date.now() + 2000;
    for (;;) {
      let info: { Running?: boolean; ExitCode?: number | null };
      try {
        info = await exec.inspect();
      } catch {
        return null; // container may already be gone
      }
      if (!info.Running && info.ExitCode !== null && info.ExitCode !== undefined) {
        return info.ExitCode;
      }
      if (timedOut || Date.now() >= deadline) {
        return info.ExitCode ?? null;
      }
      await sleep(25);
    }
  }
}

/** Collects stream chunks up to a byte cap, dropping the overflow. */
class BoundedBuffer {
  private chunks: Buffer[] = [];
  private size = 0;
  constructor(private readonly max: number) {}
  push(chunk: Buffer): void {
    if (this.size >= this.max) return;
    const remaining = this.max - this.size;
    const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
    this.chunks.push(slice);
    this.size += slice.length;
  }
  toString(): string {
    return Buffer.concat(this.chunks).toString("utf8");
  }
}

function shellQuote(arg: string): string {
  if (/^[A-Za-z0-9_./-]+$/.test(arg)) return arg;
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Polls a memory reader on an interval and tracks the peak, without overlapping
 * samples (each tick awaits the previous read). Used to capture the true peak
 * of a short-lived process on cgroup v2, where a post-mortem reading is too low.
 */
class MemorySampler {
  private peakKb = 0;
  private running = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly read: () => Promise<number>,
    private readonly intervalMs = 40
  ) {}

  start(): void {
    this.running = true;
    const loop = async () => {
      if (!this.running) return;
      try {
        const kb = await this.read();
        if (kb > this.peakKb) this.peakKb = kb;
      } catch {
        /* ignore transient stats errors */
      }
      if (this.running) this.timer = setTimeout(loop, this.intervalMs);
    };
    this.timer = setTimeout(loop, 0);
  }

  stop(): number {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    return this.peakKb;
  }
}
