/// <reference types="node" />
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { base58ByteLength, isSolanaAddress, findAddresses, findTickers, detectCoins } from './detect.ts';

// Real addresses: two well-known token mints, plus one caught from a real call.
const WSOL = 'So11111111111111111111111111111111111111112'; // Wrapped SOL mint
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'; // USDC mint
const PUMP_CALL = '3VsZXp18rvAABqcgzeY6R3YQEoHKg62obMMVXT9bpump'; // caught from MadApes on 10 Dec

test('base58 byte length: hand-checked small values', () => {
  assert.equal(base58ByteLength('1'), 1); // one leading zero byte
  assert.equal(base58ByteLength('2'), 1); // value 1 -> one byte
  assert.equal(base58ByteLength('5Q'), 1); // Q is digit 23: 4*58 + 23 = 255 -> one byte
  assert.equal(base58ByteLength('5R'), 2); // R is digit 24: 4*58 + 24 = 256 -> two bytes
  assert.equal(base58ByteLength('0OIl'), null); // not base58 characters
});

test('real Solana addresses are 32 bytes', () => {
  assert.equal(isSolanaAddress(WSOL), true);
  assert.equal(isSolanaAddress(USDC), true);
  assert.equal(isSolanaAddress(PUMP_CALL), true);
});

test('rejects things that only look like addresses', () => {
  assert.equal(isSolanaAddress('11111111111111111111111111111111'), false); // system program
  assert.equal(isSolanaAddress('z'.repeat(44)), false); // decodes to 33 bytes
  assert.equal(isSolanaAddress('abc'), false);
  assert.equal(isSolanaAddress(USDC + 'x'), false); // 45 chars
});

test('finds an address inside a typical call', () => {
  const msg = `🚀 New gem\nCA: ${PUMP_CALL}\nhttps://pump.fun/coin/${PUMP_CALL}`;
  assert.deepEqual(findAddresses(msg), [PUMP_CALL]);
});

test('does not cut a longer string down to an address', () => {
  assert.deepEqual(findAddresses(USDC + 'Q'), []);
});

test('finds tickers, upper-cased, no duplicates', () => {
  assert.deepEqual(findTickers('Aping $wif and $BONK, more $WIF'), ['WIF', 'BONK']);
});

test('money is not a ticker', () => {
  assert.deepEqual(findTickers('Made $100 today, now $5k'), []);
});

test('ticker inside a word is ignored', () => {
  assert.deepEqual(findTickers('price=US$ABC'), []);
});

test('message with no coins', () => {
  assert.deepEqual(detectCoins('gm everyone, new member joined the VIP'), { addresses: [], tickers: [] });
});

test('finds the coin in common links', () => {
  const mint = 'G1TGq2t1Vx7uAAAAAAAAAAAAAAAAAAAAAAAAAAApump';
  const ok = isSolanaAddress(mint) ? mint : '7Bqxw8DRkHJc1iGcxbXJFqH9NPtJABetRSFQJsPEYaJp';
  for (const text of [
    `Ape now https://pump.fun/coin/${ok}`,
    `chart: dexscreener.com/solana/${ok}`,
    `https://photon-sol.tinyastro.io/en/lp/${ok}?handle=abc`,
    `https://gmgn.ai/sol/token/${ok}`,
  ]) {
    assert.deepEqual(findAddresses(text), [ok], text);
  }
});

test('ignores wallets in link extras like ?maker= or ?ref=', () => {
  const pool = '7Bqxw8DRkHJc1iGcxbXJFqH9NPtJABetRSFQJsPEYaJp';
  const wallet = 'So11111111111111111111111111111111111111112';
  assert.deepEqual(findAddresses(`https://dexscreener.com/solana/${pool}?maker=${wallet}`), [pool]);
  assert.deepEqual(findAddresses(`https://t.me/somebot?start=r-${wallet}`), []);
  assert.deepEqual(findAddresses(`https://axiom.trade/meme/${pool}#${wallet}`), [pool]);
});

test('a bare address after a link still counts', () => {
  const a = '7Bqxw8DRkHJc1iGcxbXJFqH9NPtJABetRSFQJsPEYaJp';
  assert.deepEqual(findAddresses(`see x.com/foo?bar=1 CA: ${a}`), [a]);
});
