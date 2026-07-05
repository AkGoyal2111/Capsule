import http from "k6/http";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

/**
 * Stress test: hammer the engine with hostile programs (infinite loops, fork
 * bombs, huge allocations) under concurrency and verify the system stays
 * stable — the API keeps accepting work and every hostile submission ends in a
 * bounded failure verdict (TLE / MLE / RE), never Accepted, never a hang.
 *
 *   k6 run tests/load/stress.js
 */
const BASE = __ENV.BASE_URL || "http://localhost:4000";
const JSON_HEADERS = { headers: { "Content-Type": "application/json" } };

const apiStayedUp = new Rate("api_stayed_up");
const containedRate = new Rate("hostile_contained");

const TERMINAL_BAD = ["Time Limit Exceeded", "Memory Limit Exceeded", "Runtime Error"];

const PAYLOADS = [
  { language: "python", source: "while True:\n    pass\n" }, // CPU / TLE
  { language: "python", source: "import os\n[os.fork() for _ in range(10000)]\n" }, // fork bomb
  { language: "python", source: "x = 'A' * (10 ** 10)\n" }, // memory bomb
  { language: "cpp", source: "#include <unistd.h>\nint main(){while(1)fork();}\n" }, // C++ fork bomb
];

export const options = {
  scenarios: {
    mayhem: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || 20),
      duration: __ENV.DURATION || "1m",
    },
  },
  thresholds: {
    api_stayed_up: ["rate>0.99"],
    hostile_contained: ["rate>0.95"],
  },
};

export function setup() {
  const slug = "stress-any";
  const body = JSON.stringify({
    slug,
    title: "Stress",
    statement: "Anything.",
    testCases: [{ input: "", expectedOutput: "unreachable\n", sample: true }],
  });
  const res = http.post(`${BASE}/api/problems`, body, JSON_HEADERS);
  check(res, { "problem ready": (r) => r.status === 201 || r.status === 409 });
  return { slug };
}

export default function (data) {
  // The API must remain responsive throughout the assault.
  const health = http.get(`${BASE}/api/health`);
  apiStayedUp.add(health.status === 200);

  const payload = PAYLOADS[Math.floor(Math.random() * PAYLOADS.length)];
  const submit = http.post(
    `${BASE}/api/submissions`,
    JSON.stringify({ problemSlug: data.slug, ...payload }),
    JSON_HEADERS
  );
  if (!check(submit, { "queued (202)": (r) => r.status === 202 })) {
    sleep(1);
    return;
  }

  const id = submit.json("id");
  const deadline = Date.now() + 20000;
  let status = "Pending";
  while (Date.now() < deadline) {
    const poll = http.get(`${BASE}/api/submissions/${id}`);
    if (poll.status === 200) {
      status = poll.json("submission.status");
      if (status !== "Pending" && status !== "Running") break;
    }
    sleep(0.3);
  }
  // Hostile code must be contained in a bounded failure verdict.
  containedRate.add(TERMINAL_BAD.includes(status));
  sleep(0.3);
}
