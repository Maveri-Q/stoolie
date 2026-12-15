// Faint colour glows behind a screen, like light through frosted glass.
import { StyleSheet, View } from 'react-native'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'

export function Glow() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="peach" cx="88%" cy="2%" r="60%">
            <Stop offset="0" stopColor="#FFD8C4" stopOpacity="0.8" />
            <Stop offset="1" stopColor="#FFD8C4" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="lilac" cx="6%" cy="30%" r="65%">
            <Stop offset="0" stopColor="#E2DAFF" stopOpacity="0.75" />
            <Stop offset="1" stopColor="#E2DAFF" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="sky" cx="95%" cy="70%" r="60%">
            <Stop offset="0" stopColor="#D3E4FF" stopOpacity="0.65" />
            <Stop offset="1" stopColor="#D3E4FF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#peach)" />
        <Rect width="100%" height="100%" fill="url(#lilac)" />
        <Rect width="100%" height="100%" fill="url(#sky)" />
      </Svg>
    </View>
  )
}
