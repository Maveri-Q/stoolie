// Sends a signed transaction, trying again on a failed send. Pure code, tested in send-retry.test.ts.
// Sending the same signed transaction twice is safe: Solana accepts it at most once.
// If an earlier try did land, Solana answers "already been processed", which counts as sent.

const ALREADY_SENT = /already been processed/i

export async function sendWithRetry(send: () => Promise<unknown>, tries = 3, waitMs = 1500): Promise<void> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      await send()
      return
    } catch (e) {
      if (ALREADY_SENT.test(String((e as Error)?.message ?? e))) return
      last = e
      console.warn(`Send try ${i + 1} of ${tries} failed:`, String((e as Error)?.message ?? e))
      if (i < tries - 1) await new Promise((r) => setTimeout(r, waitMs))
    }
  }
  throw last
}
