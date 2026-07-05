import { Spinner } from "./Spinner";

// green=Accepted, red=Wrong Answer, yellow=TLE, orange=MLE/RE, purple=Compilation Error.
const COLORS: Record<string, string> = {
  Accepted: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  "Wrong Answer": "bg-red-500/15 text-red-300 border-red-500/40",
  "Time Limit Exceeded": "bg-yellow-500/15 text-yellow-300 border-yellow-500/40",
  "Memory Limit Exceeded": "bg-orange-500/15 text-orange-300 border-orange-500/40",
  "Runtime Error": "bg-orange-500/15 text-orange-300 border-orange-500/40",
  "Compilation Error": "bg-purple-500/15 text-purple-300 border-purple-500/40",
  "Internal Error": "bg-slate-500/15 text-slate-300 border-slate-500/40",
  Running: "bg-sky-500/15 text-sky-300 border-sky-500/40",
  Pending: "bg-slate-500/15 text-slate-300 border-slate-500/40",
};

const IN_PROGRESS = new Set(["Pending", "Running"]);

export function VerdictBadge({ status }: { status: string }) {
  const cls = COLORS[status] ?? COLORS["Internal Error"];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${cls}`}
    >
      {IN_PROGRESS.has(status) && <Spinner className="h-3 w-3" />}
      {status}
    </span>
  );
}
