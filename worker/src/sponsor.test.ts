import { test } from 'node:test';
import assert from 'node:assert/strict';

import { base58Decode, base58Encode, buildReceiptMessage, buildTransaction, compactU16, importSeed, isReceiptMemo, MEMO_PROGRAM, sign } from './sponsor.ts';

const GOOD = 'stoolie-call v1 coin=G1TGq2t1Vx7uAAAAAAAAAAAAAAAAAAAAAAAAAAApump sent=2026-12-12T11:02:00Z seen=2026-12-12T11:02:14Z group=0123456789abcdef price=0.0000321';

test('base58 round trip, including leading zeros', () => {
  assert.equal(base58Encode(new Uint8Array(32)), '11111111111111111111111111111111');
  assert.equal(base58Decode(MEMO_PROGRAM).length, 32);
  assert.equal(base58Encode(base58Decode(MEMO_PROGRAM)), MEMO_PROGRAM);
  assert.deepEqual([...base58Decode('2')], [1]);
});

test('compactU16 matches Solana examples', () => {
  assert.deepEqual(compactU16(0), [0]);
  assert.deepEqual(compactU16(127), [0x7f]);
  assert.deepEqual(compactU16(128), [0x80, 0x01]);
  assert.deepEqual(compactU16(255), [0xff, 0x01]);
  assert.deepEqual(compactU16(16384), [0x80, 0x80, 0x01]);
});

test('only Stoolie receipt memos are accepted', () => {
  assert.ok(isReceiptMemo(GOOD));
  assert.ok(isReceiptMemo(GOOD.replace('price=0.0000321', 'price=none')));
  assert.ok(!isReceiptMemo(GOOD + ' extra'));
  assert.ok(!isReceiptMemo('hello'));
  assert.ok(!isReceiptMemo(GOOD.replace('group=0123456789abcdef', 'group=my-private-group')));
  assert.ok(!isReceiptMemo(GOOD.replace('stoolie-call v1', 'stoolie-call v2')));
});

test('message layout: header, 3 keys, blockhash, one memo instruction', () => {
  const payer = new Uint8Array(32).fill(1);
  const user = new Uint8Array(32).fill(2);
  const hash = new Uint8Array(32).fill(3);
  const m = buildReceiptMessage(payer, user, hash, GOOD);
  assert.deepEqual([...m.slice(0, 4)], [2, 1, 1, 3]);
  assert.deepEqual([...m.slice(4, 36)], [...payer]);
  assert.deepEqual([...m.slice(36, 68)], [...user]);
  assert.equal(base58Encode(m.slice(68, 100)), MEMO_PROGRAM);
  assert.deepEqual([...m.slice(100, 132)], [...hash]);
  const len = new TextEncoder().encode(GOOD).length; // 177, so a 2-byte length
  assert.deepEqual([...m.slice(132, 137)], [1, 2, 1, 1, ...compactU16(len)].slice(0, 5));
  assert.equal(new TextDecoder().decode(m.slice(m.length - len)), GOOD);
  assert.equal(m.length, 132 + 4 + compactU16(len).length + len);
});

test('fee payer signature verifies, user slot is empty', async () => {
  const seed = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
  const key = await importSeed(seed);
  const msg = buildReceiptMessage(new Uint8Array(32), new Uint8Array(32), new Uint8Array(32), GOOD);
  const sig = await sign(key, msg);
  assert.equal(sig.length, 64);
  const tx = buildTransaction(sig, msg);
  assert.equal(tx[0], 2);
  assert.deepEqual([...tx.slice(1, 65)], [...sig]);
  assert.deepEqual([...tx.slice(65, 129)], new Array(64).fill(0));
  assert.deepEqual([...tx.slice(129)], [...msg]);
});
