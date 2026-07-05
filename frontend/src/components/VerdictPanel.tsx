import type { SubmissionUpdate } from "../types";
import { VerdictBadge } from "./VerdictBadge";

const IN_PROGRESS = new Set(["Pending", "Running"]);

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-edge bg-black/20 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-semibold text-slate-200">{value}</div>
    </div>
  );
}

export function VerdictPanel({ submission }: { submission: SubmissionUpdate | null }) {
  if (!submission) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-edge bg-panel p-8 text-center">
        <div className="text-2xl">🧪</div>
        <p className="text-sm font-medium text-slate-300">No submissions yet</p>
        <p className="text-xs text-slate-500">Write a solution and hit Submit to see a verdict here.</p>
      </div>
    );
  }

  const inProgress = IN_PROGRESS.has(submission.status);

  return (
    <div className="max-h-72 overflow-auto rounded-lg border border-edge bg-panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <VerdictBadge status={submission.status} />
        <span className="text-xs text-slate-400">
          {submission.passedCount}/{submission.totalCount || "?"} passed
        </span>
      </div>

      {inProgress ? (
        <div className="mb-3 h-9 animate-pulse rounded-md bg-white/5" />
      ) : (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <StatTile label="Runtime" value={`${submission.maxTimeMs} ms`} />
          <StatTile label="Memory" value={`${(submission.maxMemoryKb / 1024).toFixed(1)} MB`} />
        </div>
      )}

      {submission.message && (
        <pre className="mb-3 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-3 text-xs leading-relaxed text-rose-200">
          {submission.message}
        </pre>
      )}

      {submission.results.length > 0 && (
        <ol className="space-y-1.5">
          {submission.results.map((r) => (
            <li
              key={r.index}
              className="flex items-center justify-between gap-3 rounded-md bg-black/20 px-3 py-2 text-xs"
            >
              <span className="font-medium text-slate-300">Test #{r.index + 1}</span>
              <span className="flex items-center gap-3">
                <span className="whitespace-nowrap text-slate-500">
                  {r.timeMs} ms · {(r.memoryKb / 1024).toFixed(1)} MB
                </span>
                <VerdictBadge status={r.verdict} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
