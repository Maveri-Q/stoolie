// Share to Stoolie: when another app shares text to Stoolie, open the Add a call screen with it.
import { useRouter } from 'expo-router'
import { useEffect } from 'react'

import Catcher from '../../../modules/notification-catcher'

export function useShareListener() {
  const router = useRouter()
  useEffect(() => {
    // Shared while Stoolie was closed: the text is waiting on the launch intent.
    const first = Catcher.takeSharedText()
    if (first) setTimeout(() => router.navigate({ pathname: '/calls/add', params: { text: first } }), 300)
    // Shared while Stoolie was open.
    const sub = Catcher.addListener('onShared', ({ text }) => {
      Catcher.takeSharedText()
      router.navigate({ pathname: '/calls/add', params: { text } })
    })
    return () => sub.remove()
  }, [router])
}
