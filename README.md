# Capsule — Secure Code Execution Engine

> A service that safely executes untrusted code in isolated Docker containers with strict
> resource limits, test-case evaluation, and real-time status streaming.

Capsule is a **backend-first execution service**: submit source code for a problem, and it
compiles (if needed), runs it against every test case inside a throwaway sandbox, and returns a
verdict — `Accepted`, `Wrong Answer`, `Time Limit Exceeded`, `Memory Limit Exceeded`,
`Runtime Error`, or `Compilation Error`. A minimal React + Monaco frontend is included, but the
core is the sandboxed, queue-driven evaluation pipeline.

![Capsule demo — an accepted Python submission, then a `while True` loop caught as Time Limit Exceeded](docs/media/demo.gif)

*A correct solution is judged `Accepted`; a `while True: pass` is contained and returned as
`Time Limit Exceeded`, with live per-test runtime/memory stats.*

---

## Architecture

```mermaid
flowchart LR
  Client["React + Monaco (browser)"]
  API["Express API + Socket.io"]
  Mongo[("MongoDB<br/>problems / submissions")]
  Queue[["Redis + BullMQ"]]
  Worker["Worker process"]
  Sandbox["Docker sandbox<br/>(one container / submission)"]

  Client -- "POST /api/submissions" --> API
  API -- "create (Pending)" --> Mongo
  API -- "enqueue job" --> Queue
  Queue -- "consume" --> Worker
  Worker -- "compile + run vs test cases" --> Sandbox
  Sandbox -- "stdout / exit / stats" --> Worker
  Worker -- "persist results + verdict" --> Mongo
  Worker -- "publish progress (pub/sub)" --> API
  API -- "submission:update (Socket.io)" --> Client
```

1. Client submits code; the API creates a `Submission` (`Pending`) and enqueues a **BullMQ** job.
2. A separate **worker** consumes the job and spins up a fresh **Docker** container via
   `dockerode`, compiles (C++/Java), then runs the program against each test case under strict
   CPU / memory / time / PID / output limits.
3. Each test case yields a verdict; the aggregate is persisted to **MongoDB**.
4. State transitions (`Pending → Running → <verdict>`) stream to the browser over **Socket.io**,
   bridged from the worker to the API via **Redis pub/sub**.

### Tech stack

| Layer     | Technology                                          |
| --------- | --------------------------------------------------- |
| Backend   | Node.js, Express, TypeScript                        |
| Database  | MongoDB (Mongoose)                                  |
| Queue     | Redis + BullMQ                                      |
| Execution | Docker (`dockerode`), one container per submission  |
| Frontend  | React, Vite, TailwindCSS, Monaco Editor             |
| Real-time | Socket.io (+ Redis pub/sub bridge)                  |
| Testing   | Vitest (unit + security), k6 (load + stress)        |

### Supported languages

| Language   | id           | Runner image            | Compiled          |
| ---------- | ------------ | ----------------------- | ----------------- |
| Python 3   | `python`     | `capsule-runner-python` | no                |
| JavaScript | `javascript` | `capsule-runner-node`   | no                |
| C++ 17     | `cpp`        | `capsule-runner-cpp`    | yes (`g++ -O2`)   |
| Java 21    | `java`       | `capsule-runner-java`   | yes (`javac`)     |

Compiled languages are compiled once per submission inside the container (compile errors →
`Compilation Error` with compiler output, under a 10 s compile budget), then the artifact runs
against every test case. Java submissions must declare a public class named `Solution`.

---

## Security model

Every submission runs in a dedicated, throwaway container. Each isolation measure and **why it
matters**:

| Measure | How | Why it matters |
| ------- | --- | -------------- |
| **No network** | `NetworkMode: none`, `NetworkDisabled` | Untrusted code can't exfiltrate data, call home, or attack internal services. |
| **Memory cap, swap off** | `Memory` + `MemorySwap` equal, `MemorySwappiness: 0` | A memory bomb is OOM-killed instead of exhausting host RAM or spilling to swap. |
| **CPU quota** | `CpuPeriod` / `CpuQuota` | One submission can't starve others of CPU; fair scheduling under load. |
| **PID limit** | `PidsLimit` | Fork bombs hit a hard process ceiling instead of exhausting the host PID space. |
| **Read-only root fs** | `ReadonlyRootfs: true` + tmpfs for `/workspace` and `/tmp` | Code can't tamper with the image or persist anything; only small, size-capped tmpfs is writable. |
| **Non-root** | runs as an unprivileged uid (owns the tmpfs) | Even a container escape starts with no root inside the container. |
| **Drop all capabilities** | `CapDrop: ["ALL"]` | Removes `CAP_NET_RAW`, `CAP_SYS_ADMIN`, etc. — no raw sockets, mounts, or privileged syscalls. |
| **No privilege escalation** | `SecurityOpt: ["no-new-privileges"]` | `setuid` binaries can't gain privileges mid-execution. |
| **Wall-clock kill switch** | `timeout -k 1 <t>` in-container + host-side backstop | Deterministic TLE; a program that traps `SIGTERM` is `SIGKILL`ed after a 1 s grace. |
| **Bounded output** | capped stdout/stderr capture | A program printing forever can't exhaust host memory via the log pipe. |
| **Guaranteed cleanup** | `container.remove({ force: true })` in `finally` | No leaked containers, even on crash paths. |
| **Per-IP admission control** | Redis-backed rate limit on `POST /api/submissions` (20/min) and `POST /api/problems` (30/min) | Every submission spins up a real container; BullMQ smooths *execution* concurrency but not *enqueue* rate — without this, one client can flood the queue and starve everyone else. Fails open (lets requests through, logs a warning) if Redis itself is unreachable, so a rate-limiter outage never becomes an API outage. |

