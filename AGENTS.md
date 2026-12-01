# Canton Pack ($CPACK)

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app. It helps future agents (or humans) understand and extend the project.

---

## What This App Does

Card pack game on Canton: rip packs, craft up, climb the weekly leaderboard. Packs (Bronze 30, Silver 100, Gold 300 $CC, plus Free) are bought with the $CC play balance.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS
- Web3: wagmi v2, viem v2, ConnectKit
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/`, unit tests in `contracts/test/*.t.sol`. Build with `bun run contracts:build` (`forge build`), test with `bun run contracts:test` (`forge test`).
- Wallet: injected (MetaMask, etc.)
- Chain: Arc Testnet (Chain ID: 5042002, imported from `viem/chains`)
- Token: USDC (6 decimals) (Address: 0x3600000000000000000000000000000000000000, Chain: Arc Testnet)
- Toasts: Sonner

## Key Files

- `src/App.tsx` - Main application logic
- `src/components/` - UI components
- `src/config.ts` - wagmi config (chains, connectors, transports)

## Canton Pack ($CPACK) backend

- `server/` is a Bun + node:http API on :3001 (`bun run server`), reached from the frontend via the `/api` Vite proxy (prefix stripped).
- Postgres runs in Docker container `postgres` (named volume `pgdata`); `bun run db:migrate` applies `db/schema.sql`, `db/migrate_multi_tier.sql` (idempotent legacy credit migration) and `db/seed.sql`.
- Pack opening (`server/packs.ts`) locks the user row with FOR UPDATE; RNG is `crypto.randomInt` in `server/rng.ts`.
- `/dev/*` endpoints exist only when `ENABLE_DEV_ENDPOINTS=1`. They stand in for the match feed and the $CC deposit worker (Step 3, mock `fetchIncomingTransfers()` first, real Canton Scan/Explorer endpoint later).

- Deposits: `server/canton/types.ts` defines `TransferSource.fetchIncomingTransfers(cursor)`; Adapters: `ccscan-source.ts` (live, ccscan `GET /api/party/{party}/txs?detail=1`, needs `TREASURY_PARTY_ID` + `CANTON_EXPLORER_API_KEY`) and `mock-source.ts` (default while `TREASURY_PARTY_ID` is empty). Selected in `server/canton/index.ts`. Memo = transfer `description`; a 12-hex deposit code is pulled out of free text. Worker in `server/deposits.ts` is idempotent on `payment_transactions.tx_hash` and also feeds `treasury_epochs` (50/30/20).
- Two $CC balances: `users.play_balance_cc` (deposits and vault conversions; buys packs, pays `CRAFT_FEE_CC`; never withdrawable; every move is a `play_ledger` row via `server/play.ts`) and `users.cc_balance` (the vault, from buybacks). `users.pack_credits` is retired and zeroed (legacy 1 credit = 10 $CC). Craft: `server/craft.ts`; leaderboard: `server/leaderboard.ts`.
- Players cannot link a wallet any more (the micro-deposit verification was removed). Deposits match by the 12-hex memo code; a Party ID is only remembered when an admin assigns a parked deposit and ticks the link box, after which transfers from it match without a memo. The `wallet_link_nonces` table is unused and kept only so the schema script stays additive.
- Tiers live in `pack_tiers` (price, odds per slot, guaranteed floor, per-rarity buyback), read by `server/tiers.ts`; `server/packs.ts` rolls rarity by tier odds then a card by `drop_weight`. Each pulled card stores `source_tier` and a `buyback_cc` snapshot; Free Pack cards snapshot 0. Instant buyback (`server/buyback.ts`) pays that snapshot from `buyback_pool` (65% of every deposit and vault conversion funds it; the 35% kept is what splits 50/30/20 into treasury, weekly prize pool and burn). `GET /admin/buyback` returns expected sell-everything payout per tier; expected sell-everything payout is 56.5% of the price on every paid tier (design band 55-58%, about 87% of the pool share). Per-slot odds are in `pack_tiers`; `effectiveOdds()` is what players actually get once the guaranteed card is applied. Crafted cards have no buyback price (otherwise play balance could be laundered into withdrawable vault $CC). The pool balance is admin-only: player responses carry `buyback.open` and per-card `payable` booleans (`getPayGate` in `server/buyback.ts`), never amounts; `GET/POST /admin/buyback` returns the pool, per-tier economics and treasury stats and accepts `top_up_cc` (atomic, FOR UPDATE). Locks: user, then card or withdrawal, then pool.
- Artwork: per-card `cards_catalog.image_url` and per-pack `pack_tiers.image_url` point into `public/cards/`. `vite.config.ts` serves/emits `/art-manifest.json` (files that exist under public/cards and public/art); `src/lib/artManifest.ts` + `artResolve.ts` only request listed files, chain: own file, shared rarity image (public/art), drawn fallback (`CardArt.tsx`, `PackArt.tsx`). Never render a bare `<img>` for catalog art. Catalog is 12 cards; `db/seed.sql` retires everything else (`is_active=false`) so owned cards keep valid foreign keys. Buyback prices: RARE 0.3, EPIC 1.2, LEGENDARY 6.
- Vault (`server/vault.ts`): `users.cc_balance` is the vault balance (the request calls it `vault_balance_cc`). Withdrawals take the destination Party ID typed by the player (strict `<hint>::1220<64 hex>`, never the treasury) with no wallet verification, deduct at request time, one PENDING per user (unique index); admin marks PAID (tx hash optional, unique) or REJECTED (full refund). The server never holds treasury keys: payouts are manual. Convert-credits spends vault $CC at `PACK_PRICE_CC` and funds the buyback pool by `BUYBACK_FUNDING_PCT` like a deposit. Lock order is user, then withdrawal/card, then pool. Every vault movement is a `cc_ledger` row.
- `TREASURY_PARTY_ID` is deliberately unset; never invent a Party ID. The ccscan payload shape was taken from its OpenAPI spec, not a live keyed call: verify the first real deposit.

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret (private key, claim secret, seed phrase, session token, API key) in the URL path or query, encoded or not: every in-app path and query is mirrored to the visitor's studio.arc.io address bar and browser history and reaches servers. A bearer claim secret goes only in the `#fragment` appended to the share link (`` `${await buildShareLink('/claim')}#${secret}` ``) and is read from `location.hash` on load. A link to the app's own share URL shown inside the app must be copy-only or open in a new tab with `target="_blank" rel="noopener noreferrer"`.
- Build every link a user copies or sends with `buildShareLink()` from `src/lib/share.ts`.
- Keep the `installShareSync()` call in `src/main.tsx` when editing it; it keeps the Studio address bar in step with in-app navigation.
- Navigate inside the app with relative links.

## To Run

```bash
bun install
bun run dev
```
