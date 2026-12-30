import { useSyncExternalStore } from 'react';

// Days are UTC (same as Ghana time), matching how visits are stored.
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => iso(new Date(Date.parse(day) + n * 864e5));
export const PRESETS = ['today', 'yesterday', '7', '30', '90'] as const;
export const LABELS: Record<string, string> = {
  today: 'Today', yesterday: 'Yesterday', '7': 'Last 7 days', '30': 'Last 30 days', '90': 'Last 90 days',
};

export type Choice = { preset: string; from?: string; to?: string };

export function resolve({ preset, from, to }: Choice) {
  const today = iso(new Date());
  if (preset === 'custom') return { from: from!, to: to! };
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'yesterday') return { from: addDays(today, -1), to: addDays(today, -1) };
  return { from: addDays(today, 1 - Number(preset)), to: today };
}

export const pretty = (day: string) =>
  new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// Kept in memory only: shared by every page, back to Today on reload.
let choice: Choice = { preset: 'today' };
const listeners = new Set<() => void>();
export const setChoice = (next: Choice) => { choice = next; listeners.forEach((f) => f()); };

export function useRange() {
  const current = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => choice);
  const { from, to } = resolve(current);
  const label = LABELS[current.preset] ?? (from === to ? pretty(from) : `${pretty(from)} – ${pretty(to)}`);
  return { preset: current.preset, from, to, label, query: `from=${from}&to=${to}` };
}