Hardening is on by default and can be toggled with `EXEC_READONLY_ROOTFS` (see `.env.example`).

---

## Getting started

### Prerequisites

- Node.js 20+
- Docker (running daemon — required for actual execution)
- MongoDB and Redis (provided via `docker-compose.yml`)

```bash
# 1. Infrastructure
docker compose up -d mongo redis

# 2. Build the language runner images (needs the Docker daemon)
npm --prefix backend install
npm --prefix backend run build:runners

# 3. Backend API + worker
cd backend
cp .env.example .env
npm run seed        # sample problems + test cases
npm run dev         # API  → http://localhost:4000
npm run worker      # judging worker (separate terminal)

# 4. Frontend
cd ../frontend
npm install
npm run dev         # UI → http://localhost:5173
```

---

## API

| Method | Route                    | Description                          |
| ------ | ------------------------ | ------------------------------------ |
| GET    | `/api/health`            | Liveness + supported languages       |
| GET    | `/api/problems`          | List problems                        |
| GET    | `/api/problems/:slug`    | Problem detail (sample cases only)   |
| POST   | `/api/problems`          | Create a problem + test cases        |
| POST   | `/api/submissions`       | Submit code → `{ id, status }` (202) |
| GET    | `/api/submissions/:id`   | Poll submission result               |

Socket.io: client emits `submission:subscribe { submissionId }`; server emits
`submission:update` with the evolving submission state.

### curl examples

```bash
# Health
curl -s http://localhost:4000/api/health

# Create a problem
curl -s -X POST http://localhost:4000/api/problems \
  -H 'Content-Type: application/json' \
  -d '{
        "slug": "add-two",
        "title": "Add Two Numbers",
        "statement": "Read a and b, print a+b.",
        "testCases": [
          { "input": "2 3\n", "expectedOutput": "5\n", "sample": true },
          { "input": "10 20\n", "expectedOutput": "30\n" }
        ]
      }'

# Submit a solution (returns 202 + submission id)
curl -s -X POST http://localhost:4000/api/submissions \
  -H 'Content-Type: application/json' \
  -d '{
        "problemSlug": "add-two",
        "language": "python",
        "source": "a,b=map(int,input().split())\nprint(a+b)\n"
      }'

# Poll the verdict
curl -s http://localhost:4000/api/submissions/<id>
```

---

## Testing

```bash
cd backend
npm test                              # unit (evaluator) + integration (API) + security
npx vitest run tests/security.test.ts # security suite only (needs Docker + runner images)
```

- **Unit** (`tests/evaluator.test.ts`) — output normalization, verdict mapping, aggregation.
- **Integration** (`tests/api.test.ts`) — REST API against an in-memory MongoDB.
- **Security** (`tests/security.test.ts`) — runs real hostile programs and asserts containment:
  infinite loop → TLE, fork bomb → contained via PID limit, memory bomb → MLE, network blocked,
  read-only filesystem enforced, `SIGTERM`-trapping process force-killed after the grace window.

Suites that need infrastructure (Docker daemon, runner images, MongoDB binary) **skip cleanly**
when it isn't available, so the pure-logic suites always run.

### Load & stress (k6)

```bash
# App + infra must be running first (see Getting started)
k6 run backend/tests/load/loadtest.js     # 50 VUs, 2 min, valid Hello World
k6 run backend/tests/load/stress.js       # hostile code under load; asserts stability

# ...or via compose
docker compose -f docker-compose.loadtest.yml run --rm k6-load
docker compose -f docker-compose.loadtest.yml run --rm k6-stress
```

---

## Performance

Measured on a development laptop (Docker Desktop / WSL2), `WORKER_CONCURRENCY=2`, judging real
Python submissions end-to-end (fresh container per submission):

| Metric                              | Measured                          |
| ----------------------------------- | --------------------------------- |
| Per-submission judge time           | **p50 1.86 s · p95 3.25 s**       |
| — of which actual code execution    | **~85 ms**                        |
| — of which container lifecycle      | remainder (create + destroy)      |
| Sustained throughput                | **~0.9 submissions/sec/worker**   |
| API enqueue latency (`POST` → `202`)| **p50 26 ms · p95 125 ms**        |

