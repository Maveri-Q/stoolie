import assert from 'node:assert/strict'
import { test } from 'node:test'

import { DAY, HOUR, type Grade } from './grade.ts'
import { countdownWords, dueForRecheck, firstDayResultIn } from './recheck.ts'

const t0 = 1_765_000_000_000
const grade = (h1: Grade['results']['h1'], h24: Grade['results']['h24'], d7: Grade['results']['d7']): Grade => ({ entry: 1, results: { h1, h24, d7 }, headStart: null })
const done = { kind: 'done', change: -0.5 } as const
const pending = { kind: 'pending' } as const

test('saved grade stays as is while no pending time has passed', () => {
  assert.equal(dueForRecheck(t0, grade(done, pending, pending), t0 + 3 * HOUR), false)
  assert.equal(dueForRecheck(t0, grade(done, done, pending), t0 + 6 * DAY), false)
})

test('needs fresh prices once a pending time passes', () => {
  assert.equal(dueForRecheck(t0, grade(pending, pending, pending), t0 + HOUR), true)
  assert.equal(dueForRecheck(t0, grade(done, pending, pending), t0 + DAY + 1), true)
  assert.equal(dueForRecheck(t0, grade(done, done, pending), t0 + 7 * DAY), true)
})

test('a finished grade never needs fresh prices', () => {
  assert.equal(dueForRecheck(t0, grade(done, done, { kind: 'no-price' }), t0 + 30 * DAY), false)
})

test('countdown to the first 24-hour result', () => {
  assert.equal(firstDayResultIn([t0, t0 + 2 * HOUR], t0 + HOUR), 23 * HOUR)
  assert.equal(firstDayResultIn([t0 - 2 * DAY], t0), null)
  assert.equal(firstDayResultIn([], t0), null)
  assert.equal(countdownWords(23 * HOUR), 'In 23h')
  assert.equal(countdownWords(22 * HOUR + 1), 'In 23h')
  assert.equal(countdownWords(40 * 60_000), 'In 40m')
  assert.equal(countdownWords(10_000), 'In 1m')
})
