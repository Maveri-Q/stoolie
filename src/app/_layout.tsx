import '../global.css'

import { Geist_200ExtraLight, Geist_300Light, Geist_400Regular, Geist_500Medium, Geist_600SemiBold } from '@expo-google-fonts/geist'
import { useFonts } from 'expo-font'
import { Tabs } from 'expo-router/js-tabs'

import { useShareListener } from '@/features/calls/use-share-listener'
import { AppProviders } from '@/features/core/data-access/app-providers'
import { Welcome } from '@/features/onboarding/welcome'
import { C } from '@/features/lineup/theme'
import { FloatingTabBar } from '@/features/ui/tab-bar'

export default function Layout() {
  const [fontsLoaded] = useFonts({ Geist_200ExtraLight, Geist_300Light, Geist_400Regular, Geist_500Medium, Geist_600SemiBold })
  if (!fontsLoaded) return null
  return (
    <AppProviders>
      <AppTabs />
    </AppProviders>
  )
}

function AppTabs() {
  useShareListener()
  return (
    <>
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg }, tabBarHideOnKeyboard: true }}
    >
      <Tabs.Screen name="(lineup)" options={{ title: 'Groups' }} />
      <Tabs.Screen name="calls" options={{ title: 'Inbox' }} />
      <Tabs.Screen name="wallet" options={{ title: 'Wallet' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      {/* The template's wallet test screens. Hidden from the tab bar, kept for testing. */}
      <Tabs.Screen name="tools" options={{ href: null, title: 'Tools' }} />
    </Tabs>
    <Welcome />
    </>
  )
}
