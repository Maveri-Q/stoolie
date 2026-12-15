# Stoolie Worker

A small Cloudflare Worker (a free server that runs on Cloudflare). It is live at
`https://stoolie.stoolie-worker.workers.dev`.

It does three jobs, so no key or wallet secret ever ships inside the app:

1. **Holds the CoinGecko API key.** The app asks `/cg/<CoinGecko path>`. Only Solana onchain paths on an allow list get through (`src/routes.ts`). Answers are cached for 30 seconds to 1 day.
2. **Pays Devnet fees.** `POST /receipt` builds the call receipt with the Worker as fee payer. It only signs memos in Stoolie's receipt format (`src/sponsor.ts`), plus the shared-record instructions (`src/record.ts`). It never moves money.
3. **Serves the Blinks.** `/blink/scorecard`, `/blink/card.svg`, `/s` and `/actions.json` (`src/blink.ts`). The Worker checks the prices again itself with `src/grade.ts`, a copy of the app's grading code. A test fails if the two copies differ.

It also serves `/icon.png` and `/.well-known/assetlinks.json`, so wallets show Stoolie's icon and can check the app.

## Secrets

Set as Worker secrets, never in code:

- `COINGECKO_API_KEY`: your CoinGecko Pro API key.
- `SPONSOR_SEED`: the Devnet fee payer's key. Its public address is in `wrangler.jsonc`.

## Run it

```
npm install
npm test
cp .dev.vars.example .dev.vars   # put your own key in it
npx wrangler dev
```

To deploy to your own Cloudflare account: `npx wrangler secret put COINGECKO_API_KEY`, the same for `SPONSOR_SEED`, then `npx wrangler deploy`. Then point the app's `WORKER` address at your Worker.
