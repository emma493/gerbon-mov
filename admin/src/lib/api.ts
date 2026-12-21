/**
 * Admin API client backed by the Cloudflare Worker → Turso layer.
 *
 * Every request carries `Authorization: Bearer <admin_token>`. The token is
 * persisted in localStorage as `admin_token` and prompted for on first use.
 *
 * `poll()` replaces Firestore onSnapshot: it polls while the tab is visible
 * and returns an unsubscribe function, so existing call sites keep working.
 */

let token = localStorage.getItem('admin_token');

async function ensureToken(): Promise<string> {
  if (!token) {
    token = window.prompt('Admin password') || '';
    localStorage.setItem('admin_token', token);
  }
  return token;
}

export async function api<T = any>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const t = await ensureToken();
  const res = await fetch(`/api/admin/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${t}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) {
    localStorage.removeItem('admin_token');
    token = '';
    throw new Error('unauthorized');
  }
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
