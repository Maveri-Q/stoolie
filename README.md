# Stoolie

**Which of your crypto call groups are any good? Stoolie keeps score, straight from your phone's notifications.**

Stoolie is an Android app for the Solana Seeker. It reads the coin calls that reach your phone as chat notifications (tested with Telegram; Discord, WhatsApp and X use the same reader). When a group posts a coin, Stoolie tells you that group's record straight away. Every call is graded with CoinGecko prices, so over time you see which groups are any good.

No login. No bot to add. Every group you're in, graded from your pocket.

**Demo video (2 min):** https://youtu.be/8LwDtXU0d0Q

Built for the Long Tail hackathon (CoinGecko API × Superteam), Seeker Mobile track.

<p>
  <img src="docs/alert.png" width="230" alt="A real call alert: MadApes posted $SKYNET. Usual result 24 hours after their calls: -38% (28 checked). Already up 2.4x in the hour before they posted. Also posted in Bullish Calls 18 minutes earlier." />
  <img src="docs/groups.png" width="230" alt="Home: every group on one scale from -100% to 2x" />
  <img src="docs/before.png" width="230" alt="Group page: Bullish Calls coins were usually already 2.2x in the hour before the group posted them" />
  <img src="docs/scorecard.png" width="230" alt="A group's scorecard picture, shared as a Solana Blink" />
</p>

## Install (judges)

