// The scorecard picture that gets shared. Drawn with the app's own parts, then saved as a PNG
// (react-native-view-shot). Numbers come from grade.ts on the same calls the Blink link lists,
// so the picture and the link always agree.
import type { ComponentRef, Ref } from 'react'
import { Text, View } from 'react-native'

import { groupRecord, MIN_SAMPLE } from '@/features/calls/grade'
import type { GradedCall } from '@/features/calls/use-calls'
import { C, F, T } from '@/features/lineup/theme'
import { BigChange } from '@/features/ui/big-change'
import { PigeonMark } from '@/features/ui/pigeon-mark'

export type PictureRef = ComponentRef<typeof View>

export function ScorecardImage({ name, calls, ref }: { name: string; calls: GradedCall[]; ref?: Ref<PictureRef> }) {
  const r = groupRecord(calls.flatMap((c) => (c.grade ? [c.grade] : [])))
  const changes = calls.flatMap((c) => (c.grade?.results.h24.kind === 'done' ? [c.grade.results.h24.change] : []))
  const early = r.graded < MIN_SAMPLE

  return (
    // collapsable={false} keeps this a real view on Android, so it can be captured.
    <View ref={ref} collapsable={false} style={{ backgroundColor: '#F3F4F7', borderRadius: 28, padding: 12 }}>
      <View style={{ backgroundColor: C.card, borderRadius: 22, padding: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <PigeonMark size={28} />
          <Text style={{ fontFamily: F.semi, fontSize: 15, color: C.ink, marginLeft: 8, flex: 1 }}>Stoolie</Text>
          <Text style={T.small}>{calls.length === 1 ? 'Last call' : `Last ${calls.length} calls`}</Text>
        </View>

        <Text numberOfLines={1} style={{ fontFamily: F.medium, fontSize: 22, color: C.ink, letterSpacing: -0.5, marginTop: 16 }}>
          {name}
        </Text>
        <Text style={[T.label, { marginTop: 4 }]}>Usual result 24 hours after a call</Text>
        <View style={{ marginTop: 4 }}>
          <BigChange change={r.median24h} size={64} />
        </View>
        {r.graded > 0 && (
          <View style={{ alignSelf: 'flex-start', backgroundColor: early ? C.warnSoft : C.accentSoft, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, marginTop: 6 }}>
            <Text style={{ fontFamily: F.medium, fontSize: 12, color: early ? C.warn : C.accent }}>{early ? `Only ${r.graded} checked` : `${r.graded} checked`}</Text>
          </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18 }}>
          <View style={{ flex: 1, height: 52, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {changes.map((c, i) => {
              const h = Math.max(4, Math.min(24, Math.abs(c) * 24))
              return <View key={i} style={{ width: 6, height: h, borderRadius: 3, backgroundColor: c < 0 ? C.loss : C.gain, marginTop: c < 0 ? h : 0, marginBottom: c < 0 ? 0 : h }} />
            })}
          </View>
          <View style={{ width: 130 }}>
            <Row label="hit 2x" value={r.doubled} />
            <Row label="−50% or worse" value={r.halved} color={r.halved ? C.loss : C.ink} />
          </View>
        </View>

        <View style={{ height: 1, backgroundColor: C.line, marginTop: 14, marginBottom: 10 }} />
        <Text style={[T.small, { fontSize: 11, lineHeight: 15 }]}>Powered by CoinGecko API. Past results, not advice.</Text>
      </View>
    </View>
  )
}

function Row({ label, value, color = C.ink }: { label: string; value: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginVertical: 2 }}>
      <Text style={[T.small, { color: C.ink2 }]}>{label}</Text>
      <Text style={{ fontFamily: F.medium, fontSize: 16, color }}>{value}</Text>
    </View>
  )
}
