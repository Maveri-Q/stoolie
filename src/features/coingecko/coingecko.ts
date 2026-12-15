// Every Coingecko call Stoolie makes lives in this file.
// The app never holds the API key: it asks Stoolie's Cloudflare Worker, which adds
// the key and only passes the Solana onchain endpoints listed in worker/src/routes.ts.
import { candlesFromCoingecko, type Candle } from '../calls/grade'

export const WORKER = 'https://stoolie.stoolie-worker.workers.dev'
const BASE = `${WORKER}/cg/onchain/networks/solana`

// At most this many requests at once, so a big backlog doesn't flood the Worker.
const MAX_AT_ONCE = 4
let running = 0
const waiting: (() => void)[] = []

async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (running >= MAX_AT_ONCE) await new Promise<void>((r) => waiting.push(r))
  running++
  try {
    return await job()
  } finally {
    running--
    waiting.shift()?.()
  }
}

export class CoingeckoError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

async function get(path: string): Promise<any> {
  return slot(async () => {
    let res: Response
    try {
      // Give up after 20 s, so one stuck request can't hold a slot forever.
      res = await fetch(BASE + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20_000) })
    } catch {
      throw new CoingeckoError(0, "Can't reach CoinGecko. Check your internet.")
    }
    if (res.status === 404) throw new CoingeckoError(404, "CoinGecko doesn't know this coin yet.")
    if (!res.ok) throw new CoingeckoError(res.status, `CoinGecko isn't answering right now (error ${res.status}). Try again soon.`)
    return res.json()
  })
}

export type Coin = {
  address: string
  name: string
  symbol: string
  imageUrl: string | null
  priceUsd: number | null
  fdvUsd: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  /** When the coin's biggest pool was created (ms), if Coingecko knows. */
  poolCreatedAt: number | null
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : null
}

/** Name, price, liquidity and pool age. Null when Coingecko doesn't know the coin yet. */
export async function fetchCoin(address: string): Promise<Coin | null> {
  try {
    const body = await get(`/tokens/${address}?include=top_pools`)
    const a = body?.data?.attributes ?? {}
    const pool = (body?.included ?? []).find((x: any) => x?.type === 'pool')?.attributes
    const created = pool?.pool_created_at ? Date.parse(pool.pool_created_at) : NaN
    return {
      address,
      name: a.name ?? 'Unknown',
      symbol: typeof a.symbol === 'string' ? a.symbol.replace(/^\$+/, '') || '?' : '?',
      imageUrl: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
      priceUsd: num(a.price_usd),
      fdvUsd: num(a.fdv_usd),
      liquidityUsd: num(a.total_reserve_in_usd),
      volume24hUsd: num(a.volume_usd?.h24),
      poolCreatedAt: Number.isFinite(created) ? created : null,
    }
  } catch (e) {
    if (e instanceof CoingeckoError && e.status === 404) return null
    throw e
  }
}

// SOL, USDC and USDT are the "money" side of a pool, never the coin being called.
const QUOTES = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
])

/**
 * Links from DexScreener, Photon or Axiom carry a pool address, not the coin's.
 * Returns the called coin's address for a pool, or null if this isn't a pool Coingecko knows.
 */
export async function fetchPoolCoin(pool: string): Promise<string | null> {
  try {
    const body = await get(`/pools/${pool}`)
    const rel = body?.data?.relationships ?? {}
    const ids = [rel.base_token?.data?.id, rel.quote_token?.data?.id]
      .filter((x): x is string => typeof x === 'string' && x.startsWith('solana_'))
      .map((x) => x.slice('solana_'.length))
    return ids.find((x) => !QUOTES.has(x)) ?? null
  } catch (e) {
    if (e instanceof CoingeckoError && e.status === 404) return null
    throw e
  }
}

/** The coin for an address from a message: the coin itself, or the coin in that pool. */
export async function fetchCoinOrPool(address: string): Promise<Coin | null> {
  const coin = await fetchCoin(address)
  if (coin) return coin
  const mint = await fetchPoolCoin(address)
  return mint ? fetchCoin(mint) : null
}

/** Price candles for a coin's top pool, ending at `beforeMs`, oldest first. */
export async function fetchCandles(address: string, period: 'minute' | 'hour', beforeMs: number, limit: number): Promise<Candle[]> {
  try {
    const before = Math.floor(beforeMs / 1000)
    const body = await get(`/tokens/${address}/ohlcv/${period}?before_timestamp=${before}&limit=${limit}`)
    return candlesFromCoingecko(body?.data?.attributes?.ohlcv_list ?? [])
  } catch (e) {
    if (e instanceof CoingeckoError && e.status === 404) return []
    throw e
  }
}
