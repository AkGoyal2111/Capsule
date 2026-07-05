export type LanguageId = "python" | "javascript" | "cpp" | "java";

/** Verdicts returned by the evaluator. `Pending`/`Running` are transient states. */
export enum Verdict {
  Pending = "Pending",
  Running = "Running",
  Accepted = "Accepted",
  WrongAnswer = "Wrong Answer",
  TimeLimitExceeded = "Time Limit Exceeded",
  MemoryLimitExceeded = "Memory Limit Exceeded",
  RuntimeError = "Runtime Error",
  CompilationError = "Compilation Error",
  InternalError = "Internal Error",
}

/** Result of running the program against a single test case. */
export interface TestCaseResult {
  index: number;
  verdict: Verdict;
  timeMs: number;
  memoryKb: number;
  /** Only populated for non-accepted verdicts, and never for hidden test cases. */
  message?: string;
}

/** Raw outcome of running a compiled/interpreted program once inside a container. */
export interface RunOutcome {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  oomKilled: boolean;
  timeMs: number;
  memoryKb: number;
}

export interface LanguageSpec {
  id: LanguageId;
  label: string;
  /** Docker image used to run submissions for this language. */
  image: string;
  /** Source filename written into the container workspace. */
  sourceFile: string;
  /**
   * Optional compile step. Runs once before the program is executed against test
   * cases. A non-zero exit here yields a `Compilation Error` verdict.
   */
  compile?: string[];
  /** Command used to run the program (stdin is piped in per test case). */
  run: string[];
}
