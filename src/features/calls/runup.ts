// "Already up before they posted": how much a coin's price moved in the hour
// before a group posted it. Pure code, no network, tested in runup.test.ts.
//
// The rules, in plain words:
// - The window is the hour before the call time. If the coin is younger than
//   that, the window starts at its first candle (so it can be shorter).
// - Start price = close of the first 1-minute candle in the window.
//   End price = price at the call, the same entry price grade.ts uses.
// - We need at least MIN_WINDOW_MS of history before the call. Less than that
//   is "no price history before the call", never a guess.
// - This shows timing only. It does not prove who bought first.
import { HOUR, median, priceAt, type Candle } from './grade.ts'

export const RUNUP_WINDOW_MS = HOUR
export const MIN_WINDOW_MS = 5 * 60_000
/** A run-up this big or more counts as "already ran" in the group summary. */
export const RAN_UP = 0.5

export type Runup = {
  /** % change from the start of the window to the call, e.g. 3.19 = +319%. */
  change: number
  /** How long the window really was, in ms (at most one hour). */
  windowMs: number
}

export function runupBefore(minute: Candle[], callTime: number): Runup | null {
  const entry = priceAt(minute, callTime)
  if (entry === null) return null
  const first = minute.find((c) => c.t >= callTime - RUNUP_WINDOW_MS && c.t <= callTime)
  if (!first) return null
  const windowMs = callTime - first.t
  if (windowMs < MIN_WINDOW_MS) return null
  return { change: entry / first.close - 1, windowMs }
}

export type RunupRecord = {
  /** Calls with a run-up we could measure. This is the sample size. */
  checked: number
  median: number | null
  /** Calls already up RAN_UP (50%) or more before the post. */
  ranUp: number
  /** Of those, how many have a 24-hour result yet. */
  ranUpChecked: number
  /** Of those with a 24-hour result, how many were down. */
  ranUpThenFell: number
}

export function runupRecord(items: { runup: Runup | null; after24h: number | null }[]): RunupRecord {
  const measured = items.filter((i): i is { runup: Runup; after24h: number | null } => i.runup !== null)
  const ran = measured.filter((i) => i.runup.change >= RAN_UP)
  return {
    checked: measured.length,
    median: median(measured.map((i) => i.runup.change)),
    ranUp: ran.length,
    ranUpChecked: ran.filter((i) => i.after24h !== null).length,
    ranUpThenFell: ran.filter((i) => i.after24h !== null && i.after24h < 0).length,
  }
}

/** "the hour" or "the 31 minutes", for "in the 31 minutes before they posted". */
export function windowWords(ms: number): string {
  const m = Math.round(ms / 60_000)
  if (m >= 58) return 'the hour'
  return `the ${m} minutes`
}
