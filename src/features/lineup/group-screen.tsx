// One group's record: a hero card with its typical result, then every call it made.
// Each call has a step bar from 1 h to 24 h to 7 days that fills as results come in.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { appName, EXAMPLE_APP, SHARED_APP } from '../../../modules/notification-catcher'
import { exampleDay, removeExample } from '../onboarding/example'
import { setStep, useStep } from '../onboarding/welcome'
import { formatChange, MIN_SAMPLE, type Result } from '../calls/grade'
import { windowWords, type Runup } from '../calls/runup'
import { emptyWord, groupCalls, useCalls, useGradedCalls, type GradedCall, type Group } from '../calls/use-calls'
import { ScorecardShare } from '../blinks/scorecard-share'
import { ReceiptRow } from '../receipts/receipt-row'
import { BigChange } from '../ui/big-change'
import { ActionButton, IconButton } from '../ui/buttons'
import { GeckoCredit } from '../ui/gecko-credit'
import { Glow } from '../ui/glow'
import { TAB_SPACE, useTabBarScroll } from '../ui/tab-bar-state'
import { C, CARD, changeColor, F, money, T, timeAgo } from './theme'

export function GroupScreen() {
  const { key } = useLocalSearchParams<{ key: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const calls = useCalls().filter((c) => c.group === key)
  const graded = useGradedCalls(calls)
  const group = groupCalls(graded)[0]
  const onScroll = useTabBarScroll()

  const back = (
    <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} size={44} />
  )

  if (!group) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 12, paddingHorizontal: 20, gap: 16 }}>
        {back}
        <Text style={T.body}>No calls from this group on this phone.</Text>
      </View>
    )
  }
  const r = group.record
  const app = appName(group.app)

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Glow />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE, paddingHorizontal: 16, gap: 14 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
          {back}
          <Text style={[T.small, { marginLeft: 12 }]}>{group.app === SHARED_APP ? 'Group you added' : group.app === EXAMPLE_APP ? 'Example' : `${app} group`}</Text>
        </View>

        <View style={{ paddingHorizontal: 4 }}>
          <Text style={{ fontFamily: F.medium, fontSize: 30, lineHeight: 36, color: C.ink, letterSpacing: -0.9 }}>{group.name}</Text>
        </View>

        {group.app === EXAMPLE_APP && <ExampleNote />}

        <View style={[CARD, { padding: 22 }]}>
          <Text style={T.label}>Usual result 24 hours after a call</Text>
          <View style={{ marginTop: 6 }}>
            <BigChange change={r.median24h} size={72} empty={emptyWord(group.calls)} />
          </View>
          {(r.graded === 0 || r.early) && (
            <Text style={T.small}>
              {r.graded === 0
                ? group.calls.some((c) => c.loading)
                  ? 'Checking prices on CoinGecko.'
                  : 'No call is 24 hours old yet.'
                : `Early signal. We want ${MIN_SAMPLE} checked.`}
            </Text>
          )}
          <View style={STRIP}>
            <Stat label="checked" value={r.graded} />
            <Divider />
            <Stat label="hit 2x" value={r.doubled} />
            <Divider />
            <Stat label="−50% or worse" value={r.halved} />
          </View>
        </View>

        <BeforeCard group={group} />

        <ScorecardShare group={group} />

        <Text style={[T.h2, { paddingHorizontal: 4, marginTop: 6 }]}>Calls</Text>
        {group.calls.map((c) => (
          <CallCard key={c.id} call={c} />
        ))}
        <GeckoCredit note="A call is the group's first post of a coin. Past results, not advice." />
      </Animated.ScrollView>
    </View>
  )
}

function ExampleNote() {
  const router = useRouter()
  const step = useStep()
  // Leaving the example during first run moves on to the last first-run step.
  useEffect(
    () => () => {
      if (step === 'example') setStep('catch')
    },
    [step],
  )
  return (
    <View style={[CARD, { padding: 22, gap: 12 }]}>
      <Text style={T.strong}>This is an example.</Text>
      <Text style={T.body}>
        Real calls from a public Telegram channel, caught on our test phone on {exampleDay()}. Prices are real, from CoinGecko. Your own groups show up once you turn on watching or share a call.
      </Text>
      <ActionButton
        look="white"
        icon="trash-outline"
        label="Remove example"
        doneLabel="Removed"
        onPress={() => {
          removeExample()
          setTimeout(() => router.navigate('/'), 500)
        }}
      />
    </View>
  )
}

