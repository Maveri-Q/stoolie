// Group scorecards as Solana Blinks (Solana Actions spec, https://solana.com/docs/advanced/actions).
//
// GET  /blink/scorecard?n=<group name>&h=<16-hex group hash>&c=<coin>.<sent s>,...
//      The Worker grades the listed calls ITSELF with real CoinGecko prices, using the same
//      maths as the app (grade.ts), and answers with the Blink: a scorecard picture, title,
//      text and one button. Nobody can type their own numbers into a scorecard.
// GET  /blink/card.svg?<same query>   The scorecard picture.
// POST /blink/scorecard?<same query>  {account}: a Devnet memo transaction that stamps the
//      scorecard, signed and paid by the viewer's wallet (Devnet test SOL). Unsigned, so the
//      wallet sets the fee payer and a fresh blockhash itself.
//
// Privacy: the link holds only the group's public name (the app only offers sharing for
// groups the user says are public), a hash of its ID, and coin addresses with sent times.
import { candlesFromCoingecko, DAY, formatChange, gradeCall, groupRecord, HOUR, MIN_SAMPLE, type Candle, type Grade, type GroupRecord } from './grade.ts';
import { compactU16, MEMO_PROGRAM, publicKeyBytes, toBase64 } from './sponsor.ts';

/**
 * Most calls one scorecard grades: the group's last 10 calls that are 24 hours old.
 * Each costs two CoinGecko requests plus a cache read, and a free Worker run may make only 50.
 */
export const MAX_CALLS = 10;
export const DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';

export type Scorecard = { name: string; hash: string; calls: { coin: string; sentAt: number }[] };

/** Reads and checks a scorecard link. Returns an error message for anything odd. */
export function parseScorecard(params: URLSearchParams, nowMs: number): Scorecard | string {
  const name = (params.get('n') ?? '').trim();
  if (name.length < 1 || name.length > 60) return 'Bad group name.';
  const hash = params.get('h') ?? '';
  if (!/^[0-9a-f]{16}$/.test(hash)) return 'Bad group id.';
  const parts = (params.get('c') ?? '').split(',').filter(Boolean);
  if (parts.length < 1 || parts.length > MAX_CALLS) return `Send 1 to ${MAX_CALLS} calls.`;
  const calls: Scorecard['calls'] = [];
  for (const p of parts) {
    const [coin, sent] = p.split('.');
    try {
      publicKeyBytes(coin);
    } catch {
      return 'Bad coin address.';
    }
    const s = Number(sent);
    if (!Number.isInteger(s) || s < 1_600_000_000 || s * 1000 > nowMs + 300_000) return 'Bad call time.';
    calls.push({ coin, sentAt: s * 1000 });
  }
  return { name, hash, calls };
}

/** The query string for a scorecard, in a fixed order (also used as the cache key). */
export function scorecardQuery(sc: Scorecard): string {
  const c = sc.calls.map((x) => `${x.coin}.${Math.floor(x.sentAt / 1000)}`).join(',');
  return new URLSearchParams({ n: sc.name, h: sc.hash, c }).toString();
}

export type Graded = { record: GroupRecord; changes: number[] };

/** Grades every call with CoinGecko candles, exactly like the app does. */
export async function gradeScorecard(sc: Scorecard, candles: (path: string) => Promise<Candle[]>, now: number): Promise<Graded> {
  const grades: Grade[] = await Promise.all(
    sc.calls.map(async (call) => {
      const t = call.sentAt;
      const before = (ms: number) => Math.floor(ms / 1000);
      const [minute, hour] = await Promise.all([
        candles(`/tokens/${call.coin}/ohlcv/minute?before_timestamp=${before(Math.min(now, t + HOUR + 2 * 60_000))}&limit=1000`),
        t + DAY <= now ? candles(`/tokens/${call.coin}/ohlcv/hour?before_timestamp=${before(Math.min(now, t + 7 * DAY + 2 * HOUR))}&limit=200`) : Promise.resolve([]),
      ]);
      return gradeCall({ callTime: t, caughtAt: t, minute, hour, now });
    }),
  );
  const changes = grades.flatMap((g) => (g.results.h24.kind === 'done' ? [g.results.h24.change] : []));
  return { record: groupRecord(grades), changes };
}

