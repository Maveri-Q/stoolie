import { Stack } from 'expo-router/stack'

import { C } from '@/features/lineup/theme'

export default function LineupLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="group/[key]" />
    </Stack>
  )
}
