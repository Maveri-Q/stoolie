// When a saved grade needs fresh prices. A result is "pending" only while its
// time (1 h, 24 h, 7 d after the call) hasn't come yet. So a saved grade is still
// right until one of those times passes; until then the app shows it as is.
import { HORIZONS, type Grade, type Horizon } from './grade.ts'

export function dueForRecheck(callTime: number, grade: Grade, now: number): boolean {
  return (Object.keys(HORIZONS) as Horizon[]).some((h) => grade.results[h].kind === 'pending' && callTime + HORIZONS[h] <= now)
}

/** Time until the first call without a result turns 24 hours old, or null if none is waiting. */
export function firstDayResultIn(callTimes: number[], now: number): number | null {
  const waits = callTimes.map((t) => t + HORIZONS.h24 - now).filter((ms) => ms > 0)
  return waits.length ? Math.min(...waits) : null
}

/** "In 23h", or "In 40m" under an hour. Rounds up, so it never says "In 0m". */
export function countdownWords(ms: number): string {
  const HOUR_MS = HORIZONS.h1
  return ms >= HOUR_MS ? `In ${Math.ceil(ms / HOUR_MS)}h` : `In ${Math.max(1, Math.ceil(ms / 60_000))}m`
}
