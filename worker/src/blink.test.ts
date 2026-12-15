import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { actionGet, cardSvg, gradeScorecard, headline, isScorecardMemo, MAX_CALLS, pageHtml, parseScorecard, scorecardMemo, scorecardQuery, stampTransaction } from './blink.ts';
import { DAY, HOUR, type Candle } from './grade.ts';
import { base58Encode, MEMO_PROGRAM } from './sponsor.ts';

const COIN = 'G1TGq2t1Vx7uAAAAAAAAAAAAAAAAAAAAAAAAAAApump';
const NOW = Date.parse('2026-12-14T12:00:00Z');
const SENT = Date.parse('2026-12-12T11:02:00Z') / 1000;
const q = (c: string) => new URLSearchParams({ n: 'Bullish Calls', h: '0123456789abcdef', c });

test("the Worker's grading maths is an exact copy of the app's", () => {
  const app = readFileSync(new URL('../../src/features/calls/grade.ts', import.meta.url), 'utf8');
  const copy = readFileSync(new URL('./grade.ts', import.meta.url), 'utf8');
  assert.equal(copy.split('\n').slice(2).join('\n'), app);
});

test('scorecard links are checked', () => {
  const ok = parseScorecard(q(`${COIN}.${SENT}`), NOW);
  assert.deepEqual(ok, { name: 'Bullish Calls', hash: '0123456789abcdef', calls: [{ coin: COIN, sentAt: SENT * 1000 }] });
  assert.equal(parseScorecard(q(`nope.${SENT}`), NOW), 'Bad coin address.');
  assert.equal(parseScorecard(q(`${COIN}.${NOW / 1000 + 3600}`), NOW), 'Bad call time.');
  assert.equal(parseScorecard(q(Array(MAX_CALLS + 1).fill(`${COIN}.${SENT}`).join(',')), NOW), `Send 1 to ${MAX_CALLS} calls.`);
  assert.equal(parseScorecard(new URLSearchParams({ n: 'x', h: 'XYZ', c: `${COIN}.${SENT}` }), NOW), 'Bad group id.');
});

test('grades with the same rules as the app (hand-checked)', async () => {
  const t = SENT * 1000;
  // Entry 1.00 at the call. 24 hours later the hour candle closes at 0.40: -60%.
  const minute: Candle[] = [{ t: t - 60_000, close: 1 }];
  const hour: Candle[] = [{ t: t + DAY - HOUR / 2, close: 0.4 }];
  const sc = parseScorecard(q(`${COIN}.${SENT},${COIN}.${SENT}`), NOW);
  assert.ok(typeof sc !== 'string');
  const g = await gradeScorecard(sc, async (p) => (p.includes('/minute') ? minute : hour), NOW);
  assert.equal(g.record.graded, 2);
  assert.ok(Math.abs(g.record.median24h! - -0.6) < 1e-9);
  assert.equal(g.record.halved, 2);
  assert.equal(headline(g.record), '−60%');
  assert.match(scorecardMemo(sc, g.record, NOW), /^stoolie-scorecard v1 group=0123456789abcdef checked=2 median24h=-60% at=2026-12-14T12:00:00Z$/);
  const a = actionGet(sc, g, 'https://w.example');
  assert.equal(a.title, 'Bullish Calls: −60% after 24 hours');
  assert.equal(a.links.actions[0].href, `https://w.example/blink/scorecard?${scorecardQuery(sc)}`);
  assert.match(cardSvg(sc, g), /^<svg[\s\S]*Powered by CoinGecko API[\s\S]*<\/svg>$/);
});

test('group names are escaped in the picture', async () => {
  const sc = parseScorecard(new URLSearchParams({ n: '<b>&"x', h: '0123456789abcdef', c: `${COIN}.${SENT}` }), NOW);
  assert.ok(typeof sc !== 'string');
  const svg = cardSvg(sc, await gradeScorecard(sc, async () => [], NOW));
  assert.ok(svg.includes('&lt;b&gt;&amp;&quot;x') && !svg.includes('<b>'));
});

test('stamp transaction: one blank signature, viewer pays, one memo', () => {
  const viewer = '587R3gSgZWUkkBbEebaimxHpBs78hVziAWTzMmtWD2eo';
  const tx = stampTransaction(viewer, 'hi');
  assert.equal(tx[0], 1);
  assert.ok(tx.slice(1, 65).every((b) => b === 0));
  const m = tx.slice(65);
  assert.deepEqual([...m.slice(0, 4)], [1, 0, 1, 2]);
  assert.equal(base58Encode(m.slice(4, 36)), viewer);
  assert.equal(base58Encode(m.slice(36, 68)), MEMO_PROGRAM);
  assert.deepEqual([...m.slice(100)], [1, 1, 1, 0, 2, 104, 105]);
});

test('the fee payer only pays for real scorecard memos', () => {
  assert.ok(isScorecardMemo('stoolie-scorecard v1 group=0123456789abcdef checked=8 median24h=-97% at=2026-12-14T17:56:21Z'));
  assert.ok(isScorecardMemo('stoolie-scorecard v1 group=0123456789abcdef checked=12 median24h=150.5% at=2026-12-14T17:56:21Z'));
  assert.ok(!isScorecardMemo('stoolie-scorecard v1 group=0123456789abcdef checked=8 median24h=-97% at=2026-12-14T17:56:21Z send me SOL'));
  assert.ok(!isScorecardMemo('hello'));
});

test('share page escapes the group name and links the Blink', async () => {
  const sc = parseScorecard(new URLSearchParams({ n: '<script>', h: '0123456789abcdef', c: `${COIN}.${SENT}` }), NOW);
  assert.ok(typeof sc !== 'string');
  const html = pageHtml(sc, await gradeScorecard(sc, async () => [], NOW), 'https://w.example');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('solana-action:https://w.example/blink/scorecard?'));
});
