export type LanguageId = "python" | "javascript" | "cpp" | "java";

export interface ProblemSummary {
  slug: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  tags: string[];
}

export interface Sample {
  input: string;
  expectedOutput: string;
}

export interface ProblemDetail {
  slug: string;
  title: string;
  statement: string;
  difficulty: "Easy" | "Medium" | "Hard";
  tags: string[];
  timeLimitMs: number;
  memoryLimitMb: number;
  samples: Sample[];
}

export interface TestCaseResult {
  index: number;
  verdict: string;
  timeMs: number;
  memoryKb: number;
  message?: string;
}

export interface SubmissionUpdate {
  id: string;
  problem: string;
  language: LanguageId;
  status: string;
  passedCount: number;
  totalCount: number;
  maxTimeMs: number;
  maxMemoryKb: number;
  message?: string;
  results: TestCaseResult[];
}

/** Verdicts that mean judging is finished. */
export const TERMINAL_STATUSES = new Set([
  "Accepted",
  "Wrong Answer",
  "Time Limit Exceeded",
  "Memory Limit Exceeded",
  "Runtime Error",
  "Compilation Error",
  "Internal Error",
]);
