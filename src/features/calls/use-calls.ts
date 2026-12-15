// Live list of calls and their grades, for the screens.
// Counting and grading happen in first-calls.ts and grade.ts; this file only
// fetches prices (coingecko.ts) and remembers finished grades on the phone.
import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import { createMMKV } from 'react-native-mmkv'

import { fetchCandles, fetchCoinOrPool, type Coin } from '../coingecko/coingecko'
import { useMessages } from './call-store'
import { firstCalls, type Call } from './first-calls'
import { useIgnoredGroups } from './group-settings'
import { DAY, gradeCall, groupRecord, HOUR, type Grade, type GroupRecord } from './grade'
import { runupBefore, runupRecord, type Runup, type RunupRecord } from './runup'

const storage = createMMKV({ id: 'stoolie-grades' })

export type GradedCall = Call & { grade: Grade | null; coin: Coin | null; runup: Runup | null; error: string | null; loading: boolean }

// runup is missing on grades saved before the run-up check existed.
type Saved = { grade: Grade; coin: Coin | null; runup?: Runup | null; final: boolean; at: number }

function gradeKey(call: Call): string {
  return `${call.id}|${call.callTime}`
}

function isFinal(g: Grade): boolean {
  return Object.values(g.results).every((r) => r.kind !== 'pending')
}

async function gradeOne(call: Call): Promise<Saved> {
  const raw = storage.getString(gradeKey(call))
  if (raw) {
    const saved = JSON.parse(raw) as Saved
    if (saved.final && saved.runup !== undefined) return saved
    if (saved.final) {
      // Finished grade from before the run-up check: fetch only the hour before the call.
      const token = saved.coin?.address ?? call.address
      const before = await fetchCandles(token, 'minute', call.callTime + 60_000, 100)
      const done: Saved = { ...saved, runup: runupBefore(before, call.callTime) }
      storage.set(gradeKey(call), JSON.stringify(done))
      return done
    }
  }
  const now = Date.now()
  // Resolve pool links to their coin first, then price the coin.
  const coin = await fetchCoinOrPool(call.address)
  const token = coin?.address ?? call.address
  const [minute, hour] = await Promise.all([
    fetchCandles(token, 'minute', Math.min(now, call.callTime + HOUR + 2 * 60_000), 1000),
    call.callTime + DAY <= now ? fetchCandles(token, 'hour', Math.min(now, call.callTime + 7 * DAY + 2 * HOUR), 200) : Promise.resolve([]),
  ])
  const grade = gradeCall({ callTime: call.callTime, caughtAt: call.caughtAt, minute, hour, now })
  const saved: Saved = { grade, coin, runup: runupBefore(minute, call.callTime), final: isFinal(grade), at: now }
  storage.set(gradeKey(call), JSON.stringify(saved))
  return saved
}

/** Every call from chats the user counts as call groups, first posts only, newest first. Updates live. */
export function useCalls(): Call[] {
  const all = useAllCalls()
  const ignored = useIgnoredGroups()
  return useMemo(() => all.filter((c) => !ignored.has(c.group)), [all, ignored])
}

/** Every call from every chat, including switched-off ones. For the Inbox chat list. */
export function useAllCalls(): Call[] {
  const messages = useMessages()
  return useMemo(() => firstCalls(messages), [messages])
}

export function useGradedCalls(calls: Call[]): GradedCall[] {
  const results = useQueries({
    queries: calls.map((call) => ({
      queryKey: ['grade', gradeKey(call)],
      queryFn: () => gradeOne(call),
      staleTime: 10 * 60_000,
      retry: 3,
      retryDelay: (attempt: number) => Math.min(30_000, 2_000 * 2 ** attempt),
      // A phone's network can be slow to wake up. Failed checks try again every minute.
      refetchInterval: (q: { state: { status: string } }) => (q.state.status === 'error' ? 60_000 : false),
    })),
  })
  return calls.map((call, i) => {
    const q = results[i]
    return {
      ...call,
      grade: q?.data?.grade ?? null,
      coin: q?.data?.coin ?? null,
      runup: q?.data?.runup ?? null,
      error: q?.error ? String((q.error as Error).message) : null,
      loading: !!q?.isLoading,
    }
  })
}

export type Group = {
  key: string
  name: string
  app: string
  calls: GradedCall[]
  record: GroupRecord
  runups: RunupRecord
  lastCallAt: number
}

export function groupCalls(calls: GradedCall[]): Group[] {
  const by = new Map<string, GradedCall[]>()
  for (const c of calls) by.set(c.group, [...(by.get(c.group) ?? []), c])
  return [...by.entries()]
    .map(([key, list]) => ({
      key,
      name: list[0].groupName,
      app: list[0].app,
      calls: list,
      record: groupRecord(list.flatMap((c) => (c.grade ? [c.grade] : []))),
      runups: runupRecord(
        list.map((c) => ({ runup: c.runup, after24h: c.grade?.results.h24.kind === 'done' ? c.grade.results.h24.change : null })),
      ),
      lastCallAt: Math.max(...list.map((c) => c.callTime)),
    }))
    .sort((a, b) => b.lastCallAt - a.lastCallAt)
}