1. Download `Stoolie.apk` from the [latest release](https://github.com/Maveri-Q/stoolie/releases/latest) and install it on a Seeker, any Android phone, or an emulator.
2. Open Stoolie. Tap **See an example** to see real calls from a public Telegram channel, graded with live CoinGecko prices. No permission needed.
3. Wallet flow: open the **Wallet** tab and tap **Connect wallet**. On an emulator, install the Fake Wallet first:
   `npx solana-mobile@latest device install fakewallet`
   Then open the example group and tap **Stamp on Devnet**. You sign, and Stoolie pays the Devnet fee. You need no SOL.
   To add a call to the shared record, first add a call of your own (see below), open its group and tap **Sign a receipt on Devnet**.
4. Optional: catch calls by themselves. In **Inbox**, tap **Allow notification access**. On Android 13 and newer, an APK app's switch is grey at first: tap **Open app settings**, then the three dots at the top right, then **Allow restricted settings**. Go back and turn it on. Then switch on **Call alerts**.

   While Stoolie watches, a silent notification shows "Watching your call groups". It keeps the app awake, so calls are caught when Stoolie is closed.

   On Xiaomi, Redmi and POCO phones, also turn on **Autostart**: open the **Security** app, then **Permissions**, then **Autostart**, and switch on Stoolie. Without it, the phone closes Stoolie in the background and calls are only caught while the app is open.

Without notification access, you can still add any call: long-press a message in your chat app, tap **Share**, then pick Stoolie. Or in **Inbox**, tap **Add a call by hand** and paste it.

## What it does

1. **Catches calls.** With your permission, Stoolie reads notifications from the chat apps you pick. When a message has a Solana coin address, it keeps the coin, the group and the exact time. Only a group's first post of a coin counts as its call. "UPDATE 3.2x From Call!" posts don't.
2. **Alerts you straight away.** Stoolie posts its own notification. A real one from our test phone (first picture above): *"MadApes posted $SKYNET. Usual result 24 hours after their calls: −38% (28 checked). Already up 2.4x in the hour before they posted. Also posted in Bullish Calls - Solana 18 minutes earlier."*
3. **Grades every call** 1 hour, 24 hours and 7 days later, with CoinGecko price history.
4. **Keeps each group's record**: the usual result 24 hours after a call, how many hit 2x, how many lost half. Always with the sample size. Under 10 checked calls it is labelled an early signal.
5. **Shows when you arrive late.** For each group: how much its coins had already moved in the hour before the group posted them. Real example from our test phone (third picture): Bullish Calls' coins were usually already **2.2x** in the hour before they posted them. 19 of 27 were already up 50% or more. Their usual result 24 hours after a call: **−73%** (13 checked).
6. **Shares a scorecard** as a picture with a Solana Blink link. The server checks the prices again, so the numbers can't be faked.
7. **Shared record on Solana.** Phones add calls to one shared record that nobody, including us, can edit or delete. Each phone counts once.

## Why it's different

Caller bots (Rick, Phanes, AlphaBot and others) only grade the group that added them, and admins don't add a bot that shows their bad calls. Other apps log in to your Telegram account. Stoolie needs neither: it grades every group you're in, from any chat app, from your pocket. That only works on a phone, because only a phone sees every chat app's notifications.

## Privacy

- Message text never leaves your phone.
- Stoolie only watches the chat apps you switch on, and only keeps messages that contain a coin.
- To check a price, only the coin address and a time are sent, through our price server.
- Onchain, a private group is a hashed ID, never its name.
- Stoolie never reads your clipboard and never moves funds by itself.
- All notification-reading code is in one file: [`NotificationCatcher.kt`](modules/notification-catcher/android/src/main/java/com/maverick/stoolie/catcher/NotificationCatcher.kt). That file has no network code. Alerts, which look up prices, are in [`CallAlerts.kt`](modules/notification-catcher/android/src/main/java/com/maverick/stoolie/catcher/CallAlerts.kt). [`WatchService.kt`](modules/notification-catcher/android/src/main/java/com/maverick/stoolie/catcher/WatchService.kt) only keeps the app awake; it reads and sends nothing.

## How the CoinGecko API is used

All CoinGecko calls go through a small Cloudflare Worker ([`worker/`](worker/)) that holds the API key, so the key is never in the APK. The Worker only passes on an allow-list of Solana onchain paths ([`worker/src/routes.ts`](worker/src/routes.ts), tested) and caches answers.

| Endpoint | What Stoolie uses it for |
|---|---|
| `/onchain/networks/solana/tokens/{address}?include=top_pools` | Coin name, symbol, price and liquidity on each call card |
| `/onchain/networks/solana/pools/{address}` | Turns DexScreener, Photon and Axiom pool links into the coin they trade |
| `/onchain/networks/solana/tokens/{address}/ohlcv/minute` | Price at the call, after 1 hour, in the hour before the post, and when the call reached you |
| `/onchain/networks/solana/tokens/{address}/ohlcv/hour` | Results after 24 hours and 7 days |

Code: [`src/features/coingecko/coingecko.ts`](src/features/coingecko/coingecko.ts). The Blink server grades calls again itself with the same maths: [`worker/src/grade.ts`](worker/src/grade.ts) is an exact copy of the app's, and a test fails if they differ.

Every screen with CoinGecko data shows "Powered by CoinGecko API".

## How Solana Mobile is used

- **Mobile Wallet Adapter** (`@wallet-ui/react-native-kit`, `@solana/kit`): connect and sign with any MWA wallet, including the Fake Wallet. The wallet shows Stoolie's name and icon, and checks the app's link.
- **Call receipts**: a Devnet memo, signed by your wallet, that records a call: coin, sent time, seen time, hashed group, price. [`receipt-memo.ts`](src/features/receipts/receipt-memo.ts)
- **Shared record program** (Anchor, Devnet): [`AHBiPe6avYpffP1mUneC53dMEzK9rzxJV5qnd1Ap8YXq`](https://explorer.solana.com/address/AHBiPe6avYpffP1mUneC53dMEzK9rzxJV5qnd1Ap8YXq?cluster=devnet). One record per group and coin. Each phone can add one mark per call, and the chain itself refuses a second. There is no edit or delete instruction. Code: [`program/stoolie_record`](program/stoolie_record).
- **Blinks** (Solana Actions): each group's scorecard is an Action at `https://stoolie.stoolie-worker.workers.dev/blink/scorecard`, listed in `/actions.json` ([`worker/src/blink.ts`](worker/src/blink.ts), tested). Stamping it writes the scorecard to Devnet as a memo.
- **Fees**: the public Devnet faucet refuses most requests now, so the Worker pays Devnet fees. It only signs memos in Stoolie's own formats ([`worker/src/sponsor.ts`](worker/src/sponsor.ts), tested).

## Honest notes

- **Devnet only.** Nothing in Stoolie uses real money.
- **Seeker Genesis Token**: the plan is one mark per Seeker, checked by its Genesis Token. That token only exists on Mainnet, on real Seekers. On Devnet and emulators, the wallet stands in for it, and records are marked `verified=false`.
- **Some calls can be missed.** Fully muted chats may send no notification (set groups to "notifications on, sound off"), and chat apps sometimes bundle or cut messages. Stoolie never claims it caught every call.
- **Blink viewers**: dial.to was paused when we built this, so Stoolie is its own Blink client. The Action follows the Solana Actions spec.
- **Demo video**: the calls are real messages from real public channels, with real CoinGecko prices.
- **Timing, not proof.** "Already up before they posted" shows when the price moved. It doesn't prove who bought first.

## What's next

- **Mainnet, with the real Genesis Token check.** One mark per real Seeker, checked with `@solana-mobile/skr-genesis-token`. Each token can be used once.
- **Crowd records on every group page.** Read every Seeker's marks from the program, so a group's record grows from all phones, not just yours.
- **A home-screen widget**: today's worst group, at a glance.
- **Tested on more apps.** Telegram is tested end to end. Discord, WhatsApp and X use the same reader but need more real-world testing.
- **Dark theme.**
- **Solana dApp Store release.**

## Run it yourself

Needs Node 20+, Android Studio (SDK + emulator) and its built-in Java.

```bash
npm install
npx expo prebuild --platform android
cd android
./gradlew app:installDebug -PreactNativeArchitectures=x86_64
cd ..
npx expo start --dev-client
```

The app has no secrets: see [`.env.example`](.env.example). To run your own price server instead of ours, see [`worker/README.md`](worker/README.md). You need a CoinGecko API key and a free Cloudflare account.

Tests: `npm test` (grading, run-up, call rules, detection) and `cd worker && npm test`.

## Where things are

| Folder | What's in it |
|---|---|
| `src/features/calls/` | Call rules, grading maths (`grade.ts`), run-up (`runup.ts`), tests |
| `src/features/alerts/` | Turns call alerts on and hands group records to the alert code |
| `src/features/coingecko/` | Every CoinGecko request |
| `src/features/receipts/`, `src/features/blinks/` | Every Solana transaction |
| `modules/notification-catcher/` | Native Android code: notification reading, alerts, share sheet |
| `program/stoolie_record/` | The shared record program |
| `worker/` | Price server, fee payer and Blinks |

## Built from 1 Dec 2026

Everything here was built during the hackathon, starting from the official Solana Mobile `expo-kit-wallet` template: notification reading, call detection, grading, group records, call alerts, the run-up check, the shared record program, receipts, Blinks and the scorecard picture.

## License

Apache 2.0, from the template. See [LICENSE](LICENSE).
