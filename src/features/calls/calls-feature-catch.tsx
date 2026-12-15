// Catch: turn on notification reading, pick which chat apps to watch,
// and see every coin message Stoolie caught. Message text stays on this phone.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppState, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useRouter } from 'expo-router'

import Catcher, { appName, CHAT_APPS } from '../../../modules/notification-catcher'
import { C, CARD, F, T, timeAgo } from '../lineup/theme'
import { ActionButton, HoldButton, Toggle } from '../ui/buttons'
import { Glow } from '../ui/glow'
import { TAB_SPACE, useTabBarScroll } from '../ui/tab-bar-state'
import { clearMessages, useMessages } from './call-store'
import { callTiming, formatDelay } from './calls'
import { detectCoins } from './detect'
import { setIgnored, useIgnoredGroups } from './group-settings'
import { useAllCalls } from './use-calls'
import { turnOffAlerts, turnOnAlerts, useAlertsOn } from '../alerts/alerts'

export function CallsFeatureCatch() {
  const insets = useSafeAreaInsets()
  const onScroll = useTabBarScroll()
  const router = useRouter()
  const [hasAccess, setHasAccess] = useState(() => Catcher.hasAccess())
  const [watched, setWatched] = useState<string[]>(() => Catcher.getWatchedApps())
  const [alertsOn, setAlertsOn] = useAlertsOn()
  const [alertsDenied, setAlertsDenied] = useState(false)
  const watching = hasAccess && watched.length > 0
  const all = useMessages()
  const caught = useMemo(() => all.slice().sort((a, b) => b.caughtAt - a.caughtAt), [all])
  const allCalls = useAllCalls()
  const ignored = useIgnoredGroups()
  const chats = useMemo(() => {
    const m = new Map<string, { key: string; name: string; app: string; calls: number }>()
    for (const c of allCalls) {
      const g = m.get(c.group) ?? { key: c.group, name: c.groupName, app: c.app, calls: 0 }
      g.calls++
      m.set(c.group, g)
    }
    return [...m.values()].sort((a, b) => b.calls - a.calls)
  }, [allCalls])

  const refresh = useCallback(() => {
    setHasAccess(Catcher.hasAccess())
    setWatched(Catcher.getWatchedApps())
  }, [])

  useEffect(() => {
    // Re-check when the user comes back from system settings.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh())
    return () => sub.remove()
  }, [refresh])

  const toggleApp = (id: string, on: boolean) => {
    const next = on ? [...watched, id] : watched.filter((a) => a !== id)
    Catcher.setWatchedApps(next)
    setWatched(next)
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Glow />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: TAB_SPACE, paddingHorizontal: 16, gap: 14 }}
      >
        <View style={{ paddingHorizontal: 4, marginBottom: 4 }}>
          <Text style={{ fontFamily: F.medium, fontSize: 30, lineHeight: 36, color: C.ink, letterSpacing: -0.9 }}>Inbox</Text>
          <Text style={T.body}>Stoolie spots coin calls in notifications from the chat apps you pick. Your messages stay on this phone.</Text>
        </View>

        {/* Status: one glance says whether catching works. */}
        <View style={[CARD, { padding: 22 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: watching ? C.gainSoft : C.warnSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={watching ? 'radio-outline' : 'notifications-off-outline'} size={20} color={watching ? C.gain : C.warn} />
            </View>
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={T.h2}>{watching ? 'Watching is on' : hasAccess ? 'Pick an app to watch' : 'Watching is off'}</Text>
              <Text style={T.small}>
                {!hasAccess ? "Stoolie can't see any notifications yet. Give it access to start." : watched.length === 0 ? 'Access is on. Switch on at least one chat app below.' : `Watching ${watched.length} ${watched.length === 1 ? 'app' : 'apps'}. New calls show up on the Groups tab.`}
              </Text>
            </View>
          </View>
          {!hasAccess && (
            <View style={{ gap: 10, marginTop: 18 }}>
              <ActionButton icon="notifications-outline" label="Allow notification access" doneLabel="Opening settings" onPress={() => Catcher.openAccessSettings()} />
              <ActionButton look="white" icon="information-circle-outline" label="Open app settings" doneLabel="Opening" onPress={() => Catcher.openAppInfo()} />
              <Text style={[T.small, { textAlign: 'center' }]}>Is the switch grey? Tap Open app settings, then the three dots at the top right, then Allow restricted settings. Come back and try again.</Text>
            </View>
          )}
        </View>

        <View style={[CARD, { paddingHorizontal: 22, paddingVertical: 18 }]}>
          <Text style={T.label}>Apps to watch</Text>
          {CHAT_APPS.map((a, i) => (
            <View
              key={a.id}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line }}
            >
              <Text style={T.strong}>{a.name}</Text>
              <Toggle label={`Watch ${a.name}`} value={watched.includes(a.id)} onChange={(on) => toggleApp(a.id, on)} />
            </View>
          ))}
          <Text style={T.small}>Stoolie ignores every other app.</Text>
        </View>

        <View style={[CARD, { paddingHorizontal: 22, paddingVertical: 18 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={T.strong}>Call alerts</Text>
              <Text style={T.small}>When a group posts a coin, Stoolie tells you that group&apos;s record straight away.</Text>
            </View>
            <Toggle
              label="Call alerts"
              value={alertsOn}
              onChange={async (on) => {
                if (!on) {
                  turnOffAlerts()
                  setAlertsOn(false)
                  return
                }
                const ok = await turnOnAlerts()
                setAlertsOn(ok)
                setAlertsDenied(!ok)
              }}
            />
          </View>
          {alertsDenied && (
            <Text style={[T.small, { marginTop: 10, color: C.warn }]}>Android blocked notifications for Stoolie. Allow them in app settings, then try again.</Text>
          )}
          <Text style={[T.small, { marginTop: 10 }]}>Only the coin address and time are sent, to check its price. Your messages stay on this phone.</Text>
        </View>

        <View style={[CARD, { paddingHorizontal: 22, paddingVertical: 18 }]}>
          <Text style={T.label}>Your call groups</Text>
          <Text style={[T.small, { marginTop: 2 }]}>Every chat that posted a coin. Switch off any chat that isn&apos;t a call group, like a family chat. Stoolie then ignores it.</Text>
          {chats.length === 0 && <Text style={[T.body, { marginTop: 12 }]}>Chats show up here once they post a coin.</Text>}
          {chats.map((g, i) => (
            <View
              key={g.key}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line, marginTop: i === 0 ? 8 : 0 }}
            >
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text numberOfLines={1} style={[T.strong, ignored.has(g.key) && { color: C.mute }]}>
                  {g.name}
                </Text>
                <Text style={T.small}>
                  {appName(g.app)}, {g.calls} {g.calls === 1 ? 'call' : 'calls'}{ignored.has(g.key) ? '. Ignored.' : ''}
                </Text>
              </View>
              <Toggle label={`Count ${g.name} as a call group`} value={!ignored.has(g.key)} onChange={(on) => setIgnored(g.key, !on)} />
            </View>
          ))}
        </View>

        <View style={[CARD, { padding: 18, gap: 10 }]}>
          <Text style={T.strong}>Missed a call?</Text>
          <Text style={T.small}>In your chat app, long-press the message, tap Share, then pick Stoolie. Or paste it here.</Text>
          <ActionButton look="white" icon="add" label="Add a call by hand" doneLabel="Opening" onPress={() => router.push('/calls/add')} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 8 }}>
          <Text style={T.h2}>Calls found</Text>
          <Text style={T.small}>
            {caught.length} {caught.length === 1 ? 'message' : 'messages'}
          </Text>
        </View>
        {caught.length === 0 && <Text style={[T.body, { paddingHorizontal: 4 }]}>No calls found yet.</Text>}
        {caught.length > 0 && (
          <View style={[CARD, { paddingHorizontal: 18, paddingVertical: 6 }]}>
            {caught.slice(0, 60).map((c, i) => {
              const d = detectCoins(c.text)
              const t = callTiming(c.messageTime, c.caughtAt)
              const coins = [...d.tickers.map((x) => '$' + x), ...d.addresses.map((a) => `${a.slice(0, 4)}…${a.slice(-4)}`)]
              return (
                <View key={c.key} style={{ paddingVertical: 14, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                    <Text numberOfLines={1} style={[T.strong, { flexShrink: 1, marginRight: 8 }]}>
                      {c.chatName}
                    </Text>
                    <Text style={T.small}>{timeAgo(t.callTime)}</Text>
                  </View>
                  {coins.length > 0 && <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.accent, marginTop: 2 }}>{coins.join('   ')}</Text>}
                  <Text style={[T.small, { marginTop: 2 }]}>
                    {appName(c.app)}
                    {c.sender && c.sender !== c.chatName ? `, from ${c.sender}` : ''}.{' '}
                    {c.shared ? 'You added this. Prices are checked from when you added it.' : t.source === 'sent' ? `Reached you ${formatDelay(t.delayMs)} after it was sent.` : "We don't know when it was sent."}
                    {t.late ? ' We check prices from when it was sent.' : ''}
                  </Text>
                </View>
              )
            })}
          </View>
        )}
        {caught.length > 60 && <Text style={[T.small, { textAlign: 'center' }]}>Showing the newest 60.</Text>}

        <View style={{ marginTop: 6 }}>
          <HoldButton
            label="Hold to delete all found calls"
            doneLabel="Deleted"
            disabledReason={caught.length === 0 ? 'Nothing to delete yet.' : null}
            onConfirm={() => {
              Catcher.clearCaught()
              clearMessages()
            }}
          />
        </View>
      </Animated.ScrollView>
    </View>
  )
}
