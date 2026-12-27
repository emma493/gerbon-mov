// Remembers watched videos in this browser, oldest first
const KEY = "gm_seen_v1";
const MAX = 10000;

let seen;
try { seen = new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch (e) { seen = new Set(); }

export function markSeen(id) {
  if (!id) return;
  seen.delete(id); // re-adding moves it to the newest end
  seen.add(id);
  if (seen.size > MAX) seen.delete(seen.values().next().value);
  try { localStorage.setItem(KEY, JSON.stringify([...seen])); } catch (e) { /* blocked or full */ }
}

/** Unseen videos first (in the order given), then the ones watched longest ago. */
export function unseenFirst(list) {
  const rank = new Map([...seen].map((id, i) => [id, i]));
  return [...list].sort((a, b) => (rank.get(a.id) ?? -1) - (rank.get(b.id) ?? -1));
}
