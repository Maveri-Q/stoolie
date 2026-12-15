// First run: what Stoolie does and what leaves the phone (step "intro"), then a real
// example (the example group opens; this screen hides), then the optional ask to catch
// calls automatically (step "catch"). Notification access is never asked for first.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { useSyncExternalStore } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { createMMKV } from 'react-native-mmkv'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import Catcher from '../../../modules/notification-catcher'
import { C, CARD, F, T } from '../lineup/theme'
import { ActionButton } from '../ui/buttons'
import { Glow } from '../ui/glow'
import { PigeonMark } from '../ui/pigeon-mark'
import { addExample, exampleGroupKey } from './example'

export type Step = 'intro' | 'example' | 'catch' | 'done'

const storage = createMMKV({ id: 'stoolie-onboarding' })
const KEY = 'step'
const listeners = new Set<() => void>()

function getStep(): Step {
  return (storage.getString(KEY) as Step | undefined) ?? 'intro'
}

export function setStep(step: Step) {
  storage.set(KEY, step)
  listeners.forEach((l) => l())
}

export function useStep(): Step {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getStep,
  )
}

/** Covers the app while the first-run steps are showing. */
export function Welcome() {
  const step = useStep()
  if (step === 'intro') return <Intro />
  if (step === 'catch') return <AskCatch />
  return null
}

function Shell({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg, zIndex: 100 }}>
      <Glow />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28, paddingHorizontal: 16, gap: 14 }}>
        {children}
      </ScrollView>
    </View>
  )
}

function Point({ icon, title, body }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; body: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#EEF3FE', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={19} color={C.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={T.strong}>{title}</Text>
        <Text style={T.body}>{body}</Text>
      </View>
    </View>
  )
}

function Intro() {
  const router = useRouter()
  const seeExample = () => {
    addExample()
    setStep('example')
    const key = exampleGroupKey()
    if (key) router.navigate({ pathname: '/group/[key]', params: { key } })
  }
  return (
    <Shell>
      <View style={{ paddingHorizontal: 4, gap: 18 }}>
        <PigeonMark size={56} round={false} />
        <Text style={{ fontFamily: F.medium, fontSize: 32, lineHeight: 38, color: C.ink, letterSpacing: -1 }}>Stoolie grades the coin calls you get.</Text>
        <Text style={T.body}>
          When a group in Telegram, Discord, WhatsApp or X posts a coin, Stoolie checks it with CoinGecko prices. Over time, you see which groups are any good.
        </Text>
      </View>
      <View style={[CARD, { padding: 22, gap: 20 }]}>
        <Point
          icon="phone-portrait-outline"
          title="Your messages stay on this phone."
          body="Stoolie reads only the coin address in a message. It sends that address to CoinGecko to get prices. Nothing else leaves your phone."
        />
        <Point icon="shield-checkmark-outline" title="No clipboard. No money moves." body="Stoolie never reads your clipboard. It never moves money on its own." />
      </View>
      <ActionButton icon="eye-outline" label="See an example" onPress={seeExample} />
      <ActionButton look="white" label="Skip" onPress={() => setStep('catch')} />
    </Shell>
  )
}

function AskCatch() {
  const router = useRouter()
  const turnOn = () => {
    setStep('done')
    router.navigate('/calls')
    Catcher.openAccessSettings()
  }
  return (
    <Shell>
      <View style={{ paddingHorizontal: 4, gap: 12 }}>
        <Text style={{ fontFamily: F.medium, fontSize: 32, lineHeight: 38, color: C.ink, letterSpacing: -1 }}>Catch calls on their own?</Text>
        <Text style={T.body}>Stoolie can watch notifications from the chat apps you pick. You choose the apps. It ignores everything else.</Text>
      </View>
      <View style={[CARD, { padding: 22, gap: 8 }]}>
        <Text style={T.strong}>If the switch is greyed out</Text>
        <Text style={T.body}>Android blocks it for apps installed from a file. Open Settings › Apps › Stoolie, tap ⋮, then Allow restricted settings. Then try again.</Text>
        <View style={{ marginTop: 6 }}>
          <ActionButton look="white" icon="information-circle-outline" label="Open Stoolie in Settings" doneLabel="Opening" onPress={() => Catcher.openAppInfo()} />
        </View>
      </View>
      <ActionButton icon="notifications-outline" label="Turn on" doneLabel="Opening settings" onPress={turnOn} />
      <ActionButton look="white" label="Not now" onPress={() => setStep('done')} />
      <Text style={[T.small, { textAlign: 'center', paddingHorizontal: 12 }]}>You can always share a message to Stoolie instead.</Text>
    </Shell>
  )
}
