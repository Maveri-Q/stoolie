// Settings: which Solana network to use, what leaves the phone, and the app version.
import Ionicons from '@expo/vector-icons/Ionicons'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { C, CARD, F, T } from '@/features/lineup/theme'
import { addExample, exampleGroupKey, useHasExample } from '@/features/onboarding/example'
import { ActionButton, Tappable } from '@/features/ui/buttons'
import { Glow } from '@/features/ui/glow'
import { TAB_SPACE, useTabBarScroll } from '@/features/ui/tab-bar-state'
import { networkName, networkNote } from '@/features/wallet/wallet-words'
import packageJson from '../../../package.json'

const STAYS = ['The text of your messages', 'Who sent them', 'The names of your chats and groups']
const LEAVES = ['The coin address, to look up its price on CoinGecko']

export function SettingsFeatureEntry() {
  const insets = useSafeAreaInsets()
  const onScroll = useTabBarScroll()
  const { cluster: active, clusters, setCluster } = useAppCluster()
  const appName = Constants.expoConfig?.name ?? 'Stoolie'
  const router = useRouter()
  const hasExample = useHasExample()
  const openExample = () => {
    if (!hasExample) addExample()
    const key = exampleGroupKey()
    if (key) router.navigate({ pathname: '/group/[key]', params: { key } })
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Glow />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: TAB_SPACE, paddingHorizontal: 16, gap: 14 }}
      >
        <View style={{ paddingHorizontal: 4, marginBottom: 4 }}>
          <Text style={{ fontFamily: F.medium, fontSize: 30, lineHeight: 36, color: C.ink, letterSpacing: -0.9 }}>Settings</Text>
        </View>

        <View style={[CARD, { paddingHorizontal: 22, paddingVertical: 18 }]}>
          <Text style={T.label}>Solana network</Text>
          <Text style={[T.small, { marginTop: 2 }]}>Where your wallet signs. Use Devnet while Stoolie is new.</Text>
          {clusters
            .filter((c) => c.isEnabled && (c.label === 'Devnet' || c.label === 'Mainnet'))
            .map((c, i) => {
              const on = c.id === active.id
              return (
                <Tappable
                  key={c.id}
                  label={`Use ${networkName(c.label)}`}
                  onPress={() => {
                    setCluster(c.id)
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line, marginTop: i === 0 ? 8 : 0 }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={T.strong}>{networkName(c.label)}</Text>
                    <Text style={T.small}>{networkNote(c.label)}</Text>
                  </View>
                  <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 7 : 1.5, borderColor: on ? C.accent : C.faint, backgroundColor: C.card }} />
                </Tappable>
              )
            })}
        </View>

        <View style={[CARD, { paddingHorizontal: 22, paddingVertical: 18, gap: 12 }]}>
          <Text style={T.label}>Example group</Text>
          <Text style={T.small}>Real calls from a public channel, checked with live CoinGecko prices.</Text>
          <ActionButton icon="eye-outline" label={hasExample ? 'Open the example' : 'See the example'} onPress={openExample} />
        </View>

        <View style={[CARD, { paddingHorizontal: 22, paddingVertical: 18, gap: 10 }]}>
          <Text style={T.label}>Your privacy</Text>
          <Text style={T.strong}>Stays on this phone</Text>
          {STAYS.map((s) => (
            <Line key={s} icon="lock-closed" color={C.gain} text={s} />
          ))}
          <Text style={[T.strong, { marginTop: 6 }]}>Leaves this phone</Text>
          {LEAVES.map((s) => (
            <Line key={s} icon="arrow-up" color={C.accent} text={s} />
          ))}
          <Text style={T.small}>Stoolie never reads your clipboard and never moves your money on its own.</Text>
        </View>

        <Text style={[T.small, { textAlign: 'center', marginTop: 4 }]}>
          {appName} {Constants.expoConfig?.version ?? packageJson.version}. Prices from CoinGecko.
        </Text>
      </Animated.ScrollView>
    </View>
  )
}

function Line({ icon, color, text }: { icon: 'lock-closed' | 'arrow-up'; color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Ionicons name={icon} size={14} color={color} />
      <Text style={[T.body, { marginLeft: 10, flex: 1 }]}>{text}</Text>
    </View>
  )
}
