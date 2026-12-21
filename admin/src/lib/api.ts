/**
 * Admin API client backed by the Cloudflare Worker → Turso layer.
 *
 * `poll()` replaces Firestore onSnapshot: it polls while the tab is visible
 * and returns an unsubscribe function, so existing call sites keep working.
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
  ms: number,
  onData: (d: T) => void,
  onError?: (e: Error) => void,
): () => void {
  let stopped = false;
  let last = 0;

  const load = async (force = false) => {
    if (stopped || (!force && (document.hidden || Date.now() - last < ms))) return;
    last = Date.now();
    try {
      const data = await api<T>(path);
      if (!stopped) onData(data);
    } catch (e) {
      onError?.(e as Error);
    }
  };

  load(true);
  const timer = setInterval(load, ms);
  return () => { stopped = true; clearInterval(timer); };
}