/** CoinGecko answer body -> candles. */
export function candlesFromBody(body: any): Candle[] {
  return candlesFromCoingecko(body?.data?.attributes?.ohlcv_list ?? []);
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

/** The headline number, like "−44%" or "1.8x". Uses a real minus sign. */
export function headline(r: GroupRecord): string {
  return r.median24h === null ? 'Wait' : formatChange(r.median24h).replace('-', '−');
}

export function summary(r: GroupRecord): string {
  if (r.graded === 0) return 'No call is 24 hours old yet.';
  if (r.early) return `Only ${r.graded} checked so far. We want ${MIN_SAMPLE} before trusting a pattern.`;
  return `From the last ${r.graded} calls, checked 24 hours later. Half did better, half did worse.`;
}

/** The scorecard picture (square SVG), in the app's look. */
export function cardSvg(sc: Scorecard, g: Graded): string {
  const r = g.record;
  const big = headline(r);
  const unit = big.endsWith('%') ? '%' : '';
  const num = unit ? big.slice(0, -1) : big;
  const color = r.median24h === null ? '#9097A5' : r.median24h < 0 ? '#E0464C' : '#17A673';
  const bars = g.changes.slice(0, 20).map((c, i) => {
    const h = Math.max(8, Math.min(70, Math.abs(c) * 70));
    const x = 70 + i * 23;
    const fill = c < 0 ? '#E0464C' : '#17A673';
    return `<rect x="${x}" y="${c < 0 ? 742 : 742 - h}" width="12" height="${h}" rx="6" fill="${fill}"/>`;
  });
  const font = "font-family=\"Inter, 'Helvetica Neue', Arial, sans-serif\"";
  const tag = r.graded === 0 ? '' : r.early ? `Only ${r.graded} checked` : `${r.graded} checked`;
  const tagW = tag.length * 15 + 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">
<defs><radialGradient id="p" cx="0.9" cy="0.05" r="0.7"><stop offset="0" stop-color="#FCE3D3"/><stop offset="1" stop-color="#F3F4F7" stop-opacity="0"/></radialGradient>
<radialGradient id="l" cx="0.05" cy="0.6" r="0.7"><stop offset="0" stop-color="#E6E0FA"/><stop offset="1" stop-color="#F3F4F7" stop-opacity="0"/></radialGradient></defs>
<rect width="1000" height="1000" fill="#F3F4F7"/><rect width="1000" height="1000" fill="url(#p)"/><rect width="1000" height="1000" fill="url(#l)"/>
<rect x="40" y="40" width="920" height="920" rx="56" fill="#FFFFFF"/>
<text x="90" y="140" ${font} font-size="34" font-weight="600" fill="#0E1422">Stoolie</text>
<text x="910" y="140" ${font} font-size="26" fill="#9097A5" text-anchor="end">Last ${sc.calls.length} calls</text>
<text x="90" y="250" ${font} font-size="54" font-weight="500" fill="#0E1422">${esc(sc.name.length > 26 ? sc.name.slice(0, 25) + '…' : sc.name)}</text>
<text x="90" y="330" ${font} font-size="30" font-weight="500" fill="#2F6BEA">Usual result 24 hours after a call</text>
<text x="82" y="560" ${font} font-size="230" font-weight="200" fill="#0E1422" letter-spacing="-8">${esc(num)}<tspan fill="#C3C8D1">${unit}</tspan></text>
<rect x="90" y="600" width="${tagW}" height="54" rx="27" fill="${r.early ? '#FDF3DF' : '#E8EFFD'}" opacity="${tag ? 1 : 0}"/>
<text x="${90 + tagW / 2}" y="636" ${font} font-size="26" font-weight="500" fill="${r.early ? '#A86A12' : '#2F6BEA'}" text-anchor="middle">${esc(tag)}</text>
<line x1="70" y1="742" x2="540" y2="742" stroke="#ECEEF2" stroke-width="2"/>
${bars.join('\n')}
<text x="600" y="720" ${font} font-size="26" fill="#4D5466">hit 2x</text><text x="910" y="720" ${font} font-size="34" font-weight="500" fill="#0E1422" text-anchor="end">${r.doubled}</text>
<text x="600" y="780" ${font} font-size="26" fill="#4D5466">−50% or worse</text><text x="910" y="780" ${font} font-size="34" font-weight="500" fill="${r.halved ? color : '#0E1422'}" text-anchor="end">${r.halved}</text>
<line x1="90" y1="840" x2="910" y2="840" stroke="#ECEEF2" stroke-width="2"/>
<text x="90" y="900" ${font} font-size="24" fill="#9097A5">Powered by CoinGecko API. Past results, not advice.</text>
</svg>`;
}

/** Solana Actions GET answer. */
export function actionGet(sc: Scorecard, g: Graded, origin: string) {
  const q = scorecardQuery(sc);
  const r = g.record;
  return {
    type: 'action',
    icon: `${origin}/blink/card.svg?${q}`,
    title: `${sc.name}: ${headline(r)} after 24 hours`,
    description: `${summary(r)} Stoolie graded these calls with real CoinGecko prices. Stamp this scorecard on Solana Devnet with your wallet, so it can't be changed later. Uses a tiny bit of Devnet test SOL. Past results, not advice.`,
    label: 'Stamp on Devnet',
    disabled: r.graded === 0,
    links: { actions: [{ type: 'transaction', label: 'Stamp on Devnet', href: `${origin}/blink/scorecard?${q}` }] },
  };
}

