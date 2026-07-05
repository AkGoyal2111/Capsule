import type { LanguageId, ProblemDetail, ProblemSummary, SubmissionUpdate } from "../types";

/** Requests are proxied to the backend by Vite in dev (see vite.config.ts). */
const BASE = "/api";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function fetchProblems(): Promise<ProblemSummary[]> {
  const data = await json<{ problems: ProblemSummary[] }>(await fetch(`${BASE}/problems`));
  return data.problems;
}

export async function fetchProblem(slug: string): Promise<ProblemDetail> {
  const data = await json<{ problem: ProblemDetail }>(await fetch(`${BASE}/problems/${slug}`));
  return data.problem;
}

export async function createSubmission(input: {
  problemSlug: string;
  language: LanguageId;
  source: string;
}): Promise<{ id: string; status: string }> {
  return json(
    await fetch(`${BASE}/submissions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    })
  );
}

export async function fetchSubmission(id: string): Promise<SubmissionUpdate> {
  const data = await json<{ submission: SubmissionUpdate }>(await fetch(`${BASE}/submissions/${id}`));
  return data.submission;
}
