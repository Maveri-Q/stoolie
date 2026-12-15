// The scale: one row per group, worst first. Each row is a small ruler from
// -100% to 2x. A colour fill grows from 0% out to the group's knob: red to the
// left, green to the right. When the screen opens, the rows fill one after
// another and each knob gives one soft pulse as it lands.
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { EXAMPLE_APP } from '../../../modules/notification-catcher'
import type { Group } from '../calls/use-calls'
import { BigChange } from '../ui/big-change'
import { Tappable } from '../ui/buttons'
import { C, F } from './theme'

const MAX_ROWS = 6
const KNOB = 18
const TRACK = 4
const ROW_GAP = 18

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/)
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase()
}


/** x position (0..width) for a change, clamped to -100%..+100% (2x). */
function xAt(change: number, width: number): number {
  const c = Math.max(-1, Math.min(1, change))
  return ((c + 1) / 2) * width
}

/** Groups to show: your own groups with a result, worst first. The example only shows until you have your own. */
function standingGroups(groups: Group[]): Group[] {
  const withResult = groups.filter((g) => g.record.median24h !== null)
  const own = withResult.filter((g) => g.app !== EXAMPLE_APP)
  return (own.length > 0 ? own : withResult).sort((a, b) => (a.record.median24h as number) - (b.record.median24h as number)).slice(0, MAX_ROWS)
}

function summary(shown: Group[]): string {
  const losing = shown.filter((g) => (g.record.median24h as number) < 0).length
  const n = shown.length
  if (n === 1) return losing ? "Follow this group and you're usually down a day later." : "Follow this group and you're usually up a day later."
  if (losing === n) return `Follow any of these ${n} groups and you're usually down a day later.`
  if (losing === 0) return `All ${n} groups are usually up a day later.`
  return `Follow ${losing} of these ${n} groups and you're usually down a day later.`
}

export function LineupScale({ groups }: { groups: Group[] }) {
  const [width, setWidth] = useState(0)
  const shown = standingGroups(groups)

  if (shown.length === 0) {
    return <Text style={{ fontFamily: F.regular, fontSize: 13, color: C.mute }}>Groups show up here once a call is 24 hours old.</Text>
  }

  return (
    <View accessibilityLabel={summary(shown)}>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
        <Text style={{ fontFamily: F.medium, fontSize: 11, color: C.loss, letterSpacing: 0.4 }}>Down</Text>
        <Text style={{ fontFamily: F.medium, fontSize: 11, color: C.gain, letterSpacing: 0.4 }}>Up</Text>
      </View>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {/* The 0% line runs through every row. */}
        {width > 0 && (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', left: width / 2 - 0.5, top: -4, bottom: 18, width: 1, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: C.faint }}
          />
        )}
        {shown.map((g, i) => (
          <Row key={g.key} group={g} width={width} order={i} last={i === shown.length - 1} />
        ))}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: C.mute }}>{'−'}100%</Text>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: C.mute }}>0%</Text>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: C.mute }}>2x</Text>
        </View>
      </View>
    </View>
  )
}

function Row({ group, width, order, last }: { group: Group; width: number; order: number; last: boolean }) {
  const router = useRouter()
  const change = group.record.median24h as number
  const loss = change < 0
  const color = loss ? C.loss : C.gain
  const center = width / 2
  const reach = Math.abs(xAt(change, width) - center)

  // p goes 0 -> 1 as the fill grows out from 0%; the halo pulses once when it lands.
  const p = useSharedValue(0)
  const halo = useSharedValue(0)
  useEffect(() => {
    if (width === 0) return
    const delay = 250 + order * 140
    p.set(0)
    p.set(withDelay(delay, withSpring(1, { damping: 17, stiffness: 120, mass: 0.9 })))
    halo.set(0)
    halo.set(withDelay(delay + 420, withSequence(withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: 0 }))))
  }, [width, change, order, p, halo])

  const fill = useAnimatedStyle(() => {
    const w = reach * p.value
    return { width: w, left: loss ? center - w : center }
  })
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: center + (loss ? -1 : 1) * reach * p.value - KNOB / 2 }] }))
  const ring = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - halo.value) * (halo.value > 0 ? 1 : 0), transform: [{ scale: 1 + 1.4 * halo.value }] }))

  return (
    <Tappable
      label={`${group.name}. Usual result 24 hours after a call. Open its record.`}
      onPress={() => router.push({ pathname: '/group/[key]', params: { key: group.key } })}
      style={{ marginBottom: last ? 4 : ROW_GAP }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text numberOfLines={1} style={{ flex: 1, marginRight: 12, fontFamily: F.medium, fontSize: 15, color: C.ink, letterSpacing: -0.2 }}>
          {group.name}
        </Text>
        <BigChange change={change} size={22} />
      </View>

      <View style={{ height: KNOB + 8, justifyContent: 'center', marginTop: 4 }}>
        {/* Quiet base track */}
        <View style={{ height: TRACK, borderRadius: TRACK / 2, backgroundColor: '#EEF0F4' }} />
        {/* Fill from 0% to the knob, fading in toward the knob. */}
        {width > 0 && (
          <Animated.View style={[{ position: 'absolute', height: TRACK + 2, borderRadius: (TRACK + 2) / 2, overflow: 'hidden' }, fill]}>
            {/* Full-size picture pinned at the 0% end; the growing box reveals it. */}
            <Svg width={Math.max(1, reach)} height={TRACK + 2} style={{ position: 'absolute', top: 0, [loss ? 'right' : 'left']: 0 }}>
              <Defs>
                <LinearGradient id={`f${order}`} x1={loss ? '1' : '0'} y1="0" x2={loss ? '0' : '1'} y2="0">
                  <Stop offset="0" stopColor={color} stopOpacity="0.12" />
                  <Stop offset="1" stopColor={color} stopOpacity="0.9" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width={Math.max(1, reach)} height={TRACK + 2} fill={`url(#f${order})`} />
            </Svg>
          </Animated.View>
        )}
        {width > 0 && (
          <Animated.View style={[{ position: 'absolute', left: 0, width: KNOB, height: KNOB }, knob]}>
            <Animated.View style={[{ position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: color }, ring]} />
            <View
              style={{
                width: KNOB,
                height: KNOB,
                borderRadius: KNOB / 2,
                backgroundColor: C.card,
                borderWidth: 4,
                borderColor: color,
                shadowColor: color,
                shadowOpacity: 0.4,
                shadowRadius: 7,
                shadowOffset: { width: 0, height: 2 },
                elevation: 4,
              }}
            />
          </Animated.View>
        )}
      </View>
    </Tappable>
  )
}