/** The memo the viewer signs. Plain text, readable in any explorer. */
export function scorecardMemo(sc: Scorecard, r: GroupRecord, nowMs: number): string {
  const median = r.median24h === null ? 'none' : String(Math.round(r.median24h * 1000) / 10);
  const at = new Date(Math.floor(nowMs / 1000) * 1000).toISOString().replace('.000Z', 'Z');
  return `stoolie-scorecard v1 group=${sc.hash} checked=${r.graded} median24h=${median}% at=${at}`;
}

/**
 * Unsigned legacy transaction: one memo, signed and paid by the viewer.
 * The blockhash is left blank; per the Actions spec the wallet sets it (and the fee payer)
 * because nobody has signed yet.
 */
export function stampTransaction(viewer: string, memo: string): Uint8Array {
  const user = publicKeyBytes(viewer);
  const data = new TextEncoder().encode(memo);
  const message = Uint8Array.from([
    1, 0, 1, // 1 signature (viewer, also fee payer), 0 read-only signers, 1 read-only program
    ...compactU16(2),
    ...user,
    ...publicKeyBytes(MEMO_PROGRAM),
    ...new Uint8Array(32), // blockhash: the wallet fills it in
    ...compactU16(1),
    1, ...compactU16(1), 0, ...compactU16(data.length), ...data,
  ]);
  return Uint8Array.from([...compactU16(1), ...new Uint8Array(64), ...message]);
}

export function stampResponse(viewer: string, sc: Scorecard, r: GroupRecord, nowMs: number) {
  return {
    type: 'transaction',
    transaction: toBase64(stampTransaction(viewer, scorecardMemo(sc, r, nowMs))),
    message: `Stamped ${sc.name}'s scorecard on Solana Devnet.`,
  };
}

/** Headers every Actions answer needs, so Blink clients on other sites can read it. */
export const ACTION_HEADERS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Action-Version, X-Blockchain-Ids',
  'access-control-expose-headers': 'X-Action-Version, X-Blockchain-Ids',
  'x-action-version': '2.4',
  'x-blockchain-ids': DEVNET,
};

/** /actions.json: tells Blink clients which of our paths are Actions. */
export const ACTIONS_JSON = {
  rules: [
    { pathPattern: '/s', apiPath: '/blink/scorecard' },
    { pathPattern: '/blink/**', apiPath: '/blink/**' },
  ],
};

/** The memo of a scorecard stamp, for the fee payer's check (it only pays for this format). */
export function isScorecardMemo(memo: string): boolean {
  return /^stoolie-scorecard v1 group=[0-9a-f]{16} checked=\d{1,3} median24h=(-?\d{1,6}(\.\d)?%|none) at=\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(memo);
}

/**
 * The page people open from a shared link (/s?...). Shows the scorecard picture and what it means.
 * actions.json maps /s to the Blink, so Blink-enabled wallets show the Stamp button instead.
 */
export function pageHtml(sc: Scorecard, g: Graded, origin: string): string {
  const q = scorecardQuery(sc);
  const title = esc(`${sc.name}: ${headline(g.record)} after 24 hours`);
  const text = esc(`${summary(g.record)} Graded by Stoolie with real CoinGecko prices. Past results, not advice.`);
  const img = `${origin}/blink/card.svg?${esc(q)}`;
  const action = esc(`solana-action:${origin}/blink/scorecard?${q}`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta property="og:title" content="${title}"><meta property="og:description" content="${text}"><meta property="og:image" content="${img}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${text}"><meta name="twitter:image" content="${img}">
<style>body{margin:0;background:#F3F4F7;font-family:Inter,'Helvetica Neue',Arial,sans-serif;color:#0E1422}main{max-width:560px;margin:0 auto;padding:24px 16px 40px}img{width:100%;border-radius:28px;display:block}h1{font-size:22px;font-weight:500;margin:22px 4px 6px}p{color:#4D5466;line-height:1.5;margin:6px 4px}a{color:#2F6BEA}</style></head>
<body><main><img src="${img}" alt="${title}"><h1>${title}</h1><p>${text}</p>
<p>This is a Solana Blink. In a wallet that shows Blinks, you get a button to stamp this scorecard on Solana Devnet, so it can't be changed later. Blink link: <a href="${action}">${esc(sc.name)} scorecard</a>.</p>
<p>Stoolie reads the coin calls that reach your phone and grades each group. Powered by <a href="https://www.coingecko.com/en/api/?utm_source=stoolie&amp;utm_medium=referral">CoinGecko API</a>.</p></main></body></html>`;
}
