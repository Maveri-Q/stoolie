// Call receipts: the wallet signs a memo on Solana (Devnet) that records a call, and adds the
// call to Stoolie's shared record (record.ts): one record per call, one mark per phone.
// Our Worker builds the transaction and pays the network fee, so users need no SOL.
// The user's wallet adds its signature, which proves who sent it.
// The memo text comes from receipt-memo.ts. Receipts are remembered on the phone
// so each call shows its own Tx link.
import { getAddressDecoder, getBase64Decoder, getBase64Encoder, getSignatureFromTransaction, getTransactionCodec, type Base64EncodedWireTransaction } from '@solana/kit'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { WORKER } from '@/features/coingecko/coingecko'
import { receiptMemo, type ReceiptInput } from './receipt-memo'
import { readRecord } from './record'
import { sendWithRetry } from './send-retry'

export type Receipt = { signature: string; network: string; wallet: string; memo: string; at: number; shared?: boolean }

const storage = createMMKV({ id: 'stoolie-receipts' })
const listeners = new Set<() => void>()

/** One receipt per call, per network. */
export function receiptKey(callId: string, callTime: number, network: string): string {
  return `${network}|${callId}|${callTime}`
}

function read(key: string): Receipt | null {
  const raw = storage.getString(key)
  if (!raw) return null
  try {
    return JSON.parse(raw) as Receipt
  } catch {
    return null
  }
}

export function useReceipt(key: string): Receipt | null {
  const raw = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => storage.getString(key) ?? null,
  )
  return raw ? read(key) : null
}

/** Asks the Worker for a fee-paid receipt transaction, has the wallet sign it, sends it. Returns the Tx signature. */
export async function sendReceipt({
  key,
  input,
  account,
  client,
  network,
  signTransactions,
}: {
  key: string
  input: ReceiptInput
  account: Account
  client: SolanaClient
  network: string
  signTransactions: ReturnType<typeof useMobileWallet>['signTransactions']
}): Promise<string> {
  const memo = receiptMemo(input)
  const { value } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const state = await readRecord(client.rpc, input.group, input.address, account.address).catch(() => {
    throw new Error("Can't reach Solana. Check your internet.")
  })
  if (state.alreadySeen) throw new Error('This phone already added this call to the shared record.')
  const record = { open: !state.callExists, callBump: state.callBump, seenBump: state.seenBump }

  let res: Response
  try {
    res = await fetch(`${WORKER}/receipt`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ wallet: account.address, memo, blockhash: value.blockhash, record }),
    })
  } catch {
    throw new Error("Can't reach Stoolie's server. Check your internet.")
  }
  const body = (await res.json().catch(() => ({}))) as { transaction?: string; error?: string }
  if (!res.ok || !body.transaction) throw new Error(body.error ?? "Stoolie's server couldn't make the receipt. Try again.")

  const codec = getTransactionCodec()
  const unsigned = codec.decode(getBase64Encoder().encode(body.transaction))
  const signed = await signTransactions(unsigned)
  const wire = getBase64Decoder().decode(codec.encode(signed)) as Base64EncodedWireTransaction
  try {
    await sendWithRetry(() => client.rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send())
  } catch {
    // The fee payer is the first account in the message (after a 3-byte header and a 1-byte count).
    const feePayer = getAddressDecoder().decode(new Uint8Array(unsigned.messageBytes).slice(4, 36))
    const { value: lamports } = await client.rpc.getBalance(feePayer, { commitment: 'confirmed' }).send().catch(() => ({ value: null }))
    if (lamports !== null && lamports < 10_000n) throw new Error("Stoolie's server is out of test SOL for fees. Try again later.")
    throw new Error("Stoolie's server couldn't send the receipt to Solana. Try again.")
  }
  const signature = getSignatureFromTransaction(signed)

  const receipt: Receipt = { signature, network, wallet: account.address, memo, at: Date.now(), shared: true }
  storage.set(key, JSON.stringify(receipt))
  listeners.forEach((l) => l())
  return signature
}
