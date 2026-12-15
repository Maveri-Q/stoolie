// History: everything the connected wallet has signed on the current network.
import Ionicons from '@expo/vector-icons/Ionicons'
import { getExplorerUrl, useMobileWallet } from '@wallet-ui/react-native-kit'
import type { Account } from '@wallet-ui/react-native-kit'
import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { C, CARD, F, T, timeAgo } from '@/features/lineup/theme'
import { IconButton, Tappable } from '@/features/ui/buttons'
import { Glow } from '@/features/ui/glow'
import { TAB_SPACE, useTabBarScroll } from '@/features/ui/tab-bar-state'
import { useGetTransactionSignatures } from '@/features/wallet/data-access/use-get-transaction-signatures'
import { networkName, walletErrorText } from '@/features/wallet/wallet-words'

type Tx = NonNullable<ReturnType<typeof useGetTransactionSignatures>['data']>[number]
type Day = { key: string; title: string; txs: Tx[] }

const dayFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function byDay(txs: readonly Tx[]): Day[] {
  const days: Day[] = []
  for (const tx of txs) {
    const ms = tx.blockTime === null ? null : Number(tx.blockTime) * 1000
    const key = ms === null ? 'unknown' : new Date(ms).toISOString().slice(0, 10)
    const last = days[days.length - 1]
    if (last?.key === key) last.txs.push(tx)
    else days.push({ key, title: ms === null ? 'Date unknown' : dayFormat.format(new Date(ms)), txs: [tx] })
  }
  return days
}

/** Plain status for a transaction. */
function status(tx: Tx): { text: string; color: string; bg: string } {
  if (tx.err) return { text: 'Failed', color: C.loss, bg: C.lossSoft }
  if (tx.confirmationStatus === 'finalized' || tx.confirmationStatus === 'confirmed') return { text: 'Confirmed', color: C.gain, bg: C.gainSoft }
  return { text: 'Pending', color: C.warn, bg: C.warnSoft }
}

export function WalletFeatureActivity() {
  const { account } = useMobileWallet()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const onScroll = useTabBarScroll()

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Glow />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE, paddingHorizontal: 16, gap: 14 }}
      >
        <View style={{ paddingHorizontal: 4 }}>
          <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} size={44} />
        </View>
        <View style={{ paddingHorizontal: 4 }}>
          <Text style={{ fontFamily: F.medium, fontSize: 30, lineHeight: 36, color: C.ink, letterSpacing: -0.9 }}>History</Text>
          <Text style={T.body}>Every transaction your wallet has signed. Tap one to open it on Solana Explorer.</Text>
        </View>
        {account ? <HistoryList account={account} /> : <Text style={[T.body, { paddingHorizontal: 4 }]}>Connect your wallet on the Wallet tab first.</Text>}
      </Animated.ScrollView>
    </View>
  )
}

function HistoryList({ account }: { account: Account }) {
  const { cluster } = useAppCluster()
  const activity = useGetTransactionSignatures(account.address)
  const txs = activity.data
  const days = byDay(txs ?? [])
  // A failed refresh keeps the last list, so say so rather than passing it off as current.
  const stale = txs !== undefined && activity.isError

  return (
    <>
      <View style={[CARD, { padding: 18, flexDirection: 'row', alignItems: 'center' }]}>
        <View style={{ flex: 1 }}>
          <Text style={T.strong}>{networkName(cluster.label)}</Text>
          <Text style={T.small}>
            {activity.isLoading ? 'Loading' : txs === undefined ? walletErrorText(activity.error, 'load') : `${txs.length} ${txs.length === 1 ? 'item' : 'items'}`}
          </Text>
          {stale && <Text style={[T.small, { color: C.warn }]}>Couldn&apos;t refresh. This is the last list we saw.</Text>}
        </View>
        <IconButton job icon="refresh" label="Refresh history" onPress={() => activity.refetch({ throwOnError: true })} size={44} />
      </View>

      {txs !== undefined && days.length === 0 && (
        <View style={[CARD, { padding: 22 }]}>
          <Text style={T.h2}>Nothing yet</Text>
          <Text style={[T.body, { marginTop: 4 }]}>When your wallet signs something on this network, it shows up here.</Text>
        </View>
      )}

      {days.map((day) => (
        <View key={day.key} style={{ gap: 8 }}>
          <Text style={[T.small, { paddingHorizontal: 4, marginTop: 4 }]}>{day.title}</Text>
          <View style={[CARD, { paddingHorizontal: 18, paddingVertical: 4 }]}>
            {day.txs.map((tx, i) => {
              const s = status(tx)
              const ms = tx.blockTime === null ? null : Number(tx.blockTime) * 1000
              const url = getExplorerUrl({ network: { id: cluster.id, url: cluster.url }, path: `/tx/${tx.signature}`, provider: 'solana' })
              return (
                <Tappable
                  key={tx.signature}
                  label="Open on Solana Explorer"
                  onPress={() => void Linking.openURL(url)}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={T.strong}>{ms === null ? 'Time unknown' : timeFormat.format(new Date(ms))}</Text>
                    <Text style={T.small}>
                      {ms === null ? '' : `${timeAgo(ms)}. `}Tx {tx.signature.slice(0, 6)}…{tx.signature.slice(-4)}
                    </Text>
                  </View>
                  <View style={{ backgroundColor: s.bg, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, marginRight: 10 }}>
                    <Text style={{ fontFamily: F.medium, fontSize: 12, color: s.color }}>{s.text}</Text>
                  </View>
                  <Ionicons name="open-outline" size={16} color={C.mute} />
                </Tappable>
              )
            })}
          </View>
        </View>
      ))}
    </>
  )
}
