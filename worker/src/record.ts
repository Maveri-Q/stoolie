// Stoolie's shared call record (our own Solana program, Devnet).
// The Worker adds two instructions after the receipt memo:
//   open_call: the first phone to add a call creates its record (group hash, coin, sent time, price).
//   see_call:  every phone adds one "seen" mark. The chain refuses a second mark from the same
//              seeker, so each phone counts once.
// All values are taken from the receipt memo, which the Worker has already checked, so the app
// can't make the Worker pay for anything else. Program code: C:\stoolie\program\stoolie_record.
import { base58Decode, compactU16, MEMO_PROGRAM, publicKeyBytes } from './sponsor.ts';

export const RECORD_PROGRAM = 'AHBiPe6avYpffP1mUneC53dMEzK9rzxJV5qnd1Ap8YXq';
export const SYSTEM_PROGRAM = '11111111111111111111111111111111';

export type MemoFields = { coin: Uint8Array; sentAt: bigint; groupHash: Uint8Array; pricePico: bigint };

/** Reads the fields out of a memo that already passed isReceiptMemo. */
export function memoFields(memo: string): MemoFields {
  const get = (k: string) => {
    const m = new RegExp(`(?:^| )${k}=(\\S+)`).exec(memo);
    if (!m) throw new Error(`Memo has no ${k}.`);
    return m[1];
  };
  const hex = get('group');
  const groupHash = Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));
  const sentAt = BigInt(Math.floor(Date.parse(get('sent')) / 1000));
  return { coin: publicKeyBytes(get('coin')), sentAt, groupHash, pricePico: picoUsd(get('price')) };
}

/** "0.0000321" dollars -> millionths of a millionth (exact, no float). "none" -> 0. */
export function picoUsd(price: string): bigint {
  if (price === 'none') return 0n;
  const [whole, frac = ''] = price.split('.');
  const digits = (frac + '000000000000').slice(0, 12);
  const v = BigInt(whole) * 1_000_000_000_000n + BigInt(digits);
  return v > 0xffff_ffff_ffff_ffffn ? 0xffff_ffff_ffff_ffffn : v;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

async function sha256(b: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', b));
}

/** Address for given seeds and bump. The app finds the bump; the program itself checks it is the right one. */
export async function pdaWithBump(seeds: Uint8Array[], bump: number, program = RECORD_PROGRAM): Promise<Uint8Array> {
  const enc = new TextEncoder();
  return sha256(concat(...seeds, Uint8Array.of(bump), base58Decode(program), enc.encode('ProgramDerivedAddress')));
}

export const callSeeds = (f: MemoFields) => [new TextEncoder().encode('call'), f.groupHash, f.coin];
export const seenSeeds = (call: Uint8Array, seeker: Uint8Array) => [new TextEncoder().encode('seen'), call, seeker];

/** Anchor's 8-byte instruction tag. */
export async function discriminator(name: string): Promise<Uint8Array> {
  return (await sha256(new TextEncoder().encode(`global:${name}`))).slice(0, 8);
}

function u64(v: bigint): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, v, true);
  return b;
}
function i64(v: bigint): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigInt64(0, v, true);
  return b;
}

export type RecordPlan = { open: boolean; callBump: number; seenBump: number };

/**
 * Legacy message with the memo plus the record instructions.
 * Accounts: 0 fee payer (signer, writable), 1 user (signer), 2 call (writable), 3 seen (writable),
 * 4 system program, 5 memo program, 6 record program.
 * On Devnet the user's wallet stands in for the Seeker Genesis Token, so verified = false.
 */
export async function buildRecordMessage(feePayer: Uint8Array, user: Uint8Array, blockhash: Uint8Array, memo: string, plan: RecordPlan): Promise<{ message: Uint8Array; call: Uint8Array; seen: Uint8Array }> {
  const f = memoFields(memo);
  const call = await pdaWithBump(callSeeds(f), plan.callBump);
  const seen = await pdaWithBump(seenSeeds(call, user), plan.seenBump);
  const memoData = new TextEncoder().encode(memo);

  const ix = (program: number, accounts: number[], data: Uint8Array) => [program, ...compactU16(accounts.length), ...accounts, ...compactU16(data.length), ...data];
  const instructions: number[][] = [ix(5, [1], memoData)];
  if (plan.open) {
    instructions.push(ix(6, [0, 1, 2, 4], concat(await discriminator('open_call'), f.groupHash, f.coin, i64(f.sentAt), u64(f.pricePico))));
  }
  instructions.push(ix(6, [0, 1, 2, 3, 4], concat(await discriminator('see_call'), user, Uint8Array.of(0))));

  const message = Uint8Array.from([
    2, 1, 3, // 2 signatures, 1 read-only signer (user), 3 read-only non-signers (programs)
    ...compactU16(7),
    ...feePayer,
    ...user,
    ...call,
    ...seen,
    ...publicKeyBytes(SYSTEM_PROGRAM),
    ...publicKeyBytes(MEMO_PROGRAM),
    ...publicKeyBytes(RECORD_PROGRAM),
    ...blockhash,
    ...compactU16(instructions.length),
    ...instructions.flat(),
  ]);
  return { message, call, seen };
}
