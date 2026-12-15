// Shared motion values, so every press and pop feels the same across the app.
import { Vibration } from 'react-native'
import { withRepeat, withSequence, withTiming } from 'react-native-reanimated'

/** Springy but settled. Used for presses, tabs and switches. */
export const SPRING = { damping: 16, stiffness: 260, mass: 0.7 }
/** Looser spring with a visible bounce. Used when something lands. */
export const BOUNCE = { damping: 9, stiffness: 180, mass: 0.8 }

/** A tiny buzz so a tap is felt as well as seen. */
export function buzz(kind: 'tap' | 'done' | 'error' = 'tap') {
  if (kind === 'tap') Vibration.vibrate(8)
  else if (kind === 'done') Vibration.vibrate([0, 14, 70, 22])
  else Vibration.vibrate([0, 30, 50, 30])
}

/** Side-to-side shake, for "no". */
export function shake() {
  'worklet'
  return withSequence(
    withTiming(-9, { duration: 45 }),
    withRepeat(withTiming(9, { duration: 70 }), 4, true),
    withTiming(0, { duration: 45 }),
  )
}