function Divider() {
  return <View style={{ width: 1, backgroundColor: '#E6E8EE', marginVertical: 2 }} />
}

const STRIP = { flexDirection: 'row', marginTop: 18, backgroundColor: '#F6F7FA', borderRadius: 18, paddingVertical: 14, paddingHorizontal: 6 } as const

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontFamily: F.light, fontSize: 30, lineHeight: 34, color: C.ink, letterSpacing: -1 }}>{value}</Text>
      <Text style={[T.small, { textAlign: 'center' }]}>{label}</Text>
    </View>
  )
}

function CallCard({ call }: { call: GradedCall }) {
  const g = call.grade
  const symbol = call.coin?.symbol ?? call.tickers[0] ?? call.address.slice(0, 4)
  const head = g?.headStart ?? null
  return (
    <View style={[CARD, { padding: 18, borderRadius: 26 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text numberOfLines={1} style={{ fontFamily: F.medium, fontSize: 20, color: C.ink, letterSpacing: -0.4, flexShrink: 1 }}>
          ${symbol.toUpperCase()}
        </Text>
        <Text style={T.small}>{timeAgo(call.callTime)}</Text>
      </View>
      <Text numberOfLines={1} style={[T.small, { marginTop: 2 }]}>
        {call.coin ? `${call.coin.name}. ${call.coin.liquidityUsd !== null && call.coin.liquidityUsd < 1 ? "No liquidity left." : `Liquidity ${money(call.coin.liquidityUsd)}.`}` : call.loading ? 'Checking the price on CoinGecko.' : call.error ? call.error : "CoinGecko doesn't know this coin yet."}
      </Text>

      {head !== null && Math.abs(head) >= 0.05 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: C.warnSoft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, marginTop: 10 }}>
          <Ionicons name="time-outline" size={14} color={C.warn} />
          <Text style={{ fontFamily: F.medium, fontSize: 13, color: C.warn, marginLeft: 6 }}>
            {head > 0 ? 'It was already up' : 'It had already dropped'} {formatChange(Math.abs(head)).replace('+', '')} by the time you saw it
          </Text>
        </View>
      )}

      {call.runup && Math.abs(call.runup.change) >= 0.05 && <RunupChip runup={call.runup} />}

      {g && <StepBar results={[g.results.h1, g.results.h24, g.results.d7]} />}
      {g && hasSpike([g.results.h1, g.results.h24, g.results.d7]) && (
        <Text
          accessibilityRole="link"
          onPress={() => Linking.openURL(`https://www.geckoterminal.com/solana/tokens/${call.coin?.address ?? call.address}`)}
          style={[T.small, { marginTop: 12 }]}
        >
          Price spike from a very small pool. <Text style={{ color: C.accent }}>Check the chart.</Text>
        </Text>
      )}
      {call.reposts > 0 && (
        <Text style={[T.small, { marginTop: 12 }]}>
          Posted {call.reposts} more {call.reposts === 1 ? 'time' : 'times'} after the first call.
        </Text>
      )}
      {call.app !== EXAMPLE_APP && <ReceiptRow call={call} />}
    </View>
  )
}

/** "Already up before they posted": how this group's coins moved in the hour before each post. */
function BeforeCard({ group }: { group: Group }) {
  const u = group.runups
  const loading = group.calls.some((c) => c.loading)
  return (
    <View style={[CARD, { padding: 22 }]}>
      <Text style={T.label}>Usual move in the hour before they posted</Text>
      <View style={{ marginTop: 6 }}>
        <BigChange change={u.median} size={56} />
      </View>
      {u.checked === 0 ? (
        <Text style={T.small}>{loading ? 'Checking prices on CoinGecko.' : 'No price history before these calls.'}</Text>
      ) : (
        <View style={STRIP}>
          <Stat label="checked" value={u.checked} />
          <Divider />
          <Stat label="already up 50%+" value={u.ranUp} />
          <Divider />
          <Stat label="down a day later" value={u.ranUpChecked === 0 ? '–' : `${u.ranUpThenFell}/${u.ranUpChecked}`} />
        </View>
      )}
      <Text style={[T.small, { marginTop: 12 }]}>Timing only. Not proof of who bought first.</Text>
    </View>
  )
}

