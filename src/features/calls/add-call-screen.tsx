// Add a call by hand: opened by Share to Stoolie from any app, or from the Inbox
// to paste a message. The text stays on this phone. Stoolie never reads the clipboard;
// the user pastes into the box themselves.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { appName, EXAMPLE_APP, SHARED_APP } from '../../../modules/notification-catcher'
import { C, CARD, F, T } from '../lineup/theme'
import { ActionButton, IconButton, Tappable } from '../ui/buttons'
import { Glow } from '../ui/glow'
import { TAB_SPACE } from '../ui/tab-bar-state'
import { addMessage, useMessages } from './call-store'
import { groupKey } from './calls'
import { detectCoins } from './detect'
import { useCalls } from './use-calls'

const NEW = '__new__'

export function AddCallScreen() {
  const params = useLocalSearchParams<{ text?: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const messages = useMessages()
  const calls = useCalls()
  const [text, setText] = useState(params.text ?? '')
  const [pick, setPick] = useState<string | null>(null)
  const [newName, setNewName] = useState('')

  // A new share while this screen is open replaces the text.
  const [shared, setShared] = useState(params.text)
  if (params.text && params.text !== shared) {
    setShared(params.text)
    setText(params.text)
  }

  const found = detectCoins(text)
  const coins = [...found.tickers.map((x) => '$' + x), ...found.addresses.map((a) => `${a.slice(0, 4)}…${a.slice(-4)}`)]

  // Your call groups (chats that posted a coin and are switched on), so a shared call joins the right record.
  // The example group is left out: it holds calls from our test phone, not the user's own chats.
  const groups = useMemo(() => {
    const counted = new Map<string, number>()
    for (const c of calls) counted.set(c.group, (counted.get(c.group) ?? 0) + 1)
    const m = new Map<string, { key: string; app: string; chatKey: string; chatName: string; n: number }>()
    for (const msg of messages) {
      const key = groupKey(msg.app, msg.chatKey, msg.chatName)
      if (msg.app === EXAMPLE_APP || !counted.has(key) || m.has(key)) continue
      m.set(key, { key, app: msg.app, chatKey: msg.chatKey, chatName: msg.chatName, n: counted.get(key) ?? 0 })
    }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 12)
  }, [messages, calls])

  const add = async () => {
    if (found.addresses.length === 0) {
      throw new Error(found.tickers.length ? 'Only a $TICKER here. Stoolie needs the coin address or a coin link.' : 'No coin address or coin link found.')
    }
    let app: string, chatKey: string, chatName: string
    if (pick === NEW) {
      const name = newName.trim()
      if (!name) throw new Error('Type the group name.')
      app = SHARED_APP
      chatKey = `${SHARED_APP}:${name.toLowerCase()}`
      chatName = name
    } else {
      const g = groups.find((x) => x.key === pick)
      if (!g) throw new Error('Pick the group that sent it.')
      ;({ app, chatKey, chatName } = g)
    }
    const now = Date.now()
    addMessage({ key: `shared:${now}`, app, chatKey, chatName, isGroup: true, sender: null, text, messageTime: now, caughtAt: now, shared: true })
    const key = groupKey(app, chatKey, chatName)
    setTimeout(() => router.navigate({ pathname: '/group/[key]', params: { key } }), 600)
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Glow />
      <Animated.ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE, paddingHorizontal: 16, gap: 14 }}
      >
        <View style={{ paddingHorizontal: 4 }}>
          <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/calls'))} size={44} />
        </View>
        <View style={{ paddingHorizontal: 4 }}>
          <Text style={{ fontFamily: F.medium, fontSize: 30, lineHeight: 36, color: C.ink, letterSpacing: -0.9 }}>Add a call</Text>
          <Text style={T.body}>Share or paste a message with a coin. The message stays on this phone.</Text>
        </View>

        <View style={[CARD, { padding: 18 }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder="Paste a message with a coin address or link"
            placeholderTextColor={C.faint}
            style={{ fontFamily: F.regular, fontSize: 15, lineHeight: 21, color: C.ink, minHeight: 96, maxHeight: 200, textAlignVertical: 'top' }}
          />
          <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />
          {coins.length > 0 ? (
            <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.accent }}>Found {coins.join('   ')}</Text>
          ) : (
            <Text style={T.small}>{text.trim() ? 'No coin address or coin link found yet.' : 'Coins show up here as you paste.'}</Text>
          )}
        </View>

        <View style={[CARD, { paddingHorizontal: 22, paddingVertical: 18 }]}>
          <Text style={T.label}>Which group sent it?</Text>
          {groups.map((g, i) => (
            <Choice key={g.key} on={pick === g.key} first={i === 0} title={g.chatName} sub={appName(g.app)} onPress={() => setPick(g.key)} />
          ))}
          <Choice on={pick === NEW} first={groups.length === 0} title="A group not on this list" sub="Type its name" onPress={() => setPick(NEW)} />
          {pick === NEW && (
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Group name"
              placeholderTextColor={C.faint}
              autoFocus
              style={{ fontFamily: F.regular, fontSize: 15, color: C.ink, backgroundColor: '#F6F7FA', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginTop: 4 }}
            />
          )}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 6 }}>
          <Ionicons name="time-outline" size={15} color={C.mute} style={{ marginTop: 2 }} />
          <Text style={[T.small, { marginLeft: 8, flex: 1 }]}>
            Stoolie checks prices from the moment you add it. Add calls as soon as you see them, or the result will be off.
          </Text>
        </View>

        <ActionButton icon="add" label="Add call" doneLabel="Added" onPress={add} />
      </Animated.ScrollView>
    </View>
  )
}

function Choice({ on, first, title, sub, onPress }: { on: boolean; first: boolean; title: string; sub: string; onPress: () => void }) {
  return (
    <Tappable
      label={title}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderTopWidth: first ? 0 : 1, borderTopColor: C.line, marginTop: first ? 6 : 0 }}
    >
      <View style={{ flex: 1, marginRight: 12 }}>
        <Text numberOfLines={1} style={T.strong}>
          {title}
        </Text>
        <Text style={T.small}>{sub}</Text>
      </View>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 7 : 1.5, borderColor: on ? C.accent : C.faint, backgroundColor: C.card }} />
    </Tappable>
  )
}
