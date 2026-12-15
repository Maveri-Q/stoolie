import type { Lamports } from '@solana/kit'

export function assertCanPayTransactionFee({ balance, fee }: { balance: Lamports; fee: Lamports | null }) {
  if (fee === null) {
    throw new Error("Couldn't work out the network fee. Try again.")
  }
  if (balance < fee) {
    throw new Error('Not enough SOL for the network fee.')
  }
}
