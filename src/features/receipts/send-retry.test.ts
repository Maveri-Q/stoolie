/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { sendWithRetry } from './send-retry.ts'

test('sends on a later try after failures', async () => {
  let calls = 0
  await sendWithRetry(async () => {
    calls++
    if (calls < 3) throw new Error('fetch failed')
  }, 3, 0)
  assert.equal(calls, 3)
})

test('gives up after the last try and throws the last error', async () => {
  let calls = 0
  await assert.rejects(
    sendWithRetry(async () => {
      calls++
      throw new Error(`fail ${calls}`)
    }, 3, 0),
    /fail 3/,
  )
  assert.equal(calls, 3)
})

test('"already been processed" means an earlier try landed', async () => {
  let calls = 0
  await sendWithRetry(async () => {
    calls++
    throw new Error('Transaction simulation failed: This transaction has already been processed')
  }, 3, 0)
  assert.equal(calls, 1)
})
