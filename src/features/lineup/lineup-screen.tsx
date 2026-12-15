// Home: every group that sent you a coin, and where each one stands.
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'

import { EXAMPLE_APP } from '../../../modules/notification-catcher'
import { Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { groupRecord, MIN_SAMPLE } from '../calls/grade'
import { emptyWord, groupCalls, useCalls, useGradedCalls, type Group } from '../calls/use-calls'
import { useIgnoredGroups } from '../calls/group-settings'
import { useAlertData } from '../alerts/alerts'
import { BigChange } from '../ui/big-change'
import { IconButton, Tappable } from '../ui/buttons'
import { GeckoCredit } from '../ui/gecko-credit'
import { Glow } from '../ui/glow'
import { PigeonMark } from '../ui/pigeon-mark'
import { TAB_SPACE, useTabBarScroll } from '../ui/tab-bar-state'
import { initials, LineupScale } from './lineup-wall'
import { C, CARD, F, T, timeAgo } from './theme'

export function LineupScreen() {
  const insets = useSafeAreaInsets()
  const calls = useCalls()
  const graded = useGradedCalls(calls)
  const groups = groupCalls(graded)
  useAlertData(groups, useIgnoredGroups())
  const all = groupRecord(graded.flatMap((c) => (c.grade ? [c.grade] : [])))
  const checking = graded.filter((c) => c.loading).length
  const heroNote =
    all.graded === 0
      ? checking > 0
        ? 'Checking prices on CoinGecko.'
        : 'No call is 24 hours old yet.'
      : all.early
        ? `Only ${all.graded} checked so far. We want ${MIN_SAMPLE} before trusting a pattern.`
        : ''
  const onScroll = useTabBarScroll()
  const queryClient = useQueryClient()

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Glow />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE, paddingHorizontal: 16, gap: 14 }}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, marginBottom: 6 }}>
          <PigeonMark size={48} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={{ fontFamily: F.medium, fontSize: 19, color: C.ink, letterSpacing: -0.4 }}>Your groups</Text>
            <Text style={T.small}>{checking > 0 ? `Checking prices for ${checking} calls` : `${groups.length} ${groups.length === 1 ? 'group' : 'groups'}, ${calls.length} coin calls`}</Text>
          </View>
          <IconButton job icon="refresh" label="Check prices now" onPress={() => queryClient.refetchQueries({ queryKey: ['grade'] }, { throwOnError: true })} />
        </View>

        {/* Hero: the typical result across every graded call, and the scale. */}
        <View style={[CARD, { padding: 22 }]}>
          <Text style={T.label}>Usual result 24 hours after a call</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 6 }}>
            <BigChange change={all.median24h} size={68} empty={emptyWord(graded)} />
            <Text style={[T.body, { color: C.mute, marginLeft: 10 }]}>{all.graded > 0 ? `from ${all.graded} ${all.graded === 1 ? 'call' : 'calls'}` : ''}</Text>
          </View>
          {heroNote ? <Text style={[T.small, { marginBottom: 22 }]}>{heroNote}</Text> : <View style={{ height: 18 }} />}
          <LineupScale groups={groups} />
        </View>

        {groups.length === 0 && (
          <View style={[CARD, { padding: 22 }]}>
            <Text style={T.h2}>No coin calls yet</Text>
            <Text style={[T.body, { marginTop: 4 }]}>Turn on watching in the Inbox tab. When a group you&apos;re in posts a coin, it shows up here with its record.</Text>
          </View>
        )}
        {groups.map((g) => (
          <GroupCard key={g.key} group={g} />
        ))}
        <GeckoCredit note="Past results only. Not advice to buy or sell." />
      </Animated.ScrollView>
    </View>
  )
}

/** Stoolie's mark: two scales sliding past each other, read where they meet. */
/** Why a group has no 24-hour results to show yet. */
function noResultsText(group: Group): string {
  if (group.calls.some((c) => c.loading)) return 'Checking prices on CoinGecko.'
  if (group.calls.some((c) => c.error && !c.grade)) return "Couldn't check prices yet. Trying again soon."
  return 'No call is 24 hours old yet.'
}

function GroupCard({ group }: { group: Group }) {
  const router = useRouter()
  const r = group.record
  const results = group.calls.flatMap((c) => (c.grade?.results.h24.kind === 'done' ? [c.grade.results.h24.change] : [])).slice(0, 16)
  return (
    <Tappable
      label={`${group.name}. Open its record.`}
      onPress={() => router.push({ pathname: '/group/[key]', params: { key: group.key } })}
      style={[CARD, { padding: 18 }]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#F1F3F7', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.semi, fontSize: 14, color: C.ink, letterSpacing: 0.3 }}>{initials(group.name)}</Text>
        </View>
        <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
          <Text numberOfLines={1} style={{ fontFamily: F.medium, fontSize: 17, color: C.ink, letterSpacing: -0.3 }}>
            {group.name}
          </Text>
          <Text style={T.small}>
            {group.app === EXAMPLE_APP && <Text style={{ fontFamily: F.medium, color: C.accent }}>Example. </Text>}
            {group.calls.length} {group.calls.length === 1 ? 'call' : 'calls'}, latest {timeAgo(group.lastCallAt)}
          </Text>
        </View>
        <BigChange change={r.median24h} size={34} empty={emptyWord(group.calls)} />
      </View>

      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 14 }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {results.length > 0 ? <ResultBars results={results} /> : <Text style={T.small}>{noResultsText(group)}</Text>}
        {r.graded > 0 && (
          <View style={{ backgroundColor: r.early ? C.warnSoft : C.accentSoft, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 }}>
            <Text style={{ fontFamily: F.medium, fontSize: 12, color: r.early ? C.warn : C.accent }}>
              {r.early ? `Only ${r.graded} checked` : `${r.graded} checked`}
            </Text>
          </View>
        )}
      </View>
    </Tappable>
  )
}

/** One thin bar per graded call: up for a gain, down for a loss, from a faint middle line. */
function ResultBars({ results }: { results: number[] }) {
  const H = 14
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', height: H * 2 + 2, gap: 4 }}
      accessible
      accessibilityLabel={`${results.filter((c) => c < 0).length} of ${results.length} checked calls were down after 24 hours`}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, top: H, height: 1, backgroundColor: C.line }} />
      {results.map((c, i) => {
        const h = Math.max(3, Math.min(1, Math.abs(c)) * H)
        return (
          <View key={i} style={{ width: 4, height: H * 2 + 2 }}>
            <View style={{ position: 'absolute', width: 4, height: h, borderRadius: 2, backgroundColor: c < 0 ? C.loss : C.gain, ...(c < 0 ? { top: H + 1 } : { bottom: H + 1 }) }} />
          </View>
        )
      })}
    </View>
  )
}
