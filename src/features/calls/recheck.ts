// When a saved grade needs fresh prices. A result is "pending" only while its
// time (1 h, 24 h, 7 d after the call) hasn't come yet. So a saved grade is still
// right until one of those times passes; until then the app shows it as is.
import { HORIZONS, type Grade, type Horizon } from './grade.ts'

export function dueForRecheck(callTime: number, grade: Grade, now: number): boolean {
  return (Object.keys(HORIZONS) as Horizon[]).some((h) => grade.results[h].kind === 'pending' && callTime + HORIZONS[h] <= now)
}
