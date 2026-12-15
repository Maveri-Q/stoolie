// Plain-language names for Solana networks and wallet errors, so no screen shows jargon.

/** Network name as crypto users know it. */
export function networkName(label: string): string {
  switch (label) {
    case 'Devnet':
      return 'Devnet'
    case 'Testnet':
      return 'Testnet'
    case 'Mainnet':
      return 'Mainnet'
    case 'Localhost':
      return 'Localhost'
    default:
      return label
  }
}

/** One short line under the network name. */
export function networkNote(label: string): string {
  return label === 'Mainnet' ? 'Real SOL.' : 'Test SOL. Not real money.'
}

function codeOf(error: unknown): string {
  return error !== null && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : ''
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error !== null && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message)
  return typeof error === 'string' ? error : ''
}

/** Turns a wallet error into a sentence anyone can read. */
export function walletErrorText(error: unknown, action: 'connect' | 'disconnect' | 'load' | 'sign'): string {
  const code = codeOf(error)
  const msg = messageOf(error)
  if (code === 'ERROR_ASSOCIATION_CANCELLED' || msg.includes('cancelled by user') || msg.includes('CancellationException')) {
    return 'You closed your wallet before it finished. Tap the button to try again.'
  }
  if (msg.includes('No wallet') || msg.includes('ActivityNotFoundException') || code === 'ERROR_WALLET_NOT_FOUND') {
    return 'No Solana wallet app found on this phone. Install one, then try again.'
  }
  if (msg.toLowerCase().includes('network') || msg.toLowerCase().includes('fetch')) {
    return 'No internet connection. Check it and try again.'
  }
  if (action === 'connect') return "Couldn't connect your wallet. Try again."
  if (action === 'sign') return "Couldn't sign the receipt. Try again."
  if (action === 'disconnect') return "Couldn't disconnect your wallet. Try again."
  return "Couldn't load this. Check your internet and try again."
}
