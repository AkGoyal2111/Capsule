import dotenv from "dotenv";

dotenv.config();

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function str(name: string, fallback: string): string {
  const raw = process.env[name];
  return raw === undefined || raw === "" ? fallback : raw;
}

function bool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return raw === "1" || raw.toLowerCase() === "true";
}

export const env = {
  nodeEnv: str("NODE_ENV", "development"),
  port: num("PORT", 4000),
  corsOrigin: str("CORS_ORIGIN", "http://localhost:5173"),

  mongoUri: str("MONGO_URI", "mongodb://localhost:27017/capsule"),

  redis: {
    host: str("REDIS_HOST", "127.0.0.1"),
    port: num("REDIS_PORT", 6379),
  },

  exec: {
    timeLimitMs: num("EXEC_TIME_LIMIT_MS", 2000),
    memoryLimitMb: num("EXEC_MEMORY_LIMIT_MB", 256),
    maxOutputBytes: num("EXEC_MAX_OUTPUT_BYTES", 1024 * 1024),
    pidsLimit: num("EXEC_PIDS_LIMIT", 64),
    cpuQuota: num("EXEC_CPU_QUOTA", 1.0),
    // Wall-clock budget for the compile step of compiled languages (C++, Java).
    compileTimeoutMs: num("EXEC_COMPILE_TIMEOUT_MS", 10_000),
    // Read-only container root filesystem, with writable tmpfs mounts for the
    // workspace and /tmp. Strongest default; set to false only if a runner image
    // needs to write outside the workspace. See docs/security in the README.
    readonlyRootfs: bool("EXEC_READONLY_ROOTFS", true),
    // Numeric uid/gid the sandboxed process runs as when the root fs is
    // read-only (owns the tmpfs mounts). Overrides the image's USER.
    runAsUid: num("EXEC_RUN_AS_UID", 1000),
    // Size cap for each writable tmpfs mount (workspace, /tmp) in megabytes.
    tmpfsSizeMb: num("EXEC_TMPFS_SIZE_MB", 64),
  },

  workerConcurrency: num("WORKER_CONCURRENCY", 2),

  rateLimit: {
    // Submissions are the expensive path (each spins up a real container), so
    // they get a tighter per-IP budget than authoring endpoints.
    submissionWindowMs: num("RATE_LIMIT_SUBMISSION_WINDOW_MS", 60_000),
    submissionMax: num("RATE_LIMIT_SUBMISSION_MAX", 20),
    problemWindowMs: num("RATE_LIMIT_PROBLEM_WINDOW_MS", 60_000),
    problemMax: num("RATE_LIMIT_PROBLEM_MAX", 30),
  },
} as const;

export const isProd = env.nodeEnv === "production";
export const isTest = env.nodeEnv === "test";
