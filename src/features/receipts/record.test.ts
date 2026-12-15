import { test } from 'node:test'
import assert from 'node:assert/strict'

import { CALL_RECORD_SIZE, parseCallRecord, recordAddresses } from './record.ts'

test('reads a call record account, field by field', () => {
  const b = new Uint8Array(CALL_RECORD_SIZE)
  const v = new DataView(b.buffer)
  v.setBigInt64(48, 1_797_073_320n, true) // sent 2026-12-12T11:02:00Z
  v.setBigUint64(56, 32_100_000n, true) // $0.0000321
  v.setUint32(104, 3, true) // seen by 3 phones
  v.setUint32(108, 1, true) // 1 with a checked Seeker token
  assert.deepEqual(parseCallRecord(b), { sentAt: 1_797_073_320, pricePicoUsd: 32_100_000n, seenBy: 3, verifiedSeenBy: 1 })
  assert.equal(parseCallRecord(b.slice(0, 50)), null)
})

test('each wallet gets its own seen mark; the call record is shared', async () => {
  const coin = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
  const a = await recordAddresses('tg:-100123', coin, '587R3gSgZWUkkBbEebaimxHpBs78hVziAWTzMmtWD2eo')
  const b = await recordAddresses('tg:-100123', coin, 'BSDaezJKwiL45yFAEajLCymPKPkfE1yLzvBy1PUrchkn')
  assert.equal(a.call, b.call)
  assert.notEqual(a.seen, b.seen)
  const other = await recordAddresses('tg:-100999', coin, '587R3gSgZWUkkBbEebaimxHpBs78hVziAWTzMmtWD2eo')
  assert.notEqual(a.call, other.call)
})
