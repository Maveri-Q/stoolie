// Finds coins in a chat message: Solana contract addresses and $TICKERs.
// Pure code, no network. Tested in detect.test.ts.

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/**
 * Decodes a base58 string and returns how many bytes it holds, or null if it
 * contains a character that isn't base58.
 */
export function base58ByteLength(s: string): number | null {
  let leadingZeros = 0;
  while (leadingZeros < s.length && s[leadingZeros] === '1') leadingZeros++;
  let n = 0n;
  for (const ch of s) {
    const v = BASE58_ALPHABET.indexOf(ch);
    if (v < 0) return null;
    n = n * 58n + BigInt(v);
  }
  let bytes = 0;
  while (n > 0n) {
    n >>= 8n;
    bytes++;
  }
  return leadingZeros + bytes;
}

/**
 * A Solana address is 32 bytes written in base58, which is 32 to 44 characters.
 * We only accept strings that decode to exactly 32 bytes, so long random words
 * don't count. All-'1' strings are system addresses, not coins.
 */
export function isSolanaAddress(s: string): boolean {
  if (s.length < 32 || s.length > 44) return false;
  if (/^1+$/.test(s)) return false;
  return base58ByteLength(s) === 32;
}

const ADDRESS_CANDIDATE = /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])/g;
// $ then a letter, then up to 9 letters or digits. "$100" is money, not a ticker.
const TICKER = /(?<![A-Za-z0-9])\$([A-Za-z][A-Za-z0-9]{1,9})(?![A-Za-z0-9])/g;

// Link extras after ? or # (referral codes, maker=<wallet>) are not the coin.
const LINK_EXTRAS = /([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\/[^\s?#]*)[?#]\S*/g;

export function findAddresses(text: string): string[] {
  const found = text.replace(LINK_EXTRAS, '$1').match(ADDRESS_CANDIDATE) ?? [];
  return [...new Set(found.filter(isSolanaAddress))];
}

/** Tickers in upper case, without the $, in the order they appear. */
export function findTickers(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(TICKER)) {
    const t = m[1].toUpperCase();
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

export type Detection = { addresses: string[]; tickers: string[] };

export function detectCoins(text: string): Detection {
  return { addresses: findAddresses(text), tickers: findTickers(text) };
}
