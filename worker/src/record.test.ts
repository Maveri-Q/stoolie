import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildRecordMessage, callSeeds, discriminator, memoFields, pdaWithBump, picoUsd, seenSeeds } from './record.ts';
import { base58Encode, publicKeyBytes } from './sponsor.ts';

const MEMO = 'stoolie-call v1 coin=G1TGq2t1Vx7uAAAAAAAAAAAAAAAAAAAAAAAAAAApump sent=2026-12-12T11:02:00Z seen=2026-12-12T11:02:14Z group=0123456789abcdef price=0.0000321';
const USER = '587R3gSgZWUkkBbEebaimxHpBs78hVziAWTzMmtWD2eo';
// Expected values computed with @solana/kit getProgramDerivedAddress (scripts note in record.ts).
const CALL = 'J1D9vmfoc1vzhxTYJ2XdVZpanafzWo62XMWhrB9qBWEy';
const SEEN = 'CnToR3Z54kcizoePSf1RSfRKrMWrde1Yi7BZ7y2FQVQ1';

test('price in pico dollars, exact', () => {
  assert.equal(picoUsd('none'), 0n);
  assert.equal(picoUsd('0.0000321'), 32_100_000n);
  assert.equal(picoUsd('1.5'), 1_500_000_000_000n);
  assert.equal(picoUsd('0.000000000000123'), 0n); // below one pico dollar
});

test('memo fields', () => {
  const f = memoFields(MEMO);
  assert.equal(f.sentAt, 1_797_073_320n); // 2026-12-12T11:02:00Z
  assert.equal(base58Encode(f.coin), 'G1TGq2t1Vx7uAAAAAAAAAAAAAAAAAAAAAAAAAAApump');
  assert.deepEqual([...f.groupHash], [0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef]);
  assert.equal(f.pricePico, 32_100_000n);
});

test('record addresses match the Solana library', async () => {
  const call = await pdaWithBump(callSeeds(memoFields(MEMO)), 254);
  assert.equal(base58Encode(call), CALL);
  const seen = await pdaWithBump(seenSeeds(call, publicKeyBytes(USER)), 254);
  assert.equal(base58Encode(seen), SEEN);
});

test('Anchor instruction tags', async () => {
  const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  assert.equal(hex(await discriminator('open_call')), '991a592dfcf3b73e');
  assert.equal(hex(await discriminator('see_call')), '64a6d5437b6ed404');
});

test('message lists memo, open and see, with the right accounts', async () => {
  const payer = new Uint8Array(32).fill(9);
  const { message, call, seen } = await buildRecordMessage(payer, publicKeyBytes(USER), new Uint8Array(32), MEMO, { open: true, callBump: 254, seenBump: 254 });
  assert.equal(base58Encode(call), CALL);
  assert.equal(base58Encode(seen), SEEN);
  assert.deepEqual([...message.slice(0, 4)], [2, 1, 3, 7]);
  const afterKeys = 4 + 7 * 32 + 32;
  assert.equal(message[afterKeys], 3); // three instructions
  const { message: seenOnly } = await buildRecordMessage(payer, publicKeyBytes(USER), new Uint8Array(32), MEMO, { open: false, callBump: 254, seenBump: 254 });
  assert.equal(seenOnly[afterKeys], 2);
});
