/// <reference types="node" />
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TELEGRAM, telegramChatId, groupKey, callTiming, formatDelay, LATE_AFTER_MS } from './calls.ts';

// The labels below are real ones Telegram gave the same MadApes channel on 10 Dec.
test('Telegram: all labels for one channel give one ID', () => {
  assert.equal(telegramChatId('ndid_-1441780077'), 'chat:1441780077');
  assert.equal(telegramChatId('tgchat1441780077_260161'), 'chat:1441780077');
  assert.equal(telegramChatId('tgchat1441780077_260162'), 'chat:1441780077');
  assert.equal(telegramChatId('tgchat1441780077'), 'chat:1441780077');
});

test('Telegram: people and groups with the same number stay apart', () => {
  assert.equal(telegramChatId('ndid_42'), 'user:42');
  assert.equal(telegramChatId('tguser42_7'), 'user:42');
  assert.notEqual(telegramChatId('ndid_42'), telegramChatId('ndid_-42'));
});

test('Telegram: unknown labels return null', () => {
  assert.equal(telegramChatId('org.telegram.messenger:123:'), null);
  assert.equal(telegramChatId('tgchat_abc'), null);
});

test('groupKey: Telegram uses the chat ID, not the name', () => {
  const a = groupKey(TELEGRAM, 'ndid_-1441780077', 'MadApes');
  const b = groupKey(TELEGRAM, 'tgchat1441780077_260161', 'MadApes: Rick');
  assert.equal(a, 'tg:chat:1441780077');
  assert.equal(a, b);
});

test('groupKey: other apps keep their own chat ID', () => {
  assert.equal(groupKey('com.discord', 'channel_99', 'alpha'), 'com.discord:channel_99');
});

test('groupKey: with only our fallback key, group by chat name', () => {
  assert.equal(groupKey('com.whatsapp', 'com.whatsapp:7:', ' Gem Hunters '), 'com.whatsapp:name:gem hunters');
});

const T = 1_765_360_000_000; // a fixed moment, in ms

test('timing: caught 20 seconds after sending', () => {
  assert.deepEqual(callTiming(T, T + 20_000), { callTime: T, source: 'sent', delayMs: 20_000, late: false });
});

test('timing: caught 2 hours late is still graded from when it was sent', () => {
  const r = callTiming(T, T + 2 * 3600_000);
  assert.equal(r.callTime, T);
  assert.equal(r.late, true);
  assert.equal(r.delayMs, 7_200_000);
});

test('timing: exactly 5 minutes is not late, one ms more is', () => {
  assert.equal(callTiming(T, T + LATE_AFTER_MS).late, false);
  assert.equal(callTiming(T, T + LATE_AFTER_MS + 1).late, true);
});

test('timing: small clock difference (sent 12s "after" catch) is fine', () => {
  // Seen for real on 10 Dec: Bullish Calls, lag -12s.
  assert.deepEqual(callTiming(T + 12_000, T), { callTime: T + 12_000, source: 'sent', delayMs: 0, late: false });
});

test('timing: sent time far in the future is not trusted', () => {
  assert.deepEqual(callTiming(T + 3600_000, T), { callTime: T, source: 'caught', delayMs: 0, late: false });
});

test('timing: missing sent time uses the catch time', () => {
  assert.equal(callTiming(0, T).source, 'caught');
  assert.equal(callTiming(Number.NaN, T).callTime, T);
});

test('formatDelay', () => {
  assert.equal(formatDelay(45_000), '45 seconds');
  assert.equal(formatDelay(12 * 60_000), '12 minutes');
  assert.equal(formatDelay(125 * 60_000), '2 hours 5 minutes');
  assert.equal(formatDelay(120 * 60_000), '2 hours');
});
