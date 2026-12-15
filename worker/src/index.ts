// Stoolie's tiny server on Cloudflare Workers.
// Job: hold the Coingecko API key so it never ships inside the app.
// The app calls this Worker; the Worker checks the request is on the allow list
// (see routes.ts), adds the key, asks Coingecko, and caches the answer.
import { ACTION_HEADERS, ACTIONS_JSON, actionGet, candlesFromBody, cardSvg, gradeScorecard, isScorecardMemo, pageHtml, parseScorecard, scorecardMemo, scorecardQuery, stampResponse, type Graded, type Scorecard } from './blink.ts';
import { ASSET_LINKS, ICON_PNG_BASE64 } from './brand';
import { buildRecordMessage, type RecordPlan } from './record';
import { allow } from './routes';
import { base58Encode, buildReceiptMessage, buildTransaction, importSeed, isReceiptMemo, publicKeyBytes, sign, toBase64 } from './sponsor';

export interface Env {
  /** Set with `wrangler secret put COINGECKO_API_KEY`. Never in code or git. */
  COINGECKO_API_KEY: string;
  /** Devnet fee payer seed, base64. Set with `wrangler secret put SPONSOR_SEED`. */
  SPONSOR_SEED: string;
  /** The fee payer's public address (not secret). */
  SPONSOR_PUBKEY: string;
}

/**
 * POST /receipt {wallet, memo, blockhash, record?}: a Devnet transaction with the fee paid and signed by us.
 * With record {open, callBump, seenBump} it also adds the call to Stoolie's shared record (see record.ts).
 */
async function receipt(request: Request, env: Env): Promise<Response> {
  if (!env.SPONSOR_SEED || !env.SPONSOR_PUBKEY) return json(500, { error: 'Receipts are not set up on the server yet.' });
  let body: { wallet?: unknown; memo?: unknown; blockhash?: unknown; record?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'Bad request.' });
  }
  const { wallet, memo } = body;
  if (typeof memo !== 'string' || !isReceiptMemo(memo)) return json(400, { error: 'Only Stoolie receipts can be sent.' });
  let user: Uint8Array;
  try {
    user = publicKeyBytes(String(wallet));
  } catch {
    return json(400, { error: 'Not a Solana wallet address.' });
  }
  if (wallet === env.SPONSOR_PUBKEY) return json(400, { error: 'Bad wallet.' });

  // The app sends a recent blockhash from its own Devnet connection.
  let hash: Uint8Array;
  try {
    hash = publicKeyBytes(String(body.blockhash));
  } catch {
    return json(400, { error: 'Missing or bad blockhash.' });
  }

  const payer = publicKeyBytes(env.SPONSOR_PUBKEY);
  const key = await importSeed(env.SPONSOR_SEED);
  if (body.record === undefined) {
    const message = buildReceiptMessage(payer, user, hash, memo);
    return json(200, { transaction: toBase64(buildTransaction(await sign(key, message), message)) });
  }
  const plan = recordPlan(body.record);
  if (!plan) return json(400, { error: 'Bad record request.' });
  const { message, call, seen } = await buildRecordMessage(payer, user, hash, memo, plan);
  return json(200, { transaction: toBase64(buildTransaction(await sign(key, message), message)), call: base58Encode(call), seen: base58Encode(seen) });
}

function recordPlan(r: unknown): RecordPlan | null {
  if (typeof r !== 'object' || r === null) return null;
  const { open, callBump, seenBump } = r as Record<string, unknown>;
  const isBump = (b: unknown): b is number => Number.isInteger(b) && (b as number) >= 0 && (b as number) <= 255;
  if (typeof open !== 'boolean' || !isBump(callBump) || !isBump(seenBump)) return null;
  return { open, callBump, seenBump };
}

const COINGECKO = 'https://pro-api.coingecko.com/api/v3';

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...extra },
  });
}

function icon(): Response {
  const bytes = Uint8Array.from(atob(ICON_PNG_BASE64), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') return json(200, { ok: true });
    // Public app files the wallet reads: the icon it shows, and proof the app belongs to this site.
    if (url.pathname === '/icon.png') return icon();
    // Wallets only accept this file when its type is exactly application/json (no charset).
    if (url.pathname === '/.well-known/assetlinks.json') return new Response(JSON.stringify(ASSET_LINKS), { headers: { 'content-type': 'application/json' } });
    if (url.pathname === '/receipt' && request.method === 'POST') return receipt(request, env);
    if (url.pathname === '/actions.json' || url.pathname === '/s' || url.pathname.startsWith('/blink/')) return blink(request, url, env, ctx);
    if (request.method !== 'GET') return json(405, { error: 'Only GET is allowed.' });
    if (!url.pathname.startsWith('/cg/')) return json(404, { error: 'Not found.' });
    return coingecko(url.pathname.slice(3), url.search, env, ctx);
  },
};

