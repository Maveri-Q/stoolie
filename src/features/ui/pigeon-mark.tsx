// Stoolie's logo: the stool pigeon. Same shapes as scripts/make-icons.ps1 (160 x 160 tile).
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg'

const BODY = 'M66 64 L111 68 C126 88 148 118 142 170 L42 170 C46 130 58 100 66 64 Z'

export function PigeonMark({ size = 48, round = true }: { size?: number; round?: boolean }) {
  const r = round ? 80 : 38
  return (
    <Svg width={size} height={size} viewBox="0 0 160 160" accessibilityLabel="Stoolie">
      <Defs>
        <ClipPath id="tile">
          <Rect width="160" height="160" rx={r} />
        </ClipPath>
        <ClipPath id="body">
          <Path d={BODY} />
          <Circle cx="89" cy="57" r="25" />
        </ClipPath>
      </Defs>
      <G clipPath="url(#tile)">
        <Rect width="160" height="160" fill="#0E1422" />
        <Path d={BODY} fill="#E9ECF2" />
        <Circle cx="89" cy="57" r="25" fill="#E9ECF2" />
        <G clipPath="url(#body)">
          <Path d="M50 104 Q88 120 130 99" stroke="#B9A6F5" strokeWidth={9} strokeLinecap="round" fill="none" />
          <Path d="M46 119 Q90 135 136 113" stroke="#F6B89B" strokeWidth={7} strokeLinecap="round" fill="none" />
        </G>
        <Path d="M112 49 L135 58.5 L112 66 Z" fill="#9097A5" />
        <Circle cx="97" cy="55" r="8.5" fill="#2F6BEA" />
        <Circle cx="99.6" cy="52.4" r="2.6" fill="#FFFFFF" />
      </G>
    </Svg>
  )
}
