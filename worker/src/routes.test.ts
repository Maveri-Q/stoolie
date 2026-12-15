/// <reference types="node" />
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allow } from './routes.ts';

const MOOTS = '46e9bGiGfhQy4QeuLLS1a23ZHBTbYaUkKcWbUfhJpump';
const POOL = '8tTjgFxZyhda667Um2rng5DUCQzDxoQFvJje6QUHNCN9';
const NOW = 1_765_364_400; // seconds

test('allows the coin lookups Stoolie needs', () => {
  for (const p of [
    `/onchain/networks/solana/tokens/${MOOTS}`,
    `/onchain/networks/solana/tokens/${MOOTS}/info`,
    `/onchain/networks/solana/tokens/${MOOTS}/top_holders`,
    `/onchain/networks/solana/tokens/${MOOTS}/pools`,
    `/onchain/networks/solana/tokens/${MOOTS}/ohlcv/minute`,
    `/onchain/networks/solana/pools/${POOL}`,
    `/onchain/networks/solana/pools/${POOL}/ohlcv/hour`,
    `/onchain/networks/solana/pools/${POOL}/trades`,
  ]) {
    assert.equal(allow(p, '', NOW).ok, true, p);
  }
});

test('refuses other networks, other endpoints, and odd paths', () => {
  for (const p of [
    `/onchain/networks/eth/tokens/${MOOTS}`,
    '/key',
    '/coins/markets',
    `/onchain/networks/solana/tokens/${MOOTS}/info/extra`,
    `/onchain/networks/solana/tokens/not-an-address`,
    `/onchain/networks/solana/tokens/${MOOTS}/ohlcv/second`,
    `/onchain/networks/solana/../../key`,
  ]) {
    assert.equal(allow(p, '', NOW).ok, false, p);
  }
});

test('drops query parameters that are not on the list, and sorts the rest', () => {
  const r = allow(`/onchain/networks/solana/tokens/${MOOTS}`, '?x_cg_pro_api_key=steal&include=top_pools', NOW);
  assert.deepEqual(r, { ok: true, path: `/onchain/networks/solana/tokens/${MOOTS}`, query: '?include=top_pools', ttl: 30 });
});

test('refuses overlong values', () => {
  const r = allow(`/onchain/networks/solana/tokens/${MOOTS}`, `?include=${'a'.repeat(65)}`, NOW);
  assert.equal(r.ok, false);
});

test('ticker search is forced onto Solana', () => {
  const r = allow('/onchain/search/pools', '?query=SC&network=eth', NOW);
  assert.deepEqual(r, { ok: true, path: '/onchain/search/pools', query: '?network=solana&query=SC', ttl: 300 });
  assert.equal(allow('/onchain/search/pools', '?query=S', NOW).ok, false);
  assert.equal(allow('/onchain/search/pools', '', NOW).ok, false);
});

test('old price history is cached for a day, recent for a minute', () => {
  const path = `/onchain/networks/solana/tokens/${MOOTS}/ohlcv/minute`;
  const old = allow(path, `?before_timestamp=${NOW - 3600}`, NOW);
  const recent = allow(path, `?before_timestamp=${NOW - 60}`, NOW);
  const none = allow(path, '', NOW);
  assert.equal(old.ok && old.ttl, 86_400);
  assert.equal(recent.ok && recent.ttl, 60);
  assert.equal(none.ok && none.ttl, 60);
});
