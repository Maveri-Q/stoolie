// A group's scorecard as a Solana Blink (worker/src/blink.ts serves it).
// The link lists the group's public name, a hash of its ID, and up to 20 calls (coin + sent time).
// The Worker grades those calls itself with CoinGecko, so nobody can type in their own numbers.
// Stamping: Stoolie acts as the Blink client. It asks the Blink for a transaction, the wallet
// signs, and the app sends it. The Worker pays the Devnet fee when the app sends a blockhash.
import { getBase64Decoder, getBase64Encoder, getSignatureFromTransaction, getTransactionCodec, type Base64EncodedWireTransaction } from '@solana/kit'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

import { DAY } from '@/features/calls/grade'
import type { GradedCall, Group } from '@/features/calls/use-calls'
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { WORKER } from '@/features/coingecko/coingecko'
import { groupHash } from '@/features/receipts/receipt-memo'
import { sendWithRetry } from '../receipts/send-retry'

/** Same limit as the Worker: the last 10 calls that are 24 hours old. */
export const MAX_CALLS = 10

/** The scorecard's query string: the newest calls that are 24 hours old, so they can be graded. */
/** The calls a scorecard covers: the group's last 10 that are 24 hours old. */
export function scorecardCalls(group: Group, now = Date.now()): GradedCall[] {
  return group.calls
    .filter((c) => c.callTime + DAY <= now)
    .sort((a, b) => b.callTime - a.callTime)
    .slice(0, MAX_CALLS)
}

export function scorecardQuery(group: Group, now = Date.now()): string | null {
  const calls = scorecardCalls(group, now).map((c) => `${c.coin?.address ?? c.address}.${Math.floor(c.callTime / 1000)}`)
  if (calls.length === 0) return null
  return new URLSearchParams({ n: group.name.slice(0, 60), h: groupHash(group.key), c: calls.join(',') }).toString()
}

/** The link people open: a page with the scorecard, and a Blink in wallets that show Blinks. */
export const shareUrl = (query: string) => `${WORKER}/s?${query}`

/** An error whose message is already plain words for the user (ours or the server's). */
export class StampError extends Error {}

export type Stamp = { signature: string; network: string; at: number }

const storage = createMMKV({ id: 'stoolie-stamps' })
const listeners = new Set<() => void>()
const stampKey = (groupKey: string, network: string) => `${network}|${groupKey}`

export function useStamp(groupKey: string, network: string): Stamp | null {
  const raw = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => storage.getString(stampKey(groupKey, network)) ?? null,
  )
  return raw ? (JSON.parse(raw) as Stamp) : null
}

/** Runs the Blink's "Stamp on Devnet" button from inside Stoolie. Returns the Tx signature. */
export async function stampScorecard({
  group,
  query,
  account,
  client,
  network,
  signTransactions,
}: {
  group: Group
  query: string
  account: Account
  client: SolanaClient
  network: string
  signTransactions: ReturnType<typeof useMobileWallet>['signTransactions']
}): Promise<string> {
  const { value } = await client.rpc
    .getLatestBlockhash({ commitment: 'confirmed' })
    .send()
    .catch(() => {
      throw new StampError("Can't reach Solana. Check your internet.")
    })
  let res: Response
  try {
    res = await fetch(`${WORKER}/blink/scorecard?${query}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account: account.address, blockhash: value.blockhash }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new StampError("Can't reach Stoolie's server. Check your internet.")
  }
  const body = (await res.json().catch(() => ({}))) as { transaction?: string; message?: string }
  if (!res.ok || !body.transaction) throw new StampError(body.message ?? "Stoolie's server couldn't make the stamp. Try again.")
  const codec = getTransactionCodec()
  const signed = await signTransactions(codec.decode(getBase64Encoder().encode(body.transaction)))
  const wire = getBase64Decoder().decode(codec.encode(signed)) as Base64EncodedWireTransaction
  try {
    await sendWithRetry(() => client.rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send())
  } catch {
    throw new StampError("Couldn't send the stamp to Solana. Try again.")
  }
  const signature = getSignatureFromTransaction(signed)
  storage.set(stampKey(group.key, network), JSON.stringify({ signature, network, at: Date.now() } satisfies Stamp))
  listeners.forEach((l) => l())
  return signature
}
