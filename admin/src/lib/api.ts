/**
 * Admin API client backed by the Cloudflare Worker → Turso layer.
 *
 * `poll()` loads data once (no auto-refresh) and returns an unsubscribe
 * function, so existing call sites keep working.
 */

export async function api<T = any>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const res = await fetch(`/api/admin/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}

/**
 * Poll-based replacement for onSnapshot. Calls onData immediately, then
 * re-fetches every `ms` ms while the document is visible. Returns an
 * unsubscribe function.
 */
export function poll<T>(
  path: string,
  _ms: number,
  onData: (d: T) => void,
  onError?: (e: Error) => void,
): () => void {
  let stopped = false;
  api<T>(path)
    .then((data) => { if (!stopped) onData(data); })
    .catch((e) => { if (!stopped) onError?.(e as Error); });
  return () => { stopped = true; };
}
