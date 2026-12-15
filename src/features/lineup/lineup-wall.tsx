// The scale: a ruler from -100% to +100%. Each group is a knob placed at its
// typical result 24 hours after a call. When the screen opens, the knobs slide
// out from 0 to where they stand.
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated'

import type { Group } from '../calls/use-calls'
import { formatChange } from '../calls/grade'
import { SPRING } from '../ui/motion'
import { C, F } from './theme'

const TICKS = Array.from({ length: 21 }, (_, i) => i / 10 - 1)
const ROW = 34
const KNOB = 22

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/)
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase()
}

/** Left edge of a value bubble centred on x, kept inside the card. */
function bubbleLeft(x: number, width: number): number {
  'worklet'
  return Math.max(0, Math.min(width - 72, x - 36))
}

/** x position (0..width) for a change, clamped to -100%..+100%. */
function xAt(change: number, width: number): number {
  const c = Math.max(-1, Math.min(1, change))
  return ((c + 1) / 2) * width
}

export function LineupScale({ groups }: { groups: Group[] }) {
  const [width, setWidth] = useState(0)
  const standing = groups.filter((g) => g.record.median24h !== null).slice(0, 6)

  // Bubbles that would overlap go up a row.
  const sorted = [...standing].sort((a, b) => (a.record.median24h as number) - (b.record.median24h as number))
  const rowOf = new Map<string, number>()
  const lastX: number[] = []
  for (const g of sorted) {
    const x = bubbleLeft(xAt(g.record.median24h as number, width), width)
    let row = 0
    while (lastX[row] !== undefined && x - lastX[row] < 80) row++
    lastX[row] = x
    rowOf.set(g.key, row)
  }
  const rows = Math.max(1, ...[...rowOf.values()].map((r) => r + 1))
  const trackTop = rows * ROW + 8

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: trackTop + KNOB + 34 }}
      accessibilityLabel={`Scale of ${standing.length} groups by usual result 24 hours after a call`}
    >
      {/* Ticks */}
      {width > 0 &&
        TICKS.map((t, i) => {
          const major = i % 5 === 0
          return (
            <View
              key={i}
              style={{
                position: 'absolute',
                left: xAt(t, width) - 0.5,
                top: trackTop + KNOB / 2 - (major ? 9 : 5),
                width: 1,
                height: major ? 18 : 10,
                backgroundColor: t === 0 ? C.ink2 : major ? C.faint : C.line,
              }}
            />
          )
        })}
      {/* Track: losses tint red to the left of 0, gains green to the right. */}
      {width > 0 && (
        <>
          <View style={{ position: 'absolute', left: 0, width: width / 2, top: trackTop + KNOB / 2 - 1.5, height: 3, borderRadius: 2, backgroundColor: 'rgba(224,70,76,0.16)' }} />
          <View style={{ position: 'absolute', left: width / 2, width: width / 2, top: trackTop + KNOB / 2 - 1.5, height: 3, borderRadius: 2, backgroundColor: 'rgba(23,166,115,0.16)' }} />
        </>
      )}
      {width > 0 &&
        standing.map((g, i) => (
          <Knob key={g.key} group={g} width={width} row={rowOf.get(g.key) ?? 0} trackTop={trackTop} order={i} />
        ))}
      <View style={{ position: 'absolute', left: 0, right: 0, top: trackTop + KNOB + 12, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: C.mute }}>{'−'}100%</Text>
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: C.mute }}>0%</Text>
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: C.mute }}>2x</Text>
      </View>
      {standing.length === 0 && (
        <Text style={{ position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center', fontFamily: F.regular, fontSize: 13, color: C.mute }}>
          Groups show up here once a call is 24 hours old.
        </Text>
      )}
    </View>
  )
}

function Knob({ group, width, row, trackTop, order }: { group: Group; width: number; row: number; trackTop: number; order: number }) {
  const change = group.record.median24h as number
  const x = useSharedValue(width / 2)
  useEffect(() => {
    x.value = withDelay(200 + order * 120, withSpring(xAt(change, width), { ...SPRING, damping: 18 }))
  }, [change, width, order, x])
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value - KNOB / 2 }] }))
  const bubble = useAnimatedStyle(() => ({ transform: [{ translateX: bubbleLeft(x.value, width) }] }))
  const stemTop = trackTop - row * ROW - 6
  const color = change < 0 ? C.loss : C.gain

  return (
    <>
      {/* Bubble with the group's initials and number, like a slider's value label. */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            zIndex: 3,
            top: trackTop - (row + 1) * ROW,
            width: 72,
            height: 26,
            borderRadius: 13,
            backgroundColor: C.card,
            borderWidth: 1,
            borderColor: 'rgba(14,20,34,0.07)',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#1A2340',
            shadowOpacity: 0.1,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 3 },
            elevation: 2,
          },
          bubble,
        ]}
      >
        <Text style={{ fontFamily: F.semi, fontSize: 11, color: C.ink, letterSpacing: 0.3 }}>{initials(group.name)}</Text>
        <Text style={{ fontFamily: F.regular, fontSize: 11, color: C.mute, marginLeft: 5 }}>{formatChange(change).replace('-', '−')}</Text>
      </Animated.View>
      {/* Thin dashed stem from bubble to knob. */}
      <Animated.View style={[{ position: 'absolute', zIndex: 1, top: stemTop, height: trackTop - stemTop + 2, width: 1, left: KNOB / 2 - 0.5, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: C.faint }, knob]} />
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: trackTop,
            width: KNOB,
            height: KNOB,
            borderRadius: KNOB / 2,
            backgroundColor: C.card,
            borderWidth: 5,
            borderColor: color,
            shadowColor: color,
            shadowOpacity: 0.35,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 2 },
            elevation: 4,
          },
          knob,
        ]}
      />
    </>
  )
}
