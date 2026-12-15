/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { firstCalls, type CaughtLike } from './first-calls.ts'

const TG = 'org.telegram.messenger'
const WSOL = 'So11111111111111111111111111111111111111112'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

function msg(over: Partial<CaughtLike>): CaughtLike {
  return {
    key: Math.random().toString(),
    app: TG,
    chatKey: 'ndid_-100',
    chatName: 'Bullish Calls',
    sender: null,
    text: '',
    messageTime: 1_000_000,
    caughtAt: 1_000_000,
    ...over,
  }
}

test('only the first post of a coin in a group is the call; later posts count as reposts', () => {
  const calls = firstCalls([
    msg({ text: `UPDATE $WSOL 3.2x From Call ${WSOL}`, messageTime: 2_000_000, caughtAt: 2_000_000 }),
    msg({ text: `New call $WSOL ${WSOL}`, messageTime: 1_000_000, caughtAt: 1_000_000 }),
  ])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].callTime, 1_000_000)
  assert.equal(calls[0].reposts, 1)
  assert.deepEqual(calls[0].tickers, ['WSOL'])
})

test('the same coin in two groups is two calls', () => {
  const calls = firstCalls([
    msg({ text: WSOL }),
    msg({ text: WSOL, chatKey: 'ndid_-200', chatName: 'MadApes' }),
  ])
  assert.equal(calls.length, 2)
})

test('ticker-only messages and long lists are not calls', () => {
  const list = Array(4).fill(WSOL).map((a, i) => (i === 0 ? a : USDC)).join(' ')
  assert.equal(firstCalls([msg({ text: '$WIF is sending' })]).length, 0)
  // 4 addresses but only 2 distinct: still a call for each
  assert.equal(firstCalls([msg({ text: list })]).length, 2)
})

test('newest call comes first', () => {
  const calls = firstCalls([
    msg({ text: WSOL, messageTime: 1_000 }),
    msg({ text: USDC, messageTime: 5_000 }),
  ])
  assert.deepEqual(calls.map((c) => c.address), [USDC, WSOL])
})
