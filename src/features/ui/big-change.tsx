// A big result number, like "-94%". Thin and exact: the number in ink,
// its unit faded, so the eye lands on the number first.
import { Text, View } from 'react-native'

import { formatChange } from '@/features/calls/grade'
import { C, F } from '@/features/lineup/theme'

export function BigChange({ change, size = 44, empty = 'Wait' }: { change: number | null; size?: number; empty?: string }) {
  const lh = Math.round(size * 1.08)
  if (change === null) {
    return <Text style={{ fontFamily: F.light, fontSize: size, lineHeight: lh, color: C.faint, letterSpacing: -size * 0.04 }}>{empty}</Text>
  }
  const text = formatChange(change)
  const unit = text.slice(-1)
  const num = text.slice(0, -1).replace('-', '−')
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline' }} accessible accessibilityLabel={text}>
      <Text style={{ fontFamily: F.light, fontSize: size, lineHeight: lh, color: C.ink, letterSpacing: -size * 0.045 }}>{num}</Text>
      <Text style={{ fontFamily: F.light, fontSize: size, lineHeight: lh, color: C.faint, letterSpacing: -size * 0.045 }}>{unit}</Text>
    </View>
  )
}

/** Small coloured tag that says which way a result went: "Down" in red, "Up" in green. */
export function DirectionTag({ change }: { change: number | null }) {
  if (change === null) return null
  const down = change < 0
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: down ? C.lossSoft : C.gainSoft,
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: 3,
      }}
    >
      <Text style={{ fontFamily: F.medium, fontSize: 12, color: down ? C.loss : C.gain }}>{down ? 'Down' : 'Up'}</Text>
    </View>
  )
}
