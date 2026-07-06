import { describe, it, expect, afterAll, vi } from "vitest";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

// Avoid touching a real Redis/BullMQ during API tests.
const enqueueSubmission = vi.fn(async () => {});
vi.mock("../src/queue/queue.js", () => ({
  enqueueSubmission,
  submissionQueue: {},
  SUBMISSION_QUEUE: "capsule-submissions",
}));

/**
 * Provision an in-memory MongoDB and mount the app. If the MongoDB binary can't
 * be provisioned (e.g. no network / no disk in a constrained CI box) we skip the
 * suite instead of failing it — the pure evaluator tests still cover the core
 * verdict logic. Set MONGO_TEST_URI to point at an existing MongoDB instead.
 */
async function setup(): Promise<{ baseUrl: string; server: Server; teardown: () => Promise<void> } | null> {
  let mongod: MongoMemoryServer | undefined;
  try {
    let uri = process.env.MONGO_TEST_URI;
    if (!uri) {
      mongod = await MongoMemoryServer.create();
      uri = mongod.getUri();
    }
    await mongoose.connect(uri);

    const { createApp } = await import("../src/app.js");
    const app = createApp();
    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    return {
      baseUrl: `http://127.0.0.1:${port}`,
      server,
      teardown: async () => {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        await mongoose.disconnect();
        await mongod?.stop();
      },
    };
  } catch (err) {
    await mongod?.stop().catch(() => {});
    console.warn(`[api.test] Skipping API integration tests — MongoDB unavailable: ${String(err)}`);
    return null;
  }
}

const ctx = await setup();

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${ctx!.baseUrl}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  return { status: res.status, body: await res.json() };
}

afterAll(async () => {
  await ctx?.teardown();
});

describe.runIf(ctx)("Problem API", () => {
  it("reports health with supported languages", async () => {
    const { status, body } = await api("/api/health");
    expect(status).toBe(200);
    expect(body.languages).toContain("python");
  });

  it("creates, lists and fetches a problem (samples only)", async () => {
    const create = await api("/api/problems", {
      method: "POST",
      body: JSON.stringify({
        slug: "echo",
        title: "Echo",
        statement: "Print the input.",
        testCases: [
          { input: "hi\n", expectedOutput: "hi\n", sample: true },
          { input: "secret\n", expectedOutput: "secret\n" },
        ],
      }),
    });
    expect(create.status).toBe(201);

    const list = await api("/api/problems");
    expect(list.body.problems.map((p: { slug: string }) => p.slug)).toContain("echo");

    const detail = await api("/api/problems/echo");
    expect(detail.status).toBe(200);
    // Only the sample test case is exposed publicly.
    expect(detail.body.problem.samples).toHaveLength(1);
    expect(detail.body.problem.samples[0].input).toBe("hi\n");
  });

  it("rejects invalid problem payloads", async () => {
    const { status } = await api("/api/problems", {
      method: "POST",
      body: JSON.stringify({ slug: "Bad Slug!", title: "x", statement: "y", testCases: [] }),
    });
    expect(status).toBe(400);
  });

  // Regression: a test case with empty stdin (a program that reads no input) must
  // be accepted. Mongoose `required: true` on a String rejects "", which used to
  // leave an orphaned problem with zero test cases and 500 the request.
  it("accepts a test case with empty input and persists it", async () => {
    const create = await api("/api/problems", {
      method: "POST",
      body: JSON.stringify({
        slug: "no-input",
        title: "No Input",
        statement: "Print a constant.",
        testCases: [{ input: "", expectedOutput: "hello\n", sample: true }],
      }),
    });
    expect(create.status).toBe(201);

    const detail = await api("/api/problems/no-input");
    expect(detail.body.problem.samples).toHaveLength(1);
    expect(detail.body.problem.samples[0].input).toBe("");
  });
});

describe.runIf(ctx)("Submission API", () => {
  it("enqueues a submission and returns it as Pending", async () => {
    await api("/api/problems", {
      method: "POST",
      body: JSON.stringify({
        slug: "adder",
        title: "Adder",
        statement: "Add two numbers.",
        testCases: [{ input: "1 2\n", expectedOutput: "3\n", sample: true }],
      }),
    });

    const created = await api("/api/submissions", {
      method: "POST",
      body: JSON.stringify({
        problemSlug: "adder",
        language: "python",
        source: "a,b=map(int,input().split());print(a+b)",
      }),
    });
    expect(created.status).toBe(202);
    expect(created.body.status).toBe("Pending");
    expect(enqueueSubmission).toHaveBeenCalledWith(created.body.id);

    const fetched = await api(`/api/submissions/${created.body.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.submission.language).toBe("python");
  });

  it("404s for unknown submissions", async () => {
    const { status } = await api("/api/submissions/000000000000000000000000");
    expect(status).toBe(404);
  });
});
