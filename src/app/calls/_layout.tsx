import { Stack } from 'expo-router/stack'

import { C } from '@/features/lineup/theme'

export default function CallsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="add" />
    </Stack>
  )
}