function RunupChip({ runup }: { runup: Runup }) {
  const up = runup.change > 0
  const amount = formatChange(Math.abs(runup.change)).replace('+', '')
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: up ? C.warnSoft : '#F1F3F6', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, marginTop: 10, maxWidth: '100%' }}>
      <Ionicons name={up ? 'trending-up' : 'trending-down'} size={14} color={up ? C.warn : C.ink2} />
      <Text style={{ fontFamily: F.medium, fontSize: 13, color: up ? C.warn : C.ink2, marginLeft: 6, flexShrink: 1 }}>
        {up ? 'Up' : 'Down'} {amount} in {windowWords(runup.windowMs)} before they posted
      </Text>
    </View>
  )
}

/** A result of 100x or more almost always comes from one odd trade in a tiny pool. We show it, with a note. */
const SPIKE = 99

function hasSpike(results: Result[]): boolean {
  return results.some((r) => r.kind === 'done' && r.change >= SPIKE)
}

const STOPS = ['1 hour', '24 hours', '7 days']

function resultText(r: Result): string {
  if (r.kind === 'pending') return 'Not yet'
  if (r.kind === 'no-price') return 'No price found'
  return formatChange(r.change).replace('-', '−')
}

/**
 * A pill with three stops. The filled part runs from dark ink to the colour of
 * the latest result, up to the last stop that has one. Stops ahead stay faint.
 */
function StepBar({ results }: { results: Result[] }) {
  const [width, setWidth] = useState(0)
  const reached = results.reduce((n, r, i) => (r.kind !== 'pending' ? i + 1 : n), 0)
  const last = [...results].reverse().find((r) => r.kind === 'done')
  const end = last && last.kind === 'done' ? changeColor(last.change) : C.ink2
  const H = 44
  const stopX = (i: number) => H / 2 + (i * (width - H)) / 2
  const fillW = reached === 0 ? 0 : stopX(reached - 1) + H / 2

  return (
    <View style={{ marginTop: 16 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: H, borderRadius: H / 2, backgroundColor: '#F1F3F6', overflow: 'hidden' }}>
        {width > 0 && fillW > 0 && (
          <Svg width={fillW} height={H} style={{ position: 'absolute', left: 0, top: 0 }}>
            <Defs>
              <LinearGradient id="fill" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={C.ink} />
                <Stop offset="1" stopColor={end} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={fillW} height={H} rx={H / 2} fill="url(#fill)" />
          </Svg>
        )}
        {width > 0 &&
          results.map((r, i) => {
            const done = i < reached
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: stopX(i) - 13,
                  top: H / 2 - 13,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? 'rgba(255,255,255,0.18)' : '#E4E7EC',
                  borderWidth: done ? 1.5 : 0,
                  borderColor: 'rgba(255,255,255,0.7)',
                }}
              >
                {done ? (
                  <Ionicons name={r.kind === 'done' ? 'checkmark' : 'remove'} size={14} color="#FFFFFF" />
                ) : (
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.faint }} />
                )}
              </View>
            )
          })}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 10 }}>
        {results.map((r, i) => (
          <View key={i} style={{ flex: 1, alignItems: i === 0 ? 'flex-start' : i === 2 ? 'flex-end' : 'center' }}>
            <Text style={{ fontFamily: r.kind === 'done' ? F.medium : F.regular, fontSize: 17, color: r.kind === 'done' ? changeColor(r.change) : C.faint, letterSpacing: -0.3 }}>
              {resultText(r)}
            </Text>
            <Text style={T.small}>{STOPS[i]}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}
