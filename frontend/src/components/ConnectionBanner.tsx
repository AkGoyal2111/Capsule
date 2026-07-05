import { Spinner } from "./Spinner";
import type { SocketStatus } from "../hooks/useSubmissionSocket";

/** Only worth interrupting the user for states where live updates aren't flowing. */
export function ConnectionBanner({ status }: { status: SocketStatus }) {
  if (status === "connected" || status === "connecting") return null;

  return (
    <div className="mb-3 flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
      <Spinner className="h-3.5 w-3.5" />
      {status === "reconnecting"
        ? "Reconnecting to live updates…"
        : "Live updates disconnected — results will still refresh automatically."}
    </div>
  );
}
