import { test } from 'node:test'
import assert from 'node:assert/strict'

import { formatPrice, groupHash, receiptMemo } from './receipt-memo.ts'

test('groupHash is stable, short, and hides the group', () => {
  const h = groupHash('tg:-1001234567890')
  assert.equal(h.length, 16)
  assert.match(h, /^[0-9a-f]{16}$/)
  assert.equal(h, groupHash('tg:-1001234567890'))
  assert.notEqual(h, groupHash('tg:-1001234567891'))
  assert.ok(!h.includes('1234567890'))
})

test('formatPrice keeps 4 significant digits without e-notation', () => {
  assert.equal(formatPrice(0.00001234567), '0.00001235')
  assert.equal(formatPrice(1.5), '1.5')
  assert.equal(formatPrice(123.456), '123.5')
  assert.equal(formatPrice(0), 'none')
})

test('receiptMemo has the agreed fields and no private text', () => {
  const memo = receiptMemo({
    group: 'tg:-100555',
    address: 'G1TGq2t1Vx7uAAAAAAAAAAAAAAAAAAAAAAAAAAApump',
    callTime: Date.UTC(2026, 11, 12, 11, 2, 0, 400),
    caughtAt: Date.UTC(2026, 11, 12, 11, 2, 14),
    entry: 0.0000321,
  })
  assert.equal(
    memo,
    `stoolie-call v1 coin=G1TGq2t1Vx7uAAAAAAAAAAAAAAAAAAAAAAAAAAApump sent=2026-12-12T11:02:00Z seen=2026-12-12T11:02:14Z group=${groupHash('tg:-100555')} price=0.0000321`,
  )
  assert.ok(new TextEncoder().encode(memo).length < 300)
  assert.ok(!memo.includes('-100555'))
})

test('receiptMemo says none when there was no price', () => {
  const memo = receiptMemo({ group: 'x', address: 'A', callTime: 0, caughtAt: 0, entry: null })
  assert.ok(memo.endsWith('price=none'))
})
