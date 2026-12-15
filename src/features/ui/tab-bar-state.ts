// Shared state for the floating tab bar. Scrolling down tucks it in, scrolling up brings it back.
import { makeMutable, useAnimatedScrollHandler, useSharedValue, withTiming } from 'react-native-reanimated'

/** Room to leave under scrolling content so the floating bar never covers it. */
export const TAB_SPACE = 120

/** 0 = full bar, 1 = tucked in. */
export const tabCompact = makeMutable(0)

/** Scroll handler for Animated.ScrollView: tucks the tab bar on the way down. */
export function useTabBarScroll() {
  const last = useSharedValue(0)
  const target = useSharedValue(0)
  return useAnimatedScrollHandler((e) => {
    const y = e.contentOffset.y
    const dy = y - last.value
    last.value = y
    let next = target.value
    if (y < 60) next = 0
    else if (dy > 8) next = 1
    else if (dy < -8) next = 0
    if (next !== target.value) {
      target.value = next
      tabCompact.value = withTiming(next, { duration: 240 })
    }
  })
}
