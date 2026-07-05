import type { ProblemDetail } from "../types";

export function ProblemView({ problem }: { problem: ProblemDetail }) {
  return (
    <div className="overflow-auto">
      <h2 className="text-xl font-bold">{problem.title}</h2>
      <div className="mt-1 flex gap-4 text-xs text-slate-400">
        <span>Time limit: {problem.timeLimitMs} ms</span>
        <span>Memory limit: {problem.memoryLimitMb} MB</span>
      </div>

      <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
        {problem.statement}
      </p>

      {problem.samples.length > 0 && (
        <section className="mt-6">
          <h3 className="mb-2 text-sm font-semibold text-slate-300">Examples</h3>
          <div className="space-y-3">
            {problem.samples.map((s, i) => (
              <div key={i} className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">Input</div>
                  <pre className="rounded bg-black/40 p-2 text-xs text-slate-200">{s.input}</pre>
                </div>
                <div>
                  <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">Output</div>
                  <pre className="rounded bg-black/40 p-2 text-xs text-slate-200">
                    {s.expectedOutput}
                  </pre>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
