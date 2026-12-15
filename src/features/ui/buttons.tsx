// Stoolie's buttons. Every one answers a touch at once (under 100 ms):
// it sinks on press, springs back, and buzzes lightly.
//  - Tappable: any card or row that opens something.
//  - IconButton: a round white button with one icon, like a search or bell button.
//    Can run a job: spinner while it works, then a check with a pulse ring.
//  - ActionButton: a pill that runs a job. Spinner, then a pulsing check;
//    a shake and a plain reason if it fails.
//  - HoldButton: for things you can't undo. Hold to fill, let go early to cancel.
//    If it can't be used, a tap says why instead of doing nothing.
//  - Toggle: a switch whose knob stretches as it slides.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { C, F, LIFT } from '@/features/lineup/theme'
import { BOUNCE, buzz, shake, SPRING } from './motion'

type IconName = React.ComponentProps<typeof Ionicons>['name']

const APressable = Animated.createAnimatedComponent(Pressable)

/** A card or row that sinks a little when pressed. */
export function Tappable({ onPress, children, style, label }: { onPress: () => void; children: ReactNode; style?: StyleProp<ViewStyle>; label?: string }) {
  const p = useSharedValue(0)
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: 1 - p.value * 0.02 }] }))
  return (
    <APressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPressIn={() => (p.value = withSpring(1, SPRING))}
      onPressOut={() => (p.value = withSpring(0, SPRING))}
      onPress={() => {
        buzz()
        onPress()
      }}
      style={[style, anim]}
    >
      {children}
    </APressable>
  )
}

/** Runs a job and tracks busy / done / error, with the matching animations. */
function useJob(onPress: () => unknown | Promise<unknown>) {
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)
  const press = useSharedValue(0)
  const x = useSharedValue(0)
  const check = useSharedValue(0)
  const ring = useSharedValue(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const run = async () => {
    if (phase === 'busy') return
    buzz()
    setError(null)
    setPhase('busy')
    try {
      await onPress()
      setPhase('done')
      buzz('done')
      check.value = 0
      check.value = withSpring(1, BOUNCE)
      ring.value = 0
      ring.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) })
      timer.current = setTimeout(() => setPhase('idle'), 1800)
    } catch (e) {
      setPhase('idle')
      buzz('error')
      x.value = shake()
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const body = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: 1 - press.value * 0.06 }] }))
  const checkStyle = useAnimatedStyle(() => ({ transform: [{ scale: check.value }] }))
  const ringStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ring.value, [0, 1], [0.5, 0]),
    transform: [{ scale: interpolate(ring.value, [0, 1], [1, 1.35]) }],
  }))
  const pressIn = () => press.set(withSpring(1, SPRING))
  const pressOut = () => press.set(withSpring(0, SPRING))
  return { phase, error, run, body, checkStyle, ringStyle, pressIn, pressOut }
}

/** Round white button with one icon. With onPress returning a promise, shows spinner then check. */
export function IconButton({
  icon,
  label,
  onPress,
  size = 48,
  job,
}: {
  icon: IconName
  label: string
  onPress: () => unknown | Promise<unknown>
  size?: number
  /** Show spinner and check while onPress runs. Off for plain buttons like Back. */
  job?: boolean
}) {
  const j = useJob(onPress)
  return (
    <View>
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: C.gain }, j.ringStyle]}
      />
      <APressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: j.phase === 'busy' }}
        onPressIn={j.pressIn}
        onPressOut={j.pressOut}
        onPress={
          job
            ? j.run
            : () => {
                buzz()
                onPress()
              }
        }
        style={[
          { width: size, height: size, borderRadius: size / 2, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(14,20,34,0.05)' },
          LIFT,
          j.body,
        ]}
      >
        {j.phase === 'busy' ? (
          <ActivityIndicator color={C.ink} size="small" />
        ) : j.phase === 'done' ? (
          <Animated.View style={j.checkStyle}>
            <Ionicons name="checkmark" size={22} color={C.gain} />
          </Animated.View>
        ) : (
          <Ionicons name={icon} size={21} color={C.ink} />
        )}
      </APressable>
    </View>
  )
}

type Look = 'ink' | 'white'

