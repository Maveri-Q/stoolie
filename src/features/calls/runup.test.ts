/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { HOUR, type Candle } from './grade.ts'
import { runupBefore, runupRecord, windowWords } from './runup.ts'

const T = Date.UTC(2026, 11, 14, 18, 1, 30) // a call sent at 18:01:30 UTC
const MIN = 60_000

test('run-up over a full hour: first candle in the window to the price at the call', () => {
  const minute: Candle[] = [
    { t: T - 2 * HOUR, close: 9 }, // before the window, ignored
    { t: T - HOUR + 30_000, close: 0.5 }, // first candle in the window
    { t: T - 30 * MIN, close: 1.2 },
    { t: T - 30_000, close: 2.0 }, // price at the call
    { t: T + 5 * MIN, close: 0.1 }, // after the call, ignored
  ]
  const r = runupBefore(minute, T)
  assert.ok(r)
  assert.equal(r.change, 3) // 0.5 to 2.0 = +300%
  assert.equal(r.windowMs, HOUR - 30_000)
  assert.equal(windowWords(r.windowMs), 'the hour')
})

test('young coin: window starts at its first candle', () => {
  const minute: Candle[] = [
    { t: T - 31 * MIN, close: 1 },
    { t: T - 10 * MIN, close: 4.19 },
  ]
  const r = runupBefore(minute, T)
  assert.ok(r)
  assert.ok(Math.abs(r.change - 3.19) < 1e-9) // +319%
  assert.equal(windowWords(r.windowMs), 'the 31 minutes')
})

test('price fell before the post', () => {
  const r = runupBefore([{ t: T - 20 * MIN, close: 2 }, { t: T - MIN, close: 0.5 }], T)
  assert.equal(r?.change, -0.75)
})

test('less than 5 minutes of history, or none, is null, never a guess', () => {
  assert.equal(runupBefore([], T), null)
  assert.equal(runupBefore([{ t: T - 4 * MIN, close: 1 }], T), null)
  assert.equal(runupBefore([{ t: T + MIN, close: 1 }], T), null)
})

test('group run-up record', () => {
  const run = (change: number) => ({ change, windowMs: HOUR })
  const rec = runupRecord([
    { runup: run(3), after24h: -0.6 }, // ran up, then fell
    { runup: run(0.5), after24h: 0.2 }, // ran up, then rose
    { runup: run(1), after24h: null }, // ran up, 24h not known yet
    { runup: run(-0.2), after24h: -0.9 },
    { runup: null, after24h: -0.5 }, // not measured, left out
  ])
  assert.equal(rec.checked, 4)
  assert.equal(rec.median, 0.75) // middle of -0.2, 0.5, 1, 3
  assert.equal(rec.ranUp, 3)
  assert.equal(rec.ranUpChecked, 2)
  assert.equal(rec.ranUpThenFell, 1)
  assert.deepEqual(runupRecord([]), { checked: 0, median: null, ranUp: 0, ranUpChecked: 0, ranUpThenFell: 0 })
})
