// Under each call: sign a receipt on Solana, or open the one already signed.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useQuery } from '@tanstack/react-query'
import { getExplorerUrl, useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Linking from 'expo-linking'
import { Text, View } from 'react-native'

import type { GradedCall } from '@/features/calls/use-calls'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { C, F, T } from '@/features/lineup/theme'
import { ActionButton, Tappable } from '@/features/ui/buttons'
import { walletErrorText } from '@/features/wallet/wallet-words'
import { receiptKey, sendReceipt, useReceipt } from './receipts'
import { readRecord } from './record'

export function ReceiptRow({ call }: { call: GradedCall }) {
  const wallet = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const key = receiptKey(call.id, call.callTime, cluster.id)
  const receipt = useReceipt(key)
  const coin = call.coin?.address ?? call.address
  const shared = useQuery({
    queryKey: ['shared-record', cluster.id, call.group, coin, receipt?.wallet],
    enabled: !!receipt?.shared,
    staleTime: 60_000,
    // Right after sending, Solana may not have confirmed it yet: look again until the record shows.
    refetchInterval: (q) => (q.state.data?.record || q.state.dataUpdateCount > 20 ? false : 3000),
    queryFn: () => readRecord(client.rpc, call.group, coin, receipt!.wallet),
  })
  const seenBy = shared.data?.record?.seenBy

  if (receipt) {
    const url = getExplorerUrl({ network: { id: cluster.id, url: cluster.url }, path: `/tx/${receipt.signature}`, provider: 'solana' })
    return (
      <Tappable
        label="Open this receipt on Solana Explorer"
        onPress={() => void Linking.openURL(url)}
        style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: C.gainSoft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 }}
      >
        <Ionicons name="checkmark-circle" size={18} color={C.gain} />
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.ink }}>Receipt on {cluster.label}</Text>
          <Text style={T.small}>
            Tx {receipt.signature.slice(0, 6)}…{receipt.signature.slice(-4)}. Open on Solana Explorer.
          </Text>
          {seenBy !== undefined && (
            <Text style={T.small}>
              In the shared record. Added by {seenBy} {seenBy === 1 ? 'phone' : 'phones'}, each counted once.
            </Text>
          )}
        </View>
        <Ionicons name="open-outline" size={16} color={C.mute} />
      </Tappable>
    )
  }

  const { account } = wallet
  return (
    <View style={{ marginTop: 14 }}>
      <ActionButton
        look="white"
        icon={account ? 'create-outline' : 'link-outline'}
        label={account ? `Sign a receipt on ${cluster.label}` : 'Connect wallet to sign a receipt'}
        doneLabel={account ? 'Signed' : 'Connected'}
        onPress={async () => {
          try {
            if (!account) {
              await wallet.connect()
              return
            }
            await sendReceipt({
              key,
              input: { group: call.group, address: coin, callTime: call.callTime, caughtAt: call.caughtAt, entry: call.grade?.entry ?? null },
              account,
              client,
              network: cluster.id,
              signTransactions: wallet.signTransactions,
            })
          } catch (e) {
            const msg = e instanceof Error ? e.message : ''
            // Our own server messages are already plain; keep them.
            if (/^(Can't reach Stoolie|Can't reach Solana|This phone already|Stoolie's server|Only Stoolie|Not a Solana|Missing or bad|Receipts are not|Bad record)/.test(msg)) throw e
            throw new Error(walletErrorText(e, account ? 'sign' : 'connect'))
          }
        }}
      />
      <Text style={[T.small, { textAlign: 'center', marginTop: 8 }]}>
        Saved on Solana for good. Your messages never leave the phone.
      </Text>
    </View>
  )
}
