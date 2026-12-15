// Keeps every caught coin message on the phone for good.
// The notification reader only holds its newest 300 messages, so we copy them
// here as they arrive. Message text never leaves the phone.
import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { createMMKV } from 'react-native-mmkv'

import Catcher, { type CaughtMessage } from '../../../modules/notification-catcher'

const storage = createMMKV({ id: 'stoolie-messages' })
const KEY = 'messages'

let messages: CaughtMessage[] = load()
const listeners = new Set<() => void>()

function load(): CaughtMessage[] {
  try {
    return JSON.parse(storage.getString(KEY) ?? '[]') as CaughtMessage[]
  } catch {
    return []
  }
}

const known = new Set(messages.map((m) => m.key))

function merge(incoming: CaughtMessage[]) {
  const fresh = incoming.filter((m) => !known.has(m.key))
  if (fresh.length === 0) return
  fresh.forEach((m) => known.add(m.key))
  messages = [...messages, ...fresh]
  storage.set(KEY, JSON.stringify(messages))
  listeners.forEach((l) => l())
}

// A busy group can send many notifications in a burst. Collect them and update
// the screens once, instead of saving and redrawing for every single message.
const BATCH_MS = 500
let pending: CaughtMessage[] = []
let flushTimer: ReturnType<typeof setTimeout> | null = null

function queue(m: CaughtMessage) {
  pending.push(m)
  if (flushTimer) return
  flushTimer = setTimeout(() => {
    flushTimer = null
    const batch = pending
    pending = []
    merge(batch)
  }, BATCH_MS)
}

let started = false
function start() {
  if (started) return
  started = true
  merge(Catcher.getCaught())
  Catcher.addListener('onCaught', queue)

  // Safety net, in case a live event is ever lost: while the app is open, ask the
  // reader every 2 s whether it caught anything new (one number), and re-read the
  // list when the user comes back to the app.
  let seen = Catcher.caughtVersion()
  const check = () => {
    const v = Catcher.caughtVersion()
    if (v === seen) return
    seen = v
    merge(Catcher.getCaught())
  }
  setInterval(() => AppState.currentState === 'active' && check(), 2000)
  AppState.addEventListener('change', (s) => {
    if (s !== 'active') return
    // Phones that freeze apps can cut the reader off while Stoolie is in the background.
    Catcher.reconnect()
    merge(Catcher.getCaught())
  })
}

/** Adds a message the user shared or pasted in. */
export function addMessage(m: CaughtMessage) {
  merge([m])
}

export function addMessages(list: CaughtMessage[]) {
  merge(list)
}

/** Removes the messages that match, for good (used to remove the example group). */
export function removeMessages(match: (m: CaughtMessage) => boolean) {
  const kept = messages.filter((m) => !match(m))
  if (kept.length === messages.length) return
  messages.filter(match).forEach((m) => known.delete(m.key))
  messages = kept
  storage.set(KEY, JSON.stringify(messages))
  listeners.forEach((l) => l())
}

export function refreshMessages() {
  merge(Catcher.getCaught())
}

export function clearMessages() {
  messages = []
  known.clear()
  storage.remove(KEY)
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  start()
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Every caught coin message, kept on this phone. Same list for every screen. */
export function useMessages(): CaughtMessage[] {
  return useSyncExternalStore(subscribe, () => messages)
}
