// Which chats count as call groups. Every chat that posts a coin counts until the
// user switches it off, so a coin mentioned in a family or work chat can be ignored.
// Kept on the phone only.
import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

const storage = createMMKV({ id: 'stoolie-groups' })
const KEY = 'ignored'
const listeners = new Set<() => void>()

function load(): string[] {
  try {
    return JSON.parse(storage.getString(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

let ignored: ReadonlySet<string> = new Set(load())

export function setIgnored(group: string, ignore: boolean) {
  const next = new Set(ignored)
  if (ignore) next.add(group)
  else next.delete(group)
  ignored = next
  storage.set(KEY, JSON.stringify([...next]))
  listeners.forEach((l) => l())
}

/** Group keys the user switched off. */
export function useIgnoredGroups(): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => ignored,
  )
}
