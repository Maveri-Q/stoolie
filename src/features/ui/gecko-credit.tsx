// CoinGecko attribution, worded as their attribution guide allows
// (brand.coingecko.com/resources/attribution-guide): "Powered by CoinGecko API", linked.
// Our prices, pools and candles come from the Coingecko API's onchain endpoints.
import { Linking, Text } from 'react-native'

import { C, F, T } from '../lineup/theme'

export const GECKO_URL = 'https://www.coingecko.com/en/api/?utm_source=stoolie&utm_medium=referral'

/** "Powered by CoinGecko API" (tappable), plus an optional note after it. */
export function GeckoCredit({ note }: { note?: string }) {
  return (
    <Text style={[T.small, { textAlign: 'center', paddingHorizontal: 12, marginTop: 4 }]}>
      Powered by{' '}
      <Text
        accessibilityRole="link"
        onPress={() => Linking.openURL(GECKO_URL)}
        style={{ fontFamily: F.medium, color: C.accent }}
        suppressHighlighting={false}
      >
        CoinGecko API
      </Text>
      .{note ? ` ${note}` : ''}
    </Text>
  )
}
