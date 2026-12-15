// Which Coingecko requests the Worker will pass on. Everything else is refused,
// so the key can only be used for the Solana coin data Stoolie needs.
// Pure code, tested in routes.test.ts.

const ADDR = '[1-9A-HJ-NP-Za-km-z]{32,44}';

type Route = {
  pattern: RegExp;
  /** Query parameters we pass on. Anything else is dropped. */
  query: string[];
  /** Seconds to cache the answer. */
  ttl: (q: URLSearchParams, nowSec: number) => number;
};

const SHORT = () => 30;
const MEDIUM = () => 300;
/** Old price history never changes, so cache it for a day. Recent history: 60s. */
const OHLCV_TTL = (q: URLSearchParams, nowSec: number) => {
  const before = Number(q.get('before_timestamp'));
  return Number.isFinite(before) && before > 0 && before < nowSec - 600 ? 86_400 : 60;
};
const OHLCV_QUERY = ['aggregate', 'before_timestamp', 'limit', 'currency', 'token', 'include_empty_intervals'];

const ROUTES: Route[] = [
  { pattern: new RegExp(`^/onchain/networks/solana/tokens/${ADDR}$`), query: ['include'], ttl: SHORT },
  { pattern: new RegExp(`^/onchain/networks/solana/tokens/${ADDR}/info$`), query: [], ttl: MEDIUM },
  { pattern: new RegExp(`^/onchain/networks/solana/tokens/${ADDR}/top_holders$`), query: ['holders'], ttl: MEDIUM },
  { pattern: new RegExp(`^/onchain/networks/solana/tokens/${ADDR}/pools$`), query: ['page', 'sort'], ttl: SHORT },
  { pattern: new RegExp(`^/onchain/networks/solana/tokens/${ADDR}/ohlcv/(minute|hour|day)$`), query: OHLCV_QUERY, ttl: OHLCV_TTL },
  // Pool details: links from DexScreener, Photon and Axiom carry the pool address, not the coin's.
  { pattern: new RegExp(`^/onchain/networks/solana/pools/${ADDR}$`), query: [], ttl: MEDIUM },
  { pattern: new RegExp(`^/onchain/networks/solana/pools/${ADDR}/ohlcv/(minute|hour|day)$`), query: OHLCV_QUERY, ttl: OHLCV_TTL },
  { pattern: new RegExp(`^/onchain/networks/solana/pools/${ADDR}/trades$`), query: ['trade_volume_in_usd_greater_than'], ttl: SHORT },
  // Ticker lookup ("$SC"). Network is forced to Solana below.
  { pattern: /^\/onchain\/search\/pools$/, query: ['query', 'page'], ttl: MEDIUM },
];

export type Allowed = { ok: true; path: string; query: string; ttl: number } | { ok: false; reason: string };

/**
 * Checks a request path against the allow list.
 * Returns the cleaned path and query to send to Coingecko, or why it was refused.
 */
export function allow(path: string, search: string, nowSec: number): Allowed {
  const route = ROUTES.find((r) => r.pattern.test(path));
  if (!route) return { ok: false, reason: 'This request is not allowed.' };
  const input = new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const k of route.query) {
    const v = input.get(k);
    if (v === null) continue;
    if (v.length > 64) return { ok: false, reason: `Value for "${k}" is too long.` };
    out.set(k, v);
  }
  if (path === '/onchain/search/pools') {
    const q = out.get('query');
    if (!q || q.length < 2) return { ok: false, reason: 'Search needs at least 2 characters.' };
    out.set('network', 'solana');
  }
  out.sort();
  const query = out.toString();
  return { ok: true, path, query: query ? `?${query}` : '', ttl: route.ttl(out, nowSec) };
}
