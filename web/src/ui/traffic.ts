export const trafficPct = (used: number, limit: number) => (limit > 0 ? Math.min(100, (used / limit) * 100) : 0)

// Default colour normally, amber from 80%, red when the limit is used up.
export const trafficColor = (pct: number) => (pct >= 100 ? 'red' : pct >= 80 ? 'yellow' : undefined)
