// COPY of the app's grading maths (C:\stoolie\src\features\calls\grade.ts), so Blinks grade
// exactly like the app. grade-copy.test.ts fails if the two ever differ. Edit the app's file, then copy.
// Stoolie's grading maths. Pure code, no network, tested in grade.test.ts.
//
// The rules, in plain words:
// - A call is the FIRST time a group posts a coin's address. Later posts of the
//   same coin ("UPDATE $X 3.2x From Call!") are brags, not new calls.
// - The call time is when the message was sent (or when we caught it, if the
//   chat app gave no sent time).
// - "Price at a time" is the closing price of the last Coingecko candle that
//   started at or before that time. For the entry and the 1-hour result we use
//   1-minute candles. For 24 hours and 7 days we use 1-hour candles, so those
//   prices can be up to an hour later than the exact mark.
// - A result is the % change from the entry price. If that moment hasn't come
//   yet, the result is "pending". If Coingecko has no price, it is "no price".
// - "Head start" is how much the price had already moved between the message
//   being sent and it reaching your phone. Only shown when it arrived 1+ minute late.

/** One price candle: start time in ms and closing price in USD. */
export type Candle = { t: number; close: number }

export const HOUR = 3_600_000
export const DAY = 24 * HOUR
export const HORIZONS = { h1: HOUR, h24: DAY, d7: 7 * DAY } as const
export type Horizon = keyof typeof HORIZONS

/** Smallest sample we show as a pattern. Below this it is an early signal. */
export const MIN_SAMPLE = 10

/** Coingecko returns [seconds, open, high, low, close, volume] rows, newest first. */
export function candlesFromCoingecko(rows: number[][]): Candle[] {
  return rows
    .filter((r) => r.length >= 5 && Number.isFinite(r[4]) && r[4] > 0)
    .map((r) => ({ t: r[0] * 1000, close: r[4] }))
    .sort((a, b) => a.t - b.t)
}

/** Close of the last candle that started at or before `t`. Null if none did. */
export function priceAt(candles: Candle[], t: number): number | null {
  let found: number | null = null
  for (const c of candles) {
    if (c.t > t) break
    found = c.close
  }
  return found
}

export type Result = { kind: 'done'; change: number } | { kind: 'pending' } | { kind: 'no-price' }

export type Grade = {
  entry: number | null
  results: Record<Horizon, Result>
  /** Change between sent and caught, or null when it wasn't late enough to matter. */
  headStart: number | null
}

function change(from: number, to: number): number {
  return to / from - 1
}

export function gradeCall(input: {
  callTime: number
  caughtAt: number
  minute: Candle[]
  hour: Candle[]
  now: number
}): Grade {
  const { callTime, caughtAt, minute, hour, now } = input
  const entry = priceAt(minute, callTime)

  const result = (h: Horizon): Result => {
    const at = callTime + HORIZONS[h]
    if (at > now) return { kind: 'pending' }
    if (entry === null) return { kind: 'no-price' }
    const p = h === 'h1' ? priceAt(minute, at) : priceAt(hour, at)
    return p === null ? { kind: 'no-price' } : { kind: 'done', change: change(entry, p) }
  }

  let headStart: number | null = null
  if (entry !== null && caughtAt - callTime >= 60_000) {
    const atCatch = priceAt(minute, caughtAt)
    if (atCatch !== null) headStart = change(entry, atCatch)
  }

  return { entry, results: { h1: result('h1'), h24: result('h24'), d7: result('d7') }, headStart }
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export type GroupRecord = {
  /** Every first-post call we caught from this group. */
  calls: number
  /** Calls with a finished 24-hour result. This is the sample size. */
  graded: number
  median24h: number | null
  /** Calls at least doubled after 24 hours. */
  doubled: number
  /** Calls down more than half after 24 hours. */
  halved: number
  early: boolean
}

export function groupRecord(grades: Grade[]): GroupRecord {
  const done = grades.flatMap((g) => (g.results.h24.kind === 'done' ? [g.results.h24.change] : []))
  return {
    calls: grades.length,
    graded: done.length,
    median24h: median(done),
    doubled: done.filter((c) => c >= 1).length,
    halved: done.filter((c) => c <= -0.5).length,
    early: done.length < MIN_SAMPLE,
  }
}

/** A % change as fans write it: "+42%", "-61%", "+3.2x" when it more than doubled. */
export function formatChange(c: number): string {
  if (c >= 1) return `${(c + 1).toFixed(1)}x`
  const pct = Math.round(c * 100)
  return `${pct > 0 ? '+' : ''}${pct}%`
}
