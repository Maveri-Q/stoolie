// Call alerts, app side. The alert itself is posted by the native notification reader
// (modules/notification-catcher/.../CallAlerts.kt), so it works with the app closed.
// This file turns alerts on or off, and hands the reader each group's latest record.
import { useEffect, useState } from 'react'
import { PermissionsAndroid, Platform } from 'react-native'

import Catcher, { EXAMPLE_APP } from '../../../modules/notification-catcher'
import type { Group } from '../calls/use-calls'

/** Asks Android for permission to post notifications (Android 13+), then turns alerts on. */
export async function turnOnAlerts(): Promise<boolean> {
  let ok = true
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
    ok = r === PermissionsAndroid.RESULTS.GRANTED
  }
  Catcher.setAlertsOn(ok)
  return ok
}

export function turnOffAlerts() {
  Catcher.setAlertsOn(false)
}

export function useAlertsOn(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => Catcher.alertsOn())
  return [on, setOn]
}

let last = ''

/** Saves each group's record for the reader. Numbers only; no names or message text. */
export function useAlertData(groups: Group[], ignored: ReadonlySet<string>) {
  useEffect(() => {
    const records: Record<string, { m: number | null; n: number; e: boolean }> = {}
    for (const g of groups) {
      if (g.app === EXAMPLE_APP) continue
      records[g.key] = { m: g.record.median24h, n: g.record.graded, e: g.record.early }
    }
    const json = JSON.stringify({ records, ignored: [...ignored] })
    if (json === last) return
    last = json
    Catcher.setAlertData(json)
  }, [groups, ignored])
}
