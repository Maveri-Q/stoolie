// The first-run example: real calls from a public Telegram channel, caught on our test
// phone (see scripts/capture-example-calls.ts). Only the channel name, coin address and
// sent time are stored. They are graded live with real CoinGecko prices, like any call,
// and always labelled "Example". The user can remove them in one tap.
import { EXAMPLE_APP, type CaughtMessage } from '../../../modules/notification-catcher'
import { addMessages, removeMessages, useMessages } from '../calls/call-store'
import { groupKey } from '../calls/calls'
import examples from './example-calls.json'

type ExampleCall = { channel: string; address: string; sentAt: number }

export function exampleMessages(list: ExampleCall[] = examples): CaughtMessage[] {
  return list.map((c) => ({
    key: `example:${c.channel}:${c.address}`,
    app: EXAMPLE_APP,
    chatKey: `${EXAMPLE_APP}:${c.channel}`,
    chatName: c.channel,
    isGroup: true,
    sender: null,
    text: c.address,
    messageTime: c.sentAt,
    caughtAt: c.sentAt,
  }))
}

/** The example group's key, for opening its page. */
export function exampleGroupKey(): string | null {
  const first = examples[0]
  return first ? groupKey(EXAMPLE_APP, `${EXAMPLE_APP}:${first.channel}`, first.channel) : null
}

/** The day the example calls were caught, like "13 Dec". */
export function exampleDay(): string {
  const first = examples[0]
  if (!first) return ''
  return new Date(first.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function addExample() {
  addMessages(exampleMessages())
}

export function removeExample() {
  removeMessages((m) => m.app === EXAMPLE_APP)
}

export function useHasExample(): boolean {
  return useMessages().some((m) => m.app === EXAMPLE_APP)
}
