import Ionicons from '@expo/vector-icons/Ionicons'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'

import { C, CARD, T } from '@/features/lineup/theme'
import { Tappable } from '@/features/ui/buttons'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { WalletFeatureBalance } from '@/features/wallet/wallet-feature-balance'

export function WalletFeatureConnected({ account, wallet }: { account: Account; wallet: ReturnType<typeof useMobileWallet> }) {
  const router = useRouter()
  return (
    <View style={{ gap: 14 }}>
      <WalletFeatureBalance account={account} />
      <WalletFeatureAccount account={account} disconnect={wallet.disconnect} />
      <Tappable label="Open wallet history" onPress={() => router.push('/wallet/activity')} style={[CARD, { padding: 18, flexDirection: 'row', alignItems: 'center' }]}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#F1F3F7', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="time-outline" size={20} color={C.ink} />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={T.strong}>History</Text>
          <Text style={T.small}>Your transactions</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.mute} />
      </Tappable>
    </View>
  )
}
