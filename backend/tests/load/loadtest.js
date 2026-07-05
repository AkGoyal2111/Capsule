import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate, Counter } from "k6/metrics";

/**
 * k6 load test: 50 concurrent users submitting a valid "Hello World" Python
 * program for 2 minutes. Measures API latency (p50/p95/p99), end-to-end judge
 * time, throughput and error rate.
 *
 *   k6 run tests/load/loadtest.js
 *   k6 run -e BASE_URL=http://localhost:4000 -e VUS=50 -e DURATION=2m tests/load/loadtest.js
 */
const BASE = __ENV.BASE_URL || "http://localhost:4000";

const endToEnd = new Trend("judge_end_to_end_ms", true);
const judged = new Counter("submissions_judged");
const errors = new Rate("submission_errors");

const TERMINAL = [
  "Accepted",
  "Wrong Answer",
  "Time Limit Exceeded",
  "Memory Limit Exceeded",
  "Runtime Error",
  "Compilation Error",
  "Internal Error",
];

export const options = {
  scenarios: {
    steady: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || 50),
      duration: __ENV.DURATION || "2m",
    },
  },
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    http_req_duration: ["p(95)<800", "p(99)<1500"],
    submission_errors: ["rate<0.01"],
    judge_end_to_end_ms: ["p(95)<5000"],
  },
};

const SOURCE = 'print("Hello World")\n';
const JSON_HEADERS = { headers: { "Content-Type": "application/json" } };

// Runs once: ensure a problem exists whose expected output is "Hello World".
export function setup() {
  const slug = "loadtest-hello";
  const body = JSON.stringify({
    slug,
    title: "Load Test Hello",
    statement: "Print Hello World.",
    testCases: [{ input: "", expectedOutput: "Hello World\n", sample: true }],
  });
  const res = http.post(`${BASE}/api/problems`, body, JSON_HEADERS);
  check(res, { "problem ready (201/409)": (r) => r.status === 201 || r.status === 409 });
  return { slug };
}

export default function (data) {
  const submit = http.post(
    `${BASE}/api/submissions`,
    JSON.stringify({ problemSlug: data.slug, language: "python", source: SOURCE }),
    JSON_HEADERS
  );
  const accepted = check(submit, { "submission queued (202)": (r) => r.status === 202 });
  errors.add(!accepted);
  if (!accepted) {
    sleep(1);
    return;
  }

  const id = submit.json("id");
  const start = Date.now();
  const deadline = start + 15000;
  let status = "Pending";
  while (Date.now() < deadline) {
    const poll = http.get(`${BASE}/api/submissions/${id}`);
    if (poll.status === 200) {
      status = poll.json("submission.status");
      if (TERMINAL.includes(status)) break;
    }
    sleep(0.25);
  }
  endToEnd.add(Date.now() - start);
  judged.add(1);
  check(null, { "reached terminal verdict": () => TERMINAL.includes(status) });
  sleep(0.5);
}

export function handleSummary(data) {
  const m = data.metrics;
  const stat = (name, field) =>
    m[name] && m[name].values[field] != null ? m[name].values[field].toFixed(2) : "n/a";
  const count = (name) => (m[name] ? m[name].values.count : 0);
  const rate = (name) => (m[name] ? (m[name].values.rate * 100).toFixed(2) + "%" : "n/a");

  const text = [
    "",
    "======== Capsule load test summary ========",
    `Submissions judged:      ${count("submissions_judged")}`,
    `Throughput (subs/sec):   ${m.submissions_judged ? m.submissions_judged.values.rate.toFixed(2) : "n/a"}`,
    `Submission error rate:   ${rate("submission_errors")}`,
    "",
    "HTTP request latency (ms):",
    `  p50 ${stat("http_req_duration", "med")}  p95 ${stat("http_req_duration", "p(95)")}  p99 ${stat("http_req_duration", "p(99)")}`,
    "End-to-end judge time (ms):",
    `  p50 ${stat("judge_end_to_end_ms", "med")}  p95 ${stat("judge_end_to_end_ms", "p(95)")}  p99 ${stat("judge_end_to_end_ms", "p(99)")}`,
    "===========================================",
    "",
  ].join("\n");

  return {
    stdout: text,
    "tests/load/summary.json": JSON.stringify(data, null, 2),
  };
}
