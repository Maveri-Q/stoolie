// The floating tab bar: a white bar that hovers over the page.
// The open tab turns solid ink; the others stay light. Icons crossfade from
// outline to solid with a small spring. Scroll down and the bar sinks and narrows.
import Ionicons from '@expo/vector-icons/Ionicons'
import type { Tabs } from 'expo-router/js-tabs'
import { useEffect } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'

import { C, F } from '@/features/lineup/theme'
import { buzz, SPRING } from './motion'
import { tabCompact } from './tab-bar-state'

export type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0]

type IconName = React.ComponentProps<typeof Ionicons>['name']

const TABS: Record<string, { label: string; on: IconName; off: IconName }> = {
  '(lineup)': { label: 'Groups', on: 'people', off: 'people-outline' },
  calls: { label: 'Inbox', on: 'notifications', off: 'notifications-outline' },
  wallet: { label: 'Wallet', on: 'wallet', off: 'wallet-outline' },
  settings: { label: 'Settings', on: 'settings', off: 'settings-outline' },
}

export function FloatingTabBar({ state, navigateToTab, emitter, insets }: BottomTabBarProps) {
  const routes = state.routes.filter((r) => TABS[r.name])
  const active = state.routes[state.index]?.key

  const bar = useAnimatedStyle(() => ({
    left: 16 + tabCompact.value * 40,
    right: 16 + tabCompact.value * 40,
    transform: [{ translateY: tabCompact.value * 8 }],
  }))
  const labels = useAnimatedStyle(() => ({ height: interpolate(tabCompact.value, [0, 1], [74, 58]) }))

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          bottom: insets.bottom + 8,
          borderRadius: 34,
          backgroundColor: 'rgba(255,255,255,0.96)',
          borderWidth: 1,
          borderColor: 'rgba(14,20,34,0.05)',
          shadowColor: '#1A2340',
          shadowOpacity: 0.14,
          shadowRadius: 28,
          shadowOffset: { width: 0, height: 12 },
          elevation: 12,
        },
        bar,
      ]}
    >
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }, labels]}>
        {routes.map((route) => {
          const focused = route.key === active
          return (
            <TabItem
              key={route.key}
              focused={focused}
              tab={TABS[route.name]}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
                if (!focused && !event.defaultPrevented) {
                  buzz()
                  navigateToTab(route.key)
                }
              }}
            />
          )
        })}
      </Animated.View>
    </Animated.View>
  )
}

function TabItem({ focused, tab, onPress }: { focused: boolean; tab: (typeof TABS)[string]; onPress: () => void }) {
  const on = useSharedValue(focused ? 1 : 0)
  const press = useSharedValue(0)

  useEffect(() => {
    on.value = withSpring(focused ? 1 : 0, SPRING)
  }, [focused, on])

  const wrap = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.1 }] }))
  const solid = useAnimatedStyle(() => ({
    opacity: on.value,
    transform: [{ scale: interpolate(on.value, [0, 1], [0.6, 1]) }],
  }))
  const outline = useAnimatedStyle(() => ({ opacity: 1 - on.value, transform: [{ scale: interpolate(on.value, [0, 1], [1, 1.3]) }] }))
  const label = useAnimatedStyle(() => ({
    color: interpolateColor(on.value, [0, 1], [C.mute, C.ink]),
    opacity: 1 - tabCompact.value,
    height: interpolate(tabCompact.value, [0, 1], [16, 0]),
  }))

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (press.value = withSpring(1, SPRING))}
      onPressOut={() => (press.value = withSpring(0, SPRING))}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={tab.label}
      style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={[{ alignItems: 'center' }, wrap]}>
        <View style={{ width: 26, height: 26 }}>
          <Animated.View style={[{ position: 'absolute' }, outline]}>
            <Ionicons name={tab.off} size={26} color={C.faint} />
          </Animated.View>
          <Animated.View style={[{ position: 'absolute' }, solid]}>
            <Ionicons name={tab.on} size={26} color={C.ink} />
          </Animated.View>
        </View>
        <Animated.Text numberOfLines={1} style={[{ fontFamily: F.medium, fontSize: 12, lineHeight: 16, marginTop: 5, letterSpacing: -0.1 }, label]}>
          {tab.label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  )
}
