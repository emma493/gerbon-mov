const UNITS: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

/** 103 → 103, 126636 → 126.636K, 1458000 → 1.458M. Cuts off, never rounds up. */
export function short(n: number): string {
  const unit = UNITS.find(([size]) => Math.abs(n) >= size);
  if (!unit) return String(n);
  return `${Math.trunc(n / (unit[0] / 1000)) / 1000}${unit[1]}`;
}

export const exact = (n: number) => n.toLocaleString('en-US');
