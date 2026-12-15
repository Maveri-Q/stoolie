// Wallet: connect a Solana wallet, see its balance and history.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { C, CARD, F, T } from '@/features/lineup/theme'
import { ActionButton } from '@/features/ui/buttons'
import { Glow } from '@/features/ui/glow'
import { TAB_SPACE, useTabBarScroll } from '@/features/ui/tab-bar-state'
import { WalletFeatureConnected } from '@/features/wallet/wallet-feature-connected'
import { networkName, networkNote, walletErrorText } from '@/features/wallet/wallet-words'

export function WalletFeatureEntry() {
  const wallet = useMobileWallet()
  const { account, connect } = wallet
  const insets = useSafeAreaInsets()
  const onScroll = useTabBarScroll()

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Glow />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: TAB_SPACE, paddingHorizontal: 16, gap: 14 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 4, marginBottom: 4 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.medium, fontSize: 30, lineHeight: 36, color: C.ink, letterSpacing: -0.9 }}>Wallet</Text>
            <Text style={T.body}>{account ? 'Your connected Solana wallet.' : 'Connect a Solana wallet to use Stoolie with it.'}</Text>
          </View>
          <NetworkPill />
        </View>

        {account ? (
          <WalletFeatureConnected account={account} wallet={wallet} />
        ) : (
          <View style={[CARD, { padding: 22, gap: 16 }]}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="wallet-outline" size={24} color={C.accent} />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={T.h2}>No wallet connected</Text>
              <Text style={T.body}>Your wallet app opens and asks you to approve. Stoolie never moves your money on its own.</Text>
            </View>
            <ActionButton
              icon="link-outline"
              label="Connect wallet"
              doneLabel="Connected"
              onPress={async () => {
                try {
                  await connect()
                } catch (e) {
                  throw new Error(walletErrorText(e, 'connect'))
                }
              }}
            />
          </View>
        )}
      </Animated.ScrollView>
    </View>
  )
}

/** Shows which Solana network the app uses. Change it in Settings. */
export function NetworkPill() {
  const { cluster } = useAppCluster()
  const test = cluster.label !== 'Mainnet'
  return (
    <View
      accessible
      accessibilityLabel={`${networkName(cluster.label)}. ${networkNote(cluster.label)}`}
      style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: 'rgba(14,20,34,0.06)' }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: test ? C.warn : C.gain, marginRight: 7 }} />
      <Text style={{ fontFamily: F.medium, fontSize: 13, color: C.ink }}>{cluster.label}</Text>
    </View>
  )
}
