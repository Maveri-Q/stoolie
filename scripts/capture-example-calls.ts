// Developer tool, not part of the app. Builds the "Example" group the app shows on first run.
//
// Reads the notifications Android is holding on a connected test phone (adb), finds coin
// addresses posted by PUBLIC Telegram channels we list below, and saves only:
// channel name, coin address, and the time the message was sent. No message text is saved.
//
// Run (bash), as often as you like; it merges with what it already saved:
//   node scripts/capture-example-calls.ts
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import { findAddresses } from '../src/features/calls/detect.ts'

// Only public channels. Never add a private group here.
const PUBLIC_CHANNELS = ['Bullish Calls - Solana']
const OUT = new URL('../src/features/onboarding/example-calls.json', import.meta.url)
const ADB = process.env.ADB ?? 'C:/Users/admin/AppData/Local/Android/Sdk/platform-tools/adb.exe'

type ExampleCall = { channel: string; address: string; sentAt: number }

const dump = execFileSync(ADB, ['shell', 'dumpsys', 'notification', '--noredact'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

const found: ExampleCall[] = []
for (const record of dump.split(/NotificationRecord\(/).slice(1)) {
  if (!record.includes('pkg=org.telegram.messenger')) continue
  const title = /android\.title=String \(([^)\n]*)\)/.exec(record)?.[1]
  if (!title || !PUBLIC_CHANNELS.includes(title)) continue
  for (const m of record.matchAll(/sender=([^,\n]*), text=([\s\S]*?), time=(\d+)\}\]/g)) {
    if (m[1] !== title) continue // only posts by the channel itself
    if (/UPDATE|From Call/i.test(m[2])) continue // brag posts about an older call, not a call
    for (const address of findAddresses(m[2])) found.push({ channel: title, address, sentAt: Number(m[3]) })
  }
}

const saved: ExampleCall[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : []
// A channel's first post of a coin is the call; later posts are brags.
const byKey = new Map<string, ExampleCall>()
for (const c of [...saved, ...found]) {
  const key = `${c.channel}|${c.address}`
  const old = byKey.get(key)
  if (!old || c.sentAt < old.sentAt) byKey.set(key, c)
}
const all = [...byKey.values()].sort((a, b) => a.sentAt - b.sentAt)
writeFileSync(OUT, JSON.stringify(all, null, 2) + '\n')
console.log(`found ${found.length} now, ${all.length} saved in total`)