/** A pill that runs a job. Spinner, then a pulsing check; shakes and explains on error. */
export function ActionButton({
  label,
  doneLabel,
  onPress,
  look = 'ink',
  icon,
}: {
  label: string
  doneLabel?: string
  onPress: () => unknown | Promise<unknown>
  look?: Look
  icon?: IconName
}) {
  const j = useJob(onPress)
  const ink = look === 'ink'
  const fg = ink ? '#FFFFFF' : C.ink
  return (
    <View>
      <View>
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: 56, borderRadius: 28, borderWidth: 2, borderColor: C.gain }, j.ringStyle]}
        />
        <APressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ busy: j.phase === 'busy' }}
          onPressIn={j.pressIn}
          onPressOut={j.pressOut}
          onPress={j.run}
          style={[
            {
              height: 56,
              borderRadius: 28,
              paddingHorizontal: 24,
              backgroundColor: ink ? C.ink : C.card,
              borderWidth: ink ? 0 : 1,
              borderColor: 'rgba(14,20,34,0.08)',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            },
            ink ? { shadowColor: C.ink, shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 } : null,
            j.body,
          ]}
        >
          {j.phase === 'busy' ? (
            <ActivityIndicator color={fg} />
          ) : j.phase === 'done' ? (
            <Animated.View style={[{ flexDirection: 'row', alignItems: 'center' }, j.checkStyle]}>
              <Ionicons name="checkmark-circle" size={20} color={ink ? '#7BE0B5' : C.gain} />
              <Text style={{ fontFamily: F.medium, fontSize: 16, color: fg, marginLeft: 8, letterSpacing: -0.2 }}>{doneLabel ?? 'Done'}</Text>
            </Animated.View>
          ) : (
            <>
              {icon && <Ionicons name={icon} size={19} color={fg} style={{ marginRight: 8 }} />}
              <Text style={{ fontFamily: F.medium, fontSize: 16, color: fg, letterSpacing: -0.2 }}>{label}</Text>
            </>
          )}
        </APressable>
      </View>
      {j.error && <Text style={{ fontFamily: F.regular, fontSize: 13, color: C.loss, marginTop: 8 }}>{j.error}</Text>}
    </View>
  )
}

/**
 * For actions you can't undo. Hold for 1.2 s: a soft red fill sweeps across.
 * Let go early and it springs back. When full: buzz, check, done.
 * With a disabledReason, a tap shakes it and shows the reason.
 */
export function HoldButton({ label, doneLabel, onConfirm, disabledReason }: { label: string; doneLabel: string; onConfirm: () => void; disabledReason?: string | null }) {
  const fill = useSharedValue(0)
  const x = useSharedValue(0)
  const [done, setDone] = useState(false)
  const [why, setWhy] = useState(false)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => {
      setDone(false)
      fill.value = withTiming(0, { duration: 300 })
    }, 1600)
    return () => clearTimeout(t)
  }, [done, fill])

  const finish = () => {
    buzz('done')
    setDone(true)
    onConfirm()
  }

  const fillStyle = useAnimatedStyle(() => ({ width: fill.value * width }))
  const body = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: 1 - Math.min(fill.value, 0.3) * 0.08 }] }))

  const disabled = !!disabledReason
  const fg = disabled ? C.mute : C.loss
  return (
    <View>
      <APressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={disabled ? disabledReason : 'Press and hold to confirm'}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={() => {
          if (!disabled) return
          buzz('error')
          x.set(shake())
          setWhy(true)
        }}
        onPressIn={() => {
          if (disabled || done) return
          buzz()
          fill.set(
            withTiming(1, { duration: 1200, easing: Easing.linear }, (finished) => {
              if (finished) scheduleOnRN(finish)
            }),
          )
        }}
        onPressOut={() => {
          if (disabled || done) return
          if (fill.get() < 1) fill.set(withSpring(0, SPRING))
        }}
        style={[
          { height: 56, borderRadius: 28, backgroundColor: C.card, borderWidth: 1, borderColor: 'rgba(14,20,34,0.06)', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
          body,
        ]}
      >
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: C.lossSoft }, fillStyle]} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name={done ? 'checkmark-circle' : disabled ? 'lock-closed-outline' : 'trash-outline'} size={18} color={fg} />
          <Text style={{ fontFamily: F.medium, fontSize: 16, color: fg, marginLeft: 8, letterSpacing: -0.2 }}>{done ? doneLabel : label}</Text>
        </View>
      </APressable>
      {disabled && why && <Text style={{ fontFamily: F.regular, fontSize: 13, color: C.mute, marginTop: 8, textAlign: 'center' }}>{disabledReason}</Text>}
    </View>
  )
}

/** A switch whose knob stretches while it slides, then settles with a bounce. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (on: boolean) => void; label: string }) {
  const on = useSharedValue(value ? 1 : 0)
  const squash = useSharedValue(0)
  const first = useRef(true)

  useEffect(() => {
    on.value = withSpring(value ? 1 : 0, BOUNCE)
    if (first.current) {
      first.current = false
      return
    }
    squash.value = withSequence(withTiming(1, { duration: 90 }), withSpring(0, BOUNCE))
  }, [value, on, squash])

  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(on.value, [0, 1], ['#E4E7EC', C.accent]) }))
  const knob = useAnimatedStyle(() => ({
    width: 26 + squash.value * 8,
    transform: [{ translateX: on.value * 20 - squash.value * on.value * 8 }],
  }))

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={10}
      onPress={() => {
        buzz()
        onChange(!value)
      }}
    >
      <Animated.View style={[{ width: 52, height: 32, borderRadius: 16, padding: 3 }, track]}>
        <Animated.View
          style={[
            { height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
            knob,
          ]}
        />
      </Animated.View>
    </Pressable>
  )
}
