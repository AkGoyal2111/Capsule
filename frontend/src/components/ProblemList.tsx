import type { ProblemSummary } from "../types";
import { Skeleton } from "./Skeleton";

const DIFFICULTY_COLOR: Record<string, string> = {
  Easy: "text-emerald-400",
  Medium: "text-amber-400",
  Hard: "text-rose-400",
};

export function ProblemList({
  problems,
  activeSlug,
  loading,
  hasError,
  onSelect,
}: {
  problems: ProblemSummary[];
  activeSlug: string | null;
  loading: boolean;
  hasError?: boolean;
  onSelect: (slug: string) => void;
}) {
  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-edge bg-panel">
      <div className="border-b border-edge px-4 py-3">
        <h1 className="text-lg font-bold tracking-tight">Capsule</h1>
        <p className="text-xs text-slate-400">Sandboxed code execution engine</p>
      </div>
      <nav className="flex-1 overflow-auto p-2">
        {loading && (
          <div className="space-y-2 p-1">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        )}
        {!loading && !hasError && problems.length === 0 && (
          <p className="px-2 py-4 text-sm text-slate-500">No problems yet. Run the seed script.</p>
        )}
        {!loading &&
          problems.map((p) => (
            <button
              key={p.slug}
              onClick={() => onSelect(p.slug)}
              className={`mb-1 w-full rounded-md px-3 py-2 text-left transition ${
                activeSlug === p.slug ? "bg-sky-500/15 ring-1 ring-sky-500/40" : "hover:bg-white/5"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{p.title}</span>
                <span className={`text-[10px] font-semibold ${DIFFICULTY_COLOR[p.difficulty]}`}>
                  {p.difficulty}
                </span>
              </div>
              {p.tags.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {p.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
      </nav>
    </aside>
  );
}