**The honest headline is that per-submission latency is container-bound, not compute-bound.**
Actual code runs in ~85 ms; the rest is Docker creating and tearing down an isolated container
for every single submission — the deliberate isolation cost. Throughput therefore scales roughly
linearly with `WORKER_CONCURRENCY`, and would improve markedly on native Linux (container start is
far cheaper than under WSL2) or with a warm container pool (see *Limitations*).

Under load the design degrades gracefully rather than collapsing: in a 50-VU flood the per-IP
rate limiter sheds excess submissions (HTTP `429`), the BullMQ queue absorbs the rest as
back-pressure, and the API stays responsive — no dropped connections, no crash. The stress test
(`stress.js`) additionally confirms `>95%` of hostile programs (infinite loops, fork bombs, memory
bombs) are contained in a bounded failure verdict while normal traffic continues.

> Numbers vary with hardware, Docker backend (native Linux vs WSL2), and worker concurrency.
> Reproduce the per-submission and throughput figures by draining a burst of submissions and
> reading `startedAt`/`finishedAt` off the `Submission` documents; the k6 scripts
> (`backend/tests/load/`) drive the concurrent-load and stress scenarios.

---

## Design decisions

**Async queue instead of synchronous execution.** Judging is slow (container start + compile +
N test runs) and bursty. A synchronous request would hold an HTTP connection for seconds and
collapse under load. BullMQ decouples submit from judge: the API returns `202` immediately, the
worker consumes at a controlled concurrency, and back-pressure lives in the queue instead of in
dropped connections. It also enables horizontal scaling (add workers) and ret/observability.

**Docker containers over VMs or WebAssembly.** VMs (Firecracker/QEMU) give the strongest
isolation but cost hundreds of ms to boot and are heavier to operate. WebAssembly is fast and
sandboxed but can't run arbitrary native toolchains (`g++`, the JVM) or full language runtimes
without significant per-language work. Containers hit the sweet spot for a multi-language judge:
sub-second startup, native toolchains, and strong-enough isolation via namespaces + cgroups +
seccomp + capability dropping. The isolation gaps are acknowledged under *Limitations*.

**`SIGTERM` then `SIGKILL`, not just `SIGKILL`.** `timeout -k 1 <t>` first sends `SIGTERM`, then
escalates to `SIGKILL` after a 1 s grace. `SIGTERM` lets a well-behaved program flush and exit
cleanly (faster, tidier); the `SIGKILL` escalation guarantees that a program which *traps or
ignores* `SIGTERM` is still killed. The engine distinguishes the two exit paths (124 vs 137) plus
memory state to classify the outcome as TLE vs MLE vs RE correctly.

**`ReadonlyRootfs` + `no-new-privileges`.** Defense in depth. A read-only root filesystem means
untrusted code cannot modify the image, drop binaries, or persist across test cases — only a
small, size-capped tmpfs (`/workspace`, `/tmp`) is writable, and it's discarded with the
container. `no-new-privileges` closes the `setuid`-escalation path, so even if a submission finds
a `setuid` binary it cannot use it to gain privileges. Combined with `CapDrop: ALL` and a non-root
uid, an escape attempt starts from the weakest possible position.

---

## Limitations & future work

- **Container cold-start latency.** A fresh container per submission adds startup overhead that
  dominates latency for tiny programs. → *Future:* a warm pool of pre-started containers per
  language, checked out per submission.
- **Docker socket access.** The worker talks to the Docker daemon; mounting `docker.sock` into a
  containerized worker is effectively host root. → *Future:* rootless Docker or Podman, or a
  brokered execution service with a least-privilege API.
- **Single-node.** One host runs the queue and workers. → *Future:* distributed workers across
  nodes coordinated through Redis, with the DB and queue as the shared state.
- **Container-grade isolation only.** Namespaces + cgroups + seccomp are strong but share the host
  kernel. → *Future:* gVisor or Firecracker microVMs for a hardened kernel boundary in
  higher-risk deployments.
- **Peak-memory accuracy.** Measured by sampling container stats during the run (reliable across
  cgroup v1/v2), but very short spikes between samples can be under-counted. → *Future:* read the
  kernel's cgroup `memory.peak` directly where available.
- **No authentication.** All endpoints are open — anyone can create problems or submissions. Rate
  limiting caps abuse volume but doesn't attribute it to a user. → *Future:* API keys or accounts,
  with per-user (not just per-IP) quotas.
- **No stalled-job recovery.** The queue deliberately uses `attempts: 1` (judging isn't safe to
  retry blindly), but that means if a worker process dies mid-judge, the `Submission` is left in
  `Running` forever with nothing to reconcile it. → *Future:* a periodic sweep that times out
  submissions stuck in `Running` past some deadline and marks them `Internal Error`.

---

## Project layout

```
backend/    Express API, BullMQ worker, Docker executor, models, tests (unit/security/load)
frontend/   Vite + React + Monaco client
docker/     Language runner Dockerfiles
examples/   Reference solutions for the seeded problems
```
