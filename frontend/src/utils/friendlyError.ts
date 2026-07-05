/** Turn a raw fetch/network error into something a user can act on. */
export function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/failed to fetch|networkerror|load failed|ECONNREFUSED/i.test(raw)) {
    return "Can't reach the Capsule API. Check that the backend server is running.";
  }
  return raw;
}
