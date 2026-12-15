import type { Lamports } from '@solana/kit'
import { Account } from '@wallet-ui/react-native-kit'
import { Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { C, CARD, F, T } from '@/features/lineup/theme'
import { IconButton } from '@/features/ui/buttons'
import { useGetBalance } from '@/features/wallet/data-access/use-get-balance'
import { networkNote, walletErrorText } from '@/features/wallet/wallet-words'

export const LAMPORTS_PER_SOL = 1_000_000_000n

/** Splits a balance into its whole part and up to 4 decimals, e.g. ["1", ".25"]. */
function splitSol(lamports: Lamports): [string, string] {
  const whole = lamports / LAMPORTS_PER_SOL
  const frac = (lamports % LAMPORTS_PER_SOL).toString().padStart(9, '0').slice(0, 4).replace(/0+$/, '')
  return [whole.toLocaleString(), frac ? `.${frac}` : '']
}

export function WalletFeatureBalance({ account }: { account: Account }) {
  const balance = useGetBalance(account.address)
  const { cluster } = useAppCluster()
  const value = balance.data?.value
  // A failed refresh keeps the last value, so say so rather than passing it off as current.
  const isStale = value !== undefined && balance.isError
  const [whole, frac] = value !== undefined ? splitSol(value) : ['', '']

  return (
    <View style={[CARD, { padding: 22 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={T.label}>Balance</Text>
          {value !== undefined ? (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 6 }}>
              <Text style={{ fontFamily: F.light, fontSize: 64, lineHeight: 70, color: C.ink, letterSpacing: -2.6 }}>{whole}</Text>
              <Text style={{ fontFamily: F.light, fontSize: 64, lineHeight: 70, color: C.faint, letterSpacing: -2.6 }}>{frac}</Text>
              <Text style={{ fontFamily: F.regular, fontSize: 18, color: C.mute, marginLeft: 8 }}>SOL</Text>
            </View>
          ) : (
            <Text style={{ fontFamily: F.light, fontSize: 40, lineHeight: 70, color: C.faint, letterSpacing: -1.2 }}>
              {balance.isError ? 'Not loaded' : 'Loading'}
            </Text>
          )}
        </View>
        <IconButton job icon="refresh" label="Refresh balance" onPress={() => balance.refetch({ throwOnError: true })} />
      </View>
      <Text style={T.small}>{networkNote(cluster.label)}</Text>
      {isStale && <Text style={[T.small, { color: C.warn, marginTop: 6 }]}>Couldn&apos;t refresh. This is the last balance we saw.</Text>}
      {balance.isError && !isStale && <Text style={[T.small, { color: C.loss, marginTop: 6 }]}>{walletErrorText(balance.error, 'load')}</Text>}
    </View>
  )
}
