// On a group's page: share its scorecard as a picture (with its Blink link), and stamp it on Devnet.
import Ionicons from '@expo/vector-icons/Ionicons'
import { getExplorerUrl, useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Linking from 'expo-linking'
import { useRef } from 'react'
import { Text, View } from 'react-native'
import { captureRef } from 'react-native-view-shot'

import Catcher from '../../../modules/notification-catcher'

import type { Group } from '@/features/calls/use-calls'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { C, CARD, F, T } from '@/features/lineup/theme'
import { ActionButton, Tappable } from '@/features/ui/buttons'
import { walletErrorText } from '@/features/wallet/wallet-words'
import { scorecardCalls, scorecardQuery, shareUrl, StampError, stampScorecard, useStamp } from './scorecard-blink'
import { ScorecardImage, type PictureRef } from './scorecard-image'

export function ScorecardShare({ group }: { group: Group }) {
  const wallet = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const stamp = useStamp(group.key, cluster.id)
  const picture = useRef<PictureRef>(null)
  const query = scorecardQuery(group)
  if (!query) return null
  const url = shareUrl(query)
  const { account } = wallet

  return (
    <View style={[CARD, { padding: 22 }]}>
      <Text style={T.h2}>Share this scorecard</Text>
      <Text style={[T.body, { marginTop: 4 }]}>
        Our server checks every price again, so it can&apos;t be faked. Share public groups only.
      </Text>

      <View style={{ marginTop: 16 }}>
        <ScorecardImage ref={picture} name={group.name} calls={scorecardCalls(group)} />
      </View>

      <View style={{ gap: 10, marginTop: 16 }}>
        <ActionButton
          icon="share-outline"
          label="Share scorecard"
          doneLabel="Shared"
          onPress={async () => {
            // Save the picture above as a PNG in the app cache, then share it with the link as its caption.
            const file = await captureRef(picture, { format: 'png', quality: 1, result: 'tmpfile' })
            Catcher.shareImage(file, `${group.name} on Stoolie: usual result 24 hours after a call. Check it or stamp it on Solana: ${url}`, 'Share scorecard')
          }}
        />
        {stamp ? (
          <Tappable
            label="Open the stamp on Solana Explorer"
            onPress={() => void Linking.openURL(getExplorerUrl({ network: { id: cluster.id, url: cluster.url }, path: `/tx/${stamp.signature}`, provider: 'solana' }))}
            style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.gainSoft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 }}
          >
            <Ionicons name="checkmark-circle" size={18} color={C.gain} />
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.ink }}>Scorecard stamped on {cluster.label}</Text>
              <Text style={T.small}>
                Tx {stamp.signature.slice(0, 6)}…{stamp.signature.slice(-4)}. Open on Solana Explorer.
              </Text>
            </View>
            <Ionicons name="open-outline" size={16} color={C.mute} />
          </Tappable>
        ) : (
          <ActionButton
            look="white"
            icon={account ? 'create-outline' : 'link-outline'}
            label={account ? `Stamp on ${cluster.label}` : 'Connect wallet to stamp'}
            doneLabel={account ? 'Stamped' : 'Connected'}
            onPress={async () => {
              try {
                if (!account) {
                  await wallet.connect()
                  return
                }
                await stampScorecard({ group, query, account, client, network: cluster.id, signTransactions: wallet.signTransactions })
              } catch (e) {
                // Our own and the server's messages are already plain words; keep them.
                if (e instanceof StampError) throw e
                throw new Error(walletErrorText(e, account ? 'sign' : 'connect'))
              }
            }}
          />
        )}
      </View>
      <Text style={[T.small, { marginTop: 10, textAlign: 'center' }]}>Stamping saves today&apos;s result on Solana for good. Stoolie pays the fee.</Text>
    </View>
  )
}
