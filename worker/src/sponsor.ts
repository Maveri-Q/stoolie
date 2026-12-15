// Fee sponsor for call receipts on Devnet.
// The Worker builds a one-instruction memo transaction, pays its network fee,
// and signs as fee payer. The user's wallet then adds its own signature, which
// proves who sent the receipt. Users need no SOL.
// It only ever signs a memo in Stoolie's receipt format, so it can't be used
// to move funds or sign anything else.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

export function base58Decode(s: string): Uint8Array {
  let n = 0n;
  for (const ch of s) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('Not base58.');
    n = n * 58n + BigInt(v);
  }
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n % 256n));
    n /= 256n;
  }
  for (const ch of s) {
    if (ch !== '1') break;
    bytes.unshift(0);
  }
  return Uint8Array.from(bytes);
}

export function base58Encode(b: Uint8Array): string {
  let n = 0n;
  for (const x of b) n = n * 256n + BigInt(x);
  let out = '';
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const x of b) {
    if (x !== 0) break;
    out = '1' + out;
  }
  return out;
}

/** Solana's short length prefix ("compact-u16"). */
export function compactU16(n: number): number[] {
  const out: number[] = [];
  let v = n;
  for (;;) {
    const byte = v & 0x7f;
    v >>= 7;
    if (v === 0) {
      out.push(byte);
      return out;
    }
    out.push(byte | 0x80);
  }
}

const B58 = '[1-9A-HJ-NP-Za-km-z]';
const ISO = '\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z';
const MEMO_RE = new RegExp(`^stoolie-call v1 coin=${B58}{32,44} sent=${ISO} seen=${ISO} group=[0-9a-f]{16} price=(none|\\d+(\\.\\d+)?)$`);

/** Only Stoolie receipts get sponsored. */
export function isReceiptMemo(memo: string): boolean {
  return memo.length <= 300 && MEMO_RE.test(memo);
}

export function publicKeyBytes(addr: string): Uint8Array {
  const b = base58Decode(addr);
  if (b.length !== 32) throw new Error('Not a Solana address.');
  return b;
}

/**
 * Legacy message: fee payer (signer, writable), user (signer, read-only),
 * memo program (read-only). One memo instruction that lists the user as signer.
 */
export function buildReceiptMessage(feePayer: Uint8Array, user: Uint8Array, blockhash: Uint8Array, memo: string): Uint8Array {
  const data = new TextEncoder().encode(memo);
  const bytes = [
    2, 1, 1, // header: 2 signatures, 1 read-only signer, 1 read-only non-signer
    ...compactU16(3),
    ...feePayer,
    ...user,
    ...publicKeyBytes(MEMO_PROGRAM),
    ...blockhash,
    ...compactU16(1), // one instruction
    2, // program = memo
    ...compactU16(1),
    1, // account: the user, as signer
    ...compactU16(data.length),
    ...data,
  ];
  return Uint8Array.from(bytes);
}

/** Wire transaction: two signature slots (fee payer filled, user empty), then the message. */
export function buildTransaction(feePayerSig: Uint8Array, message: Uint8Array): Uint8Array {
  return Uint8Array.from([...compactU16(2), ...feePayerSig, ...new Uint8Array(64), ...message]);
}

const PKCS8_PREFIX = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];

/** The sponsor's key from its 32-byte seed (base64). */
export async function importSeed(seedB64: string): Promise<CryptoKey> {
  const seed = Uint8Array.from(atob(seedB64), (c) => c.charCodeAt(0));
  if (seed.length !== 32) throw new Error('Sponsor seed must be 32 bytes.');
  return crypto.subtle.importKey('pkcs8', Uint8Array.from([...PKCS8_PREFIX, ...seed]), { name: 'Ed25519' }, false, ['sign']);
}

export async function sign(key: CryptoKey, message: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, key, message));
}

export function toBase64(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}
