/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  candlesFromCoingecko,
  DAY,
  formatChange,
  gradeCall,
  groupRecord,
  HOUR,
  median,
  priceAt,
  type Candle,
} from './grade.ts'

const T0 = Date.UTC(2026, 11, 10, 11, 2, 30) // a call sent at 11:02:30 UTC
const MIN = 60_000

// Minute candles around the call. Hand-picked prices.
const minute: Candle[] = [
  { t: T0 - 2 * MIN - 30_000, close: 1.0 }, // 11:00
  { t: T0 - 30_000, close: 2.0 }, // 11:02, the minute the call was sent in
  { t: T0 + 2 * MIN - 30_000, close: 3.0 }, // 11:04
  { t: T0 + HOUR - 30_000, close: 0.5 }, // 12:02
]
const hour: Candle[] = [
  { t: T0 - 2 * MIN - 30_000, close: 1.0 }, // 11:00
  { t: T0 + DAY - 2 * MIN - 30_000, close: 0.25 }, // 11:00 next day
]

test('turns Coingecko rows (newest first, seconds) into sorted candles', () => {
  const c = candlesFromCoingecko([
    [200, 1, 1, 1, 5, 9],
    [100, 1, 1, 1, 4, 9],
    [150, 1, 1, 1, 0, 9], // zero price is dropped
  ])
  assert.deepEqual(c, [
    { t: 100_000, close: 4 },
    { t: 200_000, close: 5 },
  ])
})

test('price at a time is the close of the last candle started at or before it', () => {
  assert.equal(priceAt(minute, T0), 2.0)
  assert.equal(priceAt(minute, T0 + MIN), 2.0) // no candle at 11:03, so 11:02 still counts
  assert.equal(priceAt(minute, T0 + 2 * MIN), 3.0)
  assert.equal(priceAt(minute, T0 - 10 * MIN), null) // before the coin traded
})

test('grades a call at 1 hour and 24 hours; 7 days still pending', () => {
  const g = gradeCall({ callTime: T0, caughtAt: T0 + 5_000, minute, hour, now: T0 + 2 * DAY })
  assert.equal(g.entry, 2.0)
  // 1h: 2.0 -> 0.5 is -75%
  assert.deepEqual(g.results.h1, { kind: 'done', change: -0.75 })
  // 24h: 2.0 -> 0.25 is -87.5%
  assert.deepEqual(g.results.h24, { kind: 'done', change: -0.875 })
  assert.deepEqual(g.results.d7, { kind: 'pending' })
  assert.equal(g.headStart, null) // caught 5 seconds after, not late
})

test('head start: price had moved +50% by the time a late call arrived', () => {
  // Caught 2.5 minutes late, when the price was 3.0. 2.0 -> 3.0 is +50%.
  const g = gradeCall({ callTime: T0, caughtAt: T0 + 2.5 * MIN, minute, hour, now: T0 + 10 * MIN })
  assert.equal(g.headStart, 0.5)
  assert.deepEqual(g.results.h1, { kind: 'pending' })
})

test('no entry price means no results, never a guess', () => {
  const g = gradeCall({ callTime: T0 - HOUR, caughtAt: T0 - HOUR, minute, hour, now: T0 + 2 * DAY })
  assert.equal(g.entry, null)
  assert.deepEqual(g.results.h1, { kind: 'no-price' })
  assert.deepEqual(g.results.h24, { kind: 'no-price' })
})

test('median of odd and even lists', () => {
  assert.equal(median([3, -1, 2]), 2)
  assert.equal(median([-0.5, 0.5, 1, -1]), 0)
  assert.equal(median([]), null)
})

test('group record counts only finished 24-hour results and flags small samples', () => {
  const done = (c: number) => ({ entry: 1, results: { h1: { kind: 'pending' as const }, h24: { kind: 'done' as const, change: c }, d7: { kind: 'pending' as const } }, headStart: null })
  const pending = { entry: 1, results: { h1: { kind: 'pending' as const }, h24: { kind: 'pending' as const }, d7: { kind: 'pending' as const } }, headStart: null }
  const r = groupRecord([done(-0.6), done(1.5), done(-0.2), pending])
  assert.equal(r.calls, 4)
  assert.equal(r.graded, 3)
  assert.equal(r.median24h, -0.2)
  assert.equal(r.doubled, 1)
  assert.equal(r.halved, 1)
  assert.equal(r.early, true)
})

test('formats changes the way fans read them', () => {
  assert.equal(formatChange(-0.612), '-61%')
  assert.equal(formatChange(0.42), '+42%')
  assert.equal(formatChange(2.2), '3.2x')
  assert.equal(formatChange(0), '0%')
})
