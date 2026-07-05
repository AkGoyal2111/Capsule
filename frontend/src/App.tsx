import { useCallback, useEffect, useState } from "react";
import {
  createSubmission,
  fetchProblem,
  fetchProblems,
  fetchSubmission,
} from "./api/client";
import type { LanguageId, ProblemDetail, ProblemSummary, SubmissionUpdate } from "./types";
import { TERMINAL_STATUSES } from "./types";
import { LANGUAGE_LABELS, STARTERS } from "./starters";
import { friendlyError } from "./utils/friendlyError";
import { ProblemList } from "./components/ProblemList";
import { ProblemView } from "./components/ProblemView";
import { ProblemViewSkeleton } from "./components/ProblemViewSkeleton";
import { CodeEditor } from "./components/CodeEditor";
import { VerdictPanel } from "./components/VerdictPanel";
import { ErrorBanner } from "./components/ErrorBanner";
import { ConnectionBanner } from "./components/ConnectionBanner";
import { Spinner } from "./components/Spinner";
import { useSubmissionSocket } from "./hooks/useSubmissionSocket";

const LANGUAGES: LanguageId[] = ["python", "javascript", "cpp", "java"];

export function App() {
  const [problems, setProblems] = useState<ProblemSummary[]>([]);
  const [problemsLoading, setProblemsLoading] = useState(true);
  const [problemsError, setProblemsError] = useState<string | null>(null);

  const [slug, setSlug] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const [problemLoading, setProblemLoading] = useState(false);
  const [problemError, setProblemError] = useState<string | null>(null);

  const [language, setLanguage] = useState<LanguageId>("python");
  const [source, setSource] = useState<string>(STARTERS.python);

  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [submission, setSubmission] = useState<SubmissionUpdate | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadProblems = useCallback(() => {
    setProblemsLoading(true);
    setProblemsError(null);
    fetchProblems()
      .then((list) => {
        setProblems(list);
        setSlug((prev) => prev ?? list[0]?.slug ?? null);
      })
      .catch((e) => setProblemsError(friendlyError(e)))
      .finally(() => setProblemsLoading(false));
  }, []);

  useEffect(() => {
    loadProblems();
  }, [loadProblems]);

  const loadProblem = useCallback((s: string) => {
    setProblemLoading(true);
    setProblemError(null);
    setSubmission(null);
    setSubmissionId(null);
    fetchProblem(s)
      .then(setProblem)
      .catch((e) => setProblemError(friendlyError(e)))
      .finally(() => setProblemLoading(false));
  }, []);

  useEffect(() => {
    if (slug) loadProblem(slug);
  }, [slug, loadProblem]);

  // Stream live judging updates for the active submission. Falls back to
  // polling (below) so a dropped socket never leaves the UI stuck mid-verdict.
  const onUpdate = useCallback((update: SubmissionUpdate) => {
    setSubmission(update);
    if (TERMINAL_STATUSES.has(update.status)) setSubmitting(false);
  }, []);
  const socketStatus = useSubmissionSocket(submissionId, onUpdate);

  const changeLanguage = (lang: LanguageId) => {
    setLanguage(lang);
    setSource(STARTERS[lang]);
  };

  const submit = async () => {
    if (!slug) return;
    setSubmitError(null);
    setSubmitting(true);
    setSubmission({
      id: "",
      problem: slug,
      language,
      status: "Pending",
      passedCount: 0,
      totalCount: 0,
      maxTimeMs: 0,
      maxMemoryKb: 0,
      results: [],
    });
    try {
      const { id } = await createSubmission({ problemSlug: slug, language, source });
      setSubmissionId(id);
      pollUntilDone(id);
    } catch (e) {
      setSubmitError(friendlyError(e));
      setSubmitting(false);
      setSubmission(null);
    }
  };

  const pollUntilDone = (id: string) => {
    const timer = setInterval(async () => {
      try {
        const s = await fetchSubmission(id);
        setSubmission(s);
        if (TERMINAL_STATUSES.has(s.status)) {
          setSubmitting(false);
          clearInterval(timer);
        }
      } catch {
        clearInterval(timer);
      }
    }, 1500);
    // Stop polling after 60s regardless.
    setTimeout(() => clearInterval(timer), 60_000);
  };

  return (
    <div className="flex h-screen w-screen min-w-0 overflow-hidden">
      <ProblemList
        problems={problems}
        activeSlug={slug}
        loading={problemsLoading}
        hasError={!!problemsError}
        onSelect={setSlug}
      />

      <main className="grid min-w-0 flex-1 grid-cols-2 gap-3 overflow-hidden p-3 lg:gap-4 lg:p-4">
        <section className="min-w-0 overflow-auto rounded-lg border border-edge bg-panel p-4 lg:p-5">
          {problemsError && (
            <ErrorBanner message={problemsError} onRetry={loadProblems} />
          )}
          {problemError && slug && (
            <ErrorBanner
              message={problemError}
              onRetry={() => loadProblem(slug)}
              onDismiss={() => setProblemError(null)}
            />
          )}
          {problemLoading && <ProblemViewSkeleton />}
          {!problemLoading && problem && <ProblemView problem={problem} />}
          {!problemLoading && !problem && !problemError && (
            <p className="text-sm text-slate-400">Select a problem to begin.</p>
          )}
        </section>

        <section className="flex min-w-0 flex-col gap-3 overflow-hidden">
          <ConnectionBanner status={socketStatus} />

          {submitError && (
            <ErrorBanner message={submitError} onDismiss={() => setSubmitError(null)} />
          )}

          <div className="flex items-center justify-between gap-2">
            <select
              value={language}
              onChange={(e) => changeLanguage(e.target.value as LanguageId)}
              className="rounded-md border border-edge bg-panel px-3 py-1.5 text-sm"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_LABELS[l]}
                </option>
              ))}
            </select>
            <button
              onClick={submit}
              disabled={submitting || !problem}
              className="inline-flex items-center gap-2 rounded-md bg-sky-500 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Spinner className="h-3.5 w-3.5" />}
              {submitting ? "Judging…" : "Submit"}
            </button>
          </div>

          <div className="min-h-0 flex-1">
            <CodeEditor language={language} value={source} onChange={setSource} />
          </div>

          <VerdictPanel submission={submission} />
        </section>
      </main>
    </div>
  );
}
