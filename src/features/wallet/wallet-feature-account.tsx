import Ionicons from '@expo/vector-icons/Ionicons'
import { Account } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { Text, View } from 'react-native'

import { C, CARD, F, T } from '@/features/lineup/theme'
import { IconButton } from '@/features/ui/buttons'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { walletErrorText } from '@/features/wallet/wallet-words'

export function WalletFeatureAccount({ account, disconnect }: { account: Account; disconnect: () => Promise<void> }) {
  const label = account.label ?? 'Solana wallet'
  const [error, setError] = useState<string | null>(null)
  const { data: skrDomain } = useGetPrimarySkrDomain(account.address)
  const { data: isSeeker } = useHasSeekerGenesisToken(account.address)

  return (
    <View style={[CARD, { padding: 18 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="wallet" size={20} color={C.accent} />
        </View>
        <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
          <Text numberOfLines={1} style={T.strong}>
            {label}
          </Text>
          <Text style={T.small}>
            {skrDomain ? `${skrDomain}, ` : ''}address {ellipsify(account.address)}
          </Text>
        </View>
        <IconButton
          job
          size={42}
          icon="power"
          label="Disconnect wallet"
          onPress={async () => {
            setError(null)
            try {
              await disconnect()
            } catch (e) {
              const text = walletErrorText(e, 'disconnect')
              setError(text)
              throw new Error(text)
            }
          }}
        />
      </View>
      {isSeeker ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: C.gainSoft, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, marginTop: 12 }}>
          <Ionicons name="shield-checkmark" size={13} color={C.gain} />
          <Text style={{ fontFamily: F.medium, fontSize: 12, color: C.gain, marginLeft: 5 }}>Seeker verified</Text>
        </View>
      ) : null}
      {error && <Text style={{ fontFamily: F.regular, fontSize: 13, color: C.loss, marginTop: 10 }}>{error}</Text>}
    </View>
  )
}
