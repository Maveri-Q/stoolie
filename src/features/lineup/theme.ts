// Stoolie's look: calm, light and exact, like a good measuring tool.
// Soft off-white page with faint colour glows, white cards that float,
// thin big numbers, and colour kept for the few things that matter.
import { StyleSheet } from 'react-native'

export const C = {
  bg: '#F3F4F7',
  card: '#FFFFFF',
  ink: '#0E1422',
  ink2: '#4D5466',
  mute: '#9097A5',
  faint: '#C3C8D1',
  line: '#ECEEF2',
  accent: '#2F6BEA',
  accentSoft: '#E8EFFD',
  loss: '#E0464C',
  lossSoft: '#FDECEC',
  gain: '#17A673',
  gainSoft: '#E4F6EE',
  warn: '#A86A12',
  warnSoft: '#FDF3DF',
}

export const F = {
  thin: 'Geist_200ExtraLight',
  light: 'Geist_300Light',
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semi: 'Geist_600SemiBold',
}

/** Colour for a % change: loss, gain, or muted when there is nothing to say. */
export function changeColor(c: number | null | undefined): string {
  if (c === null || c === undefined) return C.mute
  return c < 0 ? C.loss : C.gain
}

/** Soft, wide lift under floating cards. */
export const LIFT = {
  shadowColor: '#1A2340',
  shadowOpacity: 0.08,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 10 },
  elevation: 3,
} as const

/** A white card that floats on the page. */
export const CARD = {
  backgroundColor: C.card,
  borderRadius: 28,
  borderWidth: 1,
  borderColor: 'rgba(14,20,34,0.04)',
  ...LIFT,
} as const

export const T = StyleSheet.create({
  title: { fontFamily: F.medium, fontSize: 28, lineHeight: 34, color: C.ink, letterSpacing: -0.8 },
  h2: { fontFamily: F.medium, fontSize: 18, lineHeight: 24, color: C.ink, letterSpacing: -0.3 },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 22, color: C.ink2 },
  strong: { fontFamily: F.medium, fontSize: 15, lineHeight: 22, color: C.ink, letterSpacing: -0.1 },
  small: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.mute },
  label: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.accent, letterSpacing: -0.1 },
})

export function timeAgo(ms: number, now = Date.now()): string {
  const m = Math.round((now - ms) / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} ${m === 1 ? 'minute' : 'minutes'} ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`
  const d = Math.round(h / 24)
  return `${d} ${d === 1 ? 'day' : 'days'} ago`
}

export function money(n: number | null): string {
  if (n === null) return 'unknown'
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`
  return `$${n.toFixed(0)}`
}
