// What a call receipt says on Solana. Pure code, no phone APIs, so it is easy to test.
// Only the coin address, times, the price at the call and a hashed group ID go onchain.
// Never the message text, the sender, or the group's name.
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'

export type ReceiptInput = {
  /** Stable group key from calls.ts, e.g. "tg:-100123". */
  group: string
  /** Coin (mint) address. */
  address: string
  /** When the group sent the call (ms). */
  callTime: number
  /** When it reached this phone (ms). */
  caughtAt: number
  /** USD price at the call, or null if CoinGecko had none. */
  entry: number | null
}

/** First 16 hex characters of sha256("stoolie:" + group). Same group, same ID, on every phone. */
export function groupHash(group: string): string {
  return bytesToHex(sha256(utf8ToBytes('stoolie:' + group))).slice(0, 16)
}

function iso(ms: number): string {
  return new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z')
}

/** Price with 4 significant digits, without scientific notation for tiny coins. */
export function formatPrice(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return 'none'
  const digits = Math.max(0, 3 - Math.floor(Math.log10(p)))
  return p.toFixed(Math.min(digits, 20)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
}

/** The memo text. One line, under 300 bytes. */
export function receiptMemo(r: ReceiptInput): string {
  return [
    'stoolie-call v1',
    `coin=${r.address}`,
    `sent=${iso(r.callTime)}`,
    `seen=${iso(r.caughtAt)}`,
    `group=${groupHash(r.group)}`,
    `price=${r.entry === null ? 'none' : formatPrice(r.entry)}`,
  ].join(' ')
}
