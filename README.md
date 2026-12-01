# Canton Pack ($CPACK)

Canton Pack ($CPACK) is a card collecting game on the Canton Network where players earn free packs by winning matches, buy Bronze, Silver and Gold packs with $CC, and open them with a card-flip reveal. Pack contents are rolled on the server, never in the browser.

Built with [Arc Studio](https://studio.arc.io)

## Features

- Storefront layout: a sticky top bar (play balance, vault balance) with Store, Vault, Craft, Ranks and Wallet sections. The Store has a selector for Bronze (30 $CC), Silver (100 $CC), Gold (300 $CC) and Free packs, and shows each pack's price, odds, guaranteed rarity and instant-buyback range, plus chase cards, latest hits, top collectors and the full pool and odds.
- Store extras: a pack tier selector, a featured pack panel with price, min and top buyback, chase cards, a live feed of the latest Rare-or-better pulls (anonymous player tags), and a top collectors preview with the weekly prize pool.
- Four packs, five cards each: Free (earned from match wins), Bronze (30 $CC), Silver (100 $CC) and Gold (300 $CC), each with at least one Rare or better, rising odds at Epic and Legendary, and Legendary jackpots worth over twice the pack price. Paid packs are charged to the play balance.
- Cinematic pack opening: the pack spins and shatters into glass, then each card rises, shows its series, power and rarity, and flips (Epic and Legendary get a lightning flash). Skip any time; then flip or reveal the cards in a grid. Honors reduced-motion settings.
- Collection view with duplicate counts and total collection power.
- Published drop rates: Common 70%, Rare 22%, Epic 7%, Legendary 1%.
- Add $CC by sending it to the treasury with your reference code in the memo. The whole amount goes to your play balance (nothing is rounded away) and is never credited twice for the same transaction. Play balance buys packs and pays crafting fees but cannot be withdrawn.
- Instant buyback: after a reveal (or from the collection) any card from a paid pack (Common to Legendary, never Free Pack or crafted cards) can be sold to the treasury for a fixed $CC amount shown before you confirm. Earnings go to an in-app $CC balance. Withdrawals to a Canton wallet are not live yet. Selling pauses automatically when the buyback pool runs low.
- $CC vault: buyback earnings sit in an in-app vault balance. Players can withdraw to any valid personal Canton Party ID they enter (minimum applies, one request at a time, never the treasury address); the amount leaves the balance at once and an admin pays it by hand from the treasury wallet, then marks it paid (or rejects it, which refunds in full). Vault $CC can also be moved into the play balance (one way).
- Buyback pool visibility: players only see whether a card can be sold or "Buyback paused", never the pool balance. The admin view (`?view=admin`) has a Buyback pool panel with the balance, reserve, treasury figures and a form to fund the pool.
- Collectible slabs: every card is shown in a graded-slab frame (series label, card number, rarity grade and power) with a foil sheen, and Legendary cards get a holographic shimmer.
- Crafting: burn 3 copies of a Common or Rare card and pay a small $CC fee from the play balance to mint one random card of the next tier.
- Weekly leaderboard ranked by total card power, with a weekly prize pool taken from the protocol margin (35% of deposits, split 50/30/20, so 10.5% of deposits goes to the prize pool).
- Deposits that match nobody are parked for manual review in an Admin tab.
- Deposits are read from real $CC transfers to the treasury Party ID through the ccscan API. Until a treasury Party ID is set, a simulated feed is used for testing.

## Artwork

Every pack and every card has its own image file in `public/cards/`. Missing files are fine: the app draws a branded fallback (obsidian and violet card with silver wave lines, the CC mark, the card code and rarity), so nothing ever shows a broken image.

Packs: `pack_bronze_cpack.png`, `pack_silver_cpack.png`, `pack_gold_cpack.png`, `pack_free_cpack.png`.

Cards (12): `card_common_relay_01.png`, `card_common_ledger_02.png`, `card_common_packet_03.png`, `card_common_firewall_04.png`, `card_common_gas_05.png`, `card_rare_guardian_06.png`, `card_rare_cipher_07.png`, `card_rare_sentinel_08.png`, `card_epic_validator_09.png`, `card_epic_diamond_10.png`, `card_legendary_vault_11.png`, `card_legendary_canton_12.png`.

Optional shared images by rarity (used only when a card's own file is missing): `public/art/card_common.png`, `card_rare.png`, `card_epic.png`, `card_legendary.png`, and `public/art/pack.png`. Reload the page after adding files.

## Tech stack

- React, Vite, TypeScript, Tailwind CSS, Framer Motion
- Bun HTTP API (`server/`) with PostgreSQL (schema and seed data in `db/`)

## Development

Prerequisites: Bun, Docker (for a local PostgreSQL).

```bash
bun install
```

Start PostgreSQL and load the schema:

```bash
docker run -d --name postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=app \
  -v pgdata:/var/lib/postgresql -p 5432:5432 postgres:18-alpine
bun run db:migrate
```

Run the API and the frontend (two terminals):

```bash
bun run server
bun run dev
```

The frontend calls the API through the `/api` proxy configured in `vite.config.ts`.

### Environment variables

- `DATABASE_URL`: PostgreSQL connection string.
- `API_PORT`: API port (default 3001).
- `FREE_PACK_THRESHOLD`: match wins needed for one free pack (default 5).
- `CRAFT_FEE_CC`: $CC charged from the play balance per craft (default 10).
- `TREASURY_PARTY_ID`: Party ID of the treasury Console Wallet that receives $CC. Setting it switches deposits to the live ccscan feed.
- `CANTON_EXPLORER_API_URL`: explorer API base URL (default `https://ccscan.xyz`).
- `CANTON_EXPLORER_API_KEY`: ccscan API key (free account at ccscan.xyz). Required: ccscan rejects anonymous requests.
- `MIN_WITHDRAW_CC`: smallest vault withdrawal in $CC (default 5).
- `ADMIN_TOKEN`: secret token for the Admin tab and `/admin` endpoints. Leave unset to disable them. Open the app with `?view=admin` to show the tab.
- `BUYBACK_FUNDING_PCT`: share of every deposit and vault conversion that funds the buyback pool (default 65). The reserve floor and pause switch live in the database and are changed with the admin endpoints.
- `CANTON_BACKFILL_HOURS`: on first start, how far back to look for earlier deposits (default 24).
- `DEPOSIT_POLL_MS`: how often the deposit worker checks for new transfers (default 5000).
- `CANTON_SOURCE`: optional override, `ccscan` or `mock`.
- `ENABLE_DEV_ENDPOINTS`: set to `1` to enable test endpoints that simulate deposits, match wins and extra play balance. Leave unset in production.

### Scripts

- `bun run dev`: start the frontend
- `bun run server`: start the API
- `bun run db:migrate`: apply the schema and seed data (local Docker PostgreSQL)
- `bun run check`: lint and typecheck
