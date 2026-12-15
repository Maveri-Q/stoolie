// Stoolie's shared call record: our own Solana program on Devnet (program/stoolie_record).
// One record per (group, coin). Each phone adds one "seen" mark per call; the chain refuses
// a second mark from the same phone, and nobody can delete a record.
// On Devnet there is no real Seeker Genesis Token, so the wallet stands in for it and marks
// count as "test phones" (verified = false).
import { address, getAddressEncoder, getProgramDerivedAddress, type Address } from '@solana/kit'

import { groupHash } from './receipt-memo.ts'

export const RECORD_PROGRAM = address('AHBiPe6avYpffP1mUneC53dMEzK9rzxJV5qnd1Ap8YXq')

export type CallRecord = { sentAt: number; pricePicoUsd: bigint; seenBy: number; verifiedSeenBy: number }

function hexBytes(hex: string): Uint8Array {
  return Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)))
}

/** Addresses (and bumps) of the call's record and of this wallet's seen mark. */
export async function recordAddresses(group: string, coin: string, wallet: string) {
  const enc = getAddressEncoder()
  const [call, callBump] = await getProgramDerivedAddress({ programAddress: RECORD_PROGRAM, seeds: ['call', hexBytes(groupHash(group)), enc.encode(address(coin))] })
  const [seen, seenBump] = await getProgramDerivedAddress({ programAddress: RECORD_PROGRAM, seeds: ['seen', enc.encode(call), enc.encode(address(wallet))] })
  return { call, callBump, seen, seenBump }
}

// Account layout (after Anchor's 8-byte tag): group_hash 8, coin 32, sent_at i64, price u64,
// opened_by 32, opened_at i64, seen_by u32, verified_seen_by u32, bump u8.
export const CALL_RECORD_SIZE = 8 + 8 + 32 + 8 + 8 + 32 + 8 + 4 + 4 + 1

/** Reads a call record account. Returns null if the bytes are not one. */
export function parseCallRecord(data: Uint8Array): CallRecord | null {
  if (data.length < CALL_RECORD_SIZE) return null
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength)
  return {
    sentAt: Number(v.getBigInt64(48, true)),
    pricePicoUsd: v.getBigUint64(56, true),
    seenBy: v.getUint32(104, true),
    verifiedSeenBy: v.getUint32(108, true),
  }
}

export type RecordState = { call: Address; seen: Address; callBump: number; seenBump: number; callExists: boolean; alreadySeen: boolean; record: CallRecord | null }

type Rpc = {
  getMultipleAccounts: (
    a: Address[],
    c: { encoding: 'base64'; commitment: 'confirmed' },
  ) => { send: () => Promise<{ value: ({ data: readonly [string, string] } | null)[] }> }
}

function fromBase64(s: string): Uint8Array {
  const bin = atob(s)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

/** What the chain holds now for this call and this wallet. */
export async function readRecord(rpc: Rpc, group: string, coin: string, wallet: string): Promise<RecordState> {
  const a = await recordAddresses(group, coin, wallet)
  const { value } = await rpc.getMultipleAccounts([a.call, a.seen], { encoding: 'base64', commitment: 'confirmed' }).send()
  const [callAcc, seenAcc] = value
  return {
    ...a,
    callExists: callAcc !== null,
    alreadySeen: seenAcc !== null,
    record: callAcc ? parseCallRecord(fromBase64(callAcc.data[0])) : null,
  }
}
