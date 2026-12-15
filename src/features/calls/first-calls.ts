// Turns caught chat messages into calls. Pure code, tested in first-calls.test.ts.
//
// Rules:
// - A call is the first time a group posts a coin's address. Later posts of the
//   same coin in the same group are brags or reminders, not new calls.
// - A message with more than MAX_COINS addresses is a list, not a call.
// - Messages with only a $TICKER and no address are not graded: tickers are
//   shared by many coins, and we never guess which one was meant.
import { callTiming, groupKey } from './calls.ts'
import { detectCoins } from './detect.ts'

export const MAX_COINS = 3

/** The fields of a caught message that this module reads. */
export type CaughtLike = {
  key: string
  app: string
  chatKey: string
  chatName: string
  sender: string | null
  text: string
  messageTime: number
  caughtAt: number
}

export type Call = {
  /** Stable ID: group + coin. */
  id: string
  group: string
  groupName: string
  app: string
  address: string
  tickers: string[]
  sender: string | null
  callTime: number
  caughtAt: number
  late: boolean
  /** How many later posts of this coin the group made. */
  reposts: number
}

export function firstCalls(messages: CaughtLike[]): Call[] {
  const sorted = [...messages].sort((a, b) => callTiming(a.messageTime, a.caughtAt).callTime - callTiming(b.messageTime, b.caughtAt).callTime)
  const calls = new Map<string, Call>()
  for (const m of sorted) {
    const { addresses, tickers } = detectCoins(m.text)
    if (addresses.length === 0 || addresses.length > MAX_COINS) continue
    const group = groupKey(m.app, m.chatKey, m.chatName)
    const timing = callTiming(m.messageTime, m.caughtAt)
    for (const address of addresses) {
      const id = `${group}|${address}`
      const seen = calls.get(id)
      if (seen) {
        seen.reposts += 1
        continue
      }
      calls.set(id, {
        id,
        group,
        groupName: m.chatName,
        app: m.app,
        address,
        tickers,
        sender: m.sender,
        callTime: timing.callTime,
        caughtAt: m.caughtAt,
        late: timing.late,
        reposts: 0,
      })
    }
  }
  return [...calls.values()].sort((a, b) => b.callTime - a.callTime)
}