/** One CoinGecko request through the allow list and the shared cache. Used by the app (/cg/...) and by Blinks. */
async function coingecko(path: string, search: string, env: Env, ctx: ExecutionContext, store = true): Promise<Response> {
  if (!env.COINGECKO_API_KEY) return json(500, { error: 'Server is missing its Coingecko key.' });

  const check = allow(path, search, Math.floor(Date.now() / 1000));
  if (!check.ok) return json(403, { error: check.reason });

  // Same request from any phone gets the same cached answer, so popular coins
  // cost one Coingecko call, not one per user.
  const cacheKey = new Request(`https://cache.stoolie/${check.path}${check.query}`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let upstream: Response;
  try {
    upstream = await fetch(COINGECKO + check.path + check.query, {
      headers: { 'x-cg-pro-api-key': env.COINGECKO_API_KEY, accept: 'application/json' },
    });
  } catch {
    return json(502, { error: 'Could not reach Coingecko.' });
  }

  const body = await upstream.text();
  const res = new Response(body, {
    status: upstream.status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${check.ttl}`,
      'x-data-source': 'CoinGecko',
    },
  });
  // Only cache good answers. Errors should be retried, not remembered.
  if (upstream.ok && store) ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}


/** Grades a scorecard, cached for 10 minutes so a shared Blink doesn't re-ask CoinGecko for every viewer. */
async function graded(sc: Scorecard, env: Env, ctx: ExecutionContext): Promise<Graded> {
  const key = new Request(`https://cache.stoolie/blink-grade?${scorecardQuery(sc)}`);
  const hit = await caches.default.match(key);
  if (hit) return hit.json();
  const g = await gradeScorecard(
    sc,
    async (p) => {
      const [path, query] = p.split('?');
      // Read the shared cache but don't write to it: each cache write counts toward the Worker's 50-request limit.
      const res = await coingecko('/onchain/networks/solana' + path, '?' + query, env, ctx, false);
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`CoinGecko error ${res.status}`);
      return candlesFromBody(await res.json());
    },
    Date.now(),
  );
  ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify(g), { headers: { 'cache-control': 'public, max-age=600' } })));
  return g;
}

/** Solana Actions (Blinks): group scorecards. See blink.ts. */
async function blink(request: Request, url: URL, env: Env, ctx: ExecutionContext): Promise<Response> {
  const out = (status: number, body: unknown) => json(status, body, ACTION_HEADERS);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: ACTION_HEADERS });
  if (url.pathname === '/actions.json') return out(200, ACTIONS_JSON);

  const sc = parseScorecard(url.searchParams, Date.now());
  if (typeof sc === 'string') return out(400, { message: sc });
  let g: Graded;
  try {
    g = await graded(sc, env, ctx);
  } catch (e) {
    console.log('blink grade failed', String(e));
    return out(502, { message: "Couldn't check prices on CoinGecko. Try again soon.", detail: String(e).slice(0, 200) });
  }

  if (url.pathname === '/s' && request.method === 'GET') {
    return new Response(pageHtml(sc, g, url.origin), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600' } });
  }
  if (url.pathname === '/blink/card.svg' && request.method === 'GET') {
    return new Response(cardSvg(sc, g), { headers: { ...ACTION_HEADERS, 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=600' } });
  }
  if (url.pathname !== '/blink/scorecard') return out(404, { message: 'Not found.' });
  if (request.method === 'GET') return out(200, actionGet(sc, g, url.origin));
  if (request.method !== 'POST') return out(405, { message: 'Use GET or POST.' });

  let post: { account?: unknown; blockhash?: unknown };
  let user: Uint8Array;
  try {
    post = (await request.json()) as typeof post;
    user = publicKeyBytes(String(post.account ?? ''));
  } catch {
    return out(400, { message: 'Send your wallet address as account.' });
  }
  if (g.record.graded === 0) return out(400, { message: 'No call is 24 hours old yet, so there is nothing to stamp.' });
  const account = String(post.account);
  // Any Blink client: an unsigned stamp the viewer's wallet pays for (Devnet test SOL).
  // The Stoolie app also sends a blockhash (Cloudflare can't reach Devnet), and then we pay the fee.
  if (post.blockhash === undefined || !env.SPONSOR_SEED || account === env.SPONSOR_PUBKEY) return out(200, stampResponse(account, sc, g.record, Date.now()));
  let hash: Uint8Array;
  try {
    hash = publicKeyBytes(String(post.blockhash));
  } catch {
    return out(400, { message: 'Bad blockhash.' });
  }
  const memo = scorecardMemo(sc, g.record, Date.now());
  if (!isScorecardMemo(memo)) return out(500, { message: 'Bad scorecard memo.' });
  const message = buildReceiptMessage(publicKeyBytes(env.SPONSOR_PUBKEY), user, hash, memo);
  const key = await importSeed(env.SPONSOR_SEED);
  return out(200, { type: 'transaction', transaction: toBase64(buildTransaction(await sign(key, message), message)), message: `Stamped ${sc.name}'s scorecard on Solana Devnet.` });
}
