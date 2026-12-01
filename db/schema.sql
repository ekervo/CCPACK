-- Hybrid Card Pack System: PostgreSQL schema (Postgres 13+ / Supabase compatible)
-- Idempotent: safe to re-run.

BEGIN;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE card_rarity AS ENUM ('COMMON', 'RARE', 'EPIC', 'LEGENDARY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('PENDING', 'CONFIRMED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canton_wallet_address  text UNIQUE,
  -- Unique reference code the player puts in the $CC transfer memo (Flow B).
  deposit_memo           text NOT NULL UNIQUE
                           DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  pack_credits           int  NOT NULL DEFAULT 0 CHECK (pack_credits >= 0),
  free_pack_progress     int  NOT NULL DEFAULT 0 CHECK (free_pack_progress >= 0),
  free_packs_available   int  NOT NULL DEFAULT 0 CHECK (free_packs_available >= 0),
  created_at             timestamptz NOT NULL DEFAULT now()
);

-- API sessions. Only the SHA-256 hash of the bearer token is stored.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- One-time nonces for wallet-link signature verification (Flow A).
CREATE TABLE IF NOT EXISTS wallet_link_nonces (
  nonce                  text PRIMARY KEY,
  user_id                uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  canton_wallet_address  text NOT NULL,
  expires_at             timestamptz NOT NULL,
  used_at                timestamptz
);
CREATE INDEX IF NOT EXISTS idx_wallet_link_nonces_user ON wallet_link_nonces(user_id);

-- ---------------------------------------------------------------------------
-- cards_catalog (master card definitions)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cards_catalog (
  id           text PRIMARY KEY,                       -- e.g. cpack_shadow_validator
  name         text NOT NULL,
  rarity       card_rarity NOT NULL,
  drop_weight  int  NOT NULL CHECK (drop_weight > 0),  -- weight for server-side RNG
  power_score  int  NOT NULL CHECK (power_score >= 0), -- leaderboard / gameplay
  image_url    text NOT NULL,
  is_active    boolean NOT NULL DEFAULT true           -- retire a card without deleting history
);
CREATE INDEX IF NOT EXISTS idx_cards_catalog_rarity ON cards_catalog(rarity) WHERE is_active;

-- ---------------------------------------------------------------------------
-- (pack_catalog was replaced by pack_tiers, see the multi-tier section at the end)


-- ---------------------------------------------------------------------------
-- user_cards (player inventory)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_cards (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id      text NOT NULL REFERENCES cards_catalog(id),
  is_burned    boolean NOT NULL DEFAULT false,         -- true once used in crafting
  acquired_at  timestamptz NOT NULL DEFAULT now()
);
-- Live inventory lookups, duplicate detection for crafting, leaderboard scans.
CREATE INDEX IF NOT EXISTS idx_user_cards_live
  ON user_cards(user_id, card_id) WHERE NOT is_burned;

-- ---------------------------------------------------------------------------
-- Instant buyback ($CC liquidity for cards)
-- ---------------------------------------------------------------------------
-- Price the treasury pays for one copy of the card. 0 = not sellable.
ALTER TABLE cards_catalog ADD COLUMN IF NOT EXISTS buyback_cc numeric(38, 10) NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE cards_catalog ADD CONSTRAINT cards_catalog_buyback_nonneg CHECK (buyback_cc >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Where a copy came from. Only PREMIUM (paid pack) and CRAFT copies can be sold;
-- BASIC (free pack) copies earn no revenue, so selling them would drain the pool.
-- Rows that existed before this feature are LEGACY and are not sellable.
ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'LEGACY';
ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'OWNED';
ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS bought_back_at timestamptz;
ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS buyback_paid_cc numeric(38, 10);
DO $$ BEGIN
  ALTER TABLE user_cards DROP CONSTRAINT IF EXISTS user_cards_source_check;
  ALTER TABLE user_cards ADD CONSTRAINT user_cards_source_check CHECK (source IN ('PACK', 'PREMIUM', 'BASIC', 'CRAFT', 'LEGACY'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE user_cards ADD CONSTRAINT user_cards_status_check CHECK (status IN ('OWNED', 'RECYCLED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- In-app $CC balance earned from buybacks (a ledger balance; on-chain withdrawal is separate).
ALTER TABLE users ADD COLUMN IF NOT EXISTS cc_balance numeric(38, 10) NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT users_cc_balance_nonneg CHECK (cc_balance >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Append-only record of every $CC credit. One BUYBACK entry per card, ever.
CREATE TABLE IF NOT EXISTS cc_ledger (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id),
  kind              text NOT NULL CHECK (kind IN ('BUYBACK')),
  amount_cc         numeric(38, 10) NOT NULL CHECK (amount_cc > 0),
  balance_after_cc  numeric(38, 10) NOT NULL,
  user_card_id      uuid REFERENCES user_cards(id),
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cc_ledger_buyback_card ON cc_ledger(user_card_id) WHERE kind = 'BUYBACK';
CREATE INDEX IF NOT EXISTS idx_cc_ledger_user ON cc_ledger(user_id, created_at DESC);

-- Single-row buyback budget. Payouts may never take balance_cc below reserve_floor_cc,
-- and nothing is paid while paused. Funded from a share of each deposit.
CREATE TABLE IF NOT EXISTS buyback_pool (
  id                smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  balance_cc        numeric(38, 10) NOT NULL DEFAULT 0 CHECK (balance_cc >= 0),
  reserve_floor_cc  numeric(38, 10) NOT NULL DEFAULT 5 CHECK (reserve_floor_cc >= 0),
  paused            boolean NOT NULL DEFAULT false,
  funded_total_cc   numeric(38, 10) NOT NULL DEFAULT 0,
  paid_total_cc     numeric(38, 10) NOT NULL DEFAULT 0,
  updated_at        timestamptz NOT NULL DEFAULT now()
);
INSERT INTO buyback_pool (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Vault withdrawals. $CC leaves the app only by a manual payout from the treasury
-- wallet: the server never holds keys. The balance is deducted when the request is
-- made and refunded if an admin rejects it.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS withdrawals (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid NOT NULL REFERENCES users(id),
  destination_party_id  text NOT NULL,
  amount_cc             numeric(38, 10) NOT NULL CHECK (amount_cc > 0),
  status                text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'REJECTED')),
  tx_hash               text,
  admin_note            text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  processed_at          timestamptz
);
-- At most one open request per player, and one payout transaction can settle only one request.
CREATE UNIQUE INDEX IF NOT EXISTS uq_withdrawals_one_pending ON withdrawals(user_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX IF NOT EXISTS uq_withdrawals_tx_hash ON withdrawals(tx_hash) WHERE tx_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawals(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_withdrawals_user ON withdrawals(user_id, created_at DESC);

-- The ledger records every movement of the vault balance.
ALTER TABLE cc_ledger ADD COLUMN IF NOT EXISTS withdrawal_id uuid REFERENCES withdrawals(id);
ALTER TABLE cc_ledger DROP CONSTRAINT IF EXISTS cc_ledger_kind_check;
ALTER TABLE cc_ledger ADD CONSTRAINT cc_ledger_kind_check
  CHECK (kind IN ('BUYBACK', 'WITHDRAWAL', 'WITHDRAWAL_REFUND', 'CREDIT_CONVERSION', 'PLAY_CONVERSION'));

-- ---------------------------------------------------------------------------
-- payment_transactions (on-chain $CC deposits)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_transactions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tx_hash          text NOT NULL UNIQUE,               -- replay / double-credit guard
  user_id          uuid NOT NULL REFERENCES users(id),
  sender_address   text,
  memo             text,
  amount_cc        numeric(38, 10) NOT NULL CHECK (amount_cc > 0),
  packs_credited   int  NOT NULL DEFAULT 0 CHECK (packs_credited >= 0),
  status           payment_status NOT NULL DEFAULT 'PENDING',
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_user ON payment_transactions(user_id, created_at DESC);

-- Deposits that could not be matched to a user (unknown memo / sender). Kept for manual review.
CREATE TABLE IF NOT EXISTS unmatched_deposits (
  tx_hash         text PRIMARY KEY,
  sender_address  text,
  memo            text,
  amount_cc       numeric(38, 10) NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Review workflow for parked deposits (admin assigns to a user or rejects).
ALTER TABLE unmatched_deposits ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'PENDING';
ALTER TABLE unmatched_deposits ADD COLUMN IF NOT EXISTS resolved_user_id uuid REFERENCES users(id);
ALTER TABLE unmatched_deposits ADD COLUMN IF NOT EXISTS resolved_at timestamptz;
ALTER TABLE unmatched_deposits ADD COLUMN IF NOT EXISTS note text;
DO $$ BEGIN
  ALTER TABLE unmatched_deposits
    ADD CONSTRAINT unmatched_deposits_status_check CHECK (status IN ('PENDING', 'RESOLVED', 'REJECTED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS idx_unmatched_deposits_status ON unmatched_deposits(status, created_at DESC);

-- Resume point for chain pollers (one row per source).
CREATE TABLE IF NOT EXISTS worker_cursors (
  name        text PRIMARY KEY,
  cursor      text NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- treasury_epochs (weekly revenue split, Flow E: 50 / 30 / 20)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS treasury_epochs (
  id                  bigserial PRIMARY KEY,
  starts_at           timestamptz NOT NULL,
  ends_at             timestamptz NOT NULL,
  total_cc_collected  numeric(38, 10) NOT NULL DEFAULT 0 CHECK (total_cc_collected >= 0),
  treasury_cc         numeric(38, 10) NOT NULL DEFAULT 0,  -- 50%
  prize_pool_cc       numeric(38, 10) NOT NULL DEFAULT 0,  -- 30%
  buyback_burn_cc     numeric(38, 10) NOT NULL DEFAULT 0,  -- 20%
  settled_at          timestamptz,
  CHECK (ends_at > starts_at),
  UNIQUE (starts_at, ends_at)
);

COMMIT;

-- Short lore line shown on card slabs and in the pool preview.
ALTER TABLE cards_catalog ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';


-- ---------------------------------------------------------------------------
-- Multi-tier packs and the $CC play balance
-- ---------------------------------------------------------------------------
-- Two separate $CC balances per player:
--   users.play_balance_cc  deposited / converted $CC, spent on paid packs and crafting. NOT withdrawable.
--   users.cc_balance       the vault: buyback earnings. Withdrawable, or convertible into play balance.
-- users.pack_credits is retired (zeroed by db/migrate_multi_tier.sql) and no longer read.
ALTER TABLE users ADD COLUMN IF NOT EXISTS play_balance_cc numeric(38, 10) NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT users_play_balance_nonneg CHECK (play_balance_cc >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Every change to play_balance_cc leaves a row here (signed amount).
CREATE TABLE IF NOT EXISTS play_ledger (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id),
  kind              text NOT NULL CHECK (kind IN
                      ('DEPOSIT', 'PACK_OPEN', 'CRAFT_FEE', 'CONVERT_FROM_VAULT', 'LEGACY_MIGRATION', 'DEV_GRANT')),
  amount_cc         numeric(38, 10) NOT NULL CHECK (amount_cc <> 0),
  balance_after_cc  numeric(38, 10) NOT NULL CHECK (balance_after_cc >= 0),
  ref               text,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_play_ledger_user ON play_ledger(user_id, created_at DESC);

-- One row per pack on sale. Odds are percentages per card slot and must total 100.
-- min_rarity is the guaranteed floor of a pack (NULL = none). The three buyback_* columns are what
-- the treasury pays for a card of that rarity pulled from this tier (Free Pack cards are never bought back).
CREATE TABLE IF NOT EXISTS pack_tiers (
  tier              text PRIMARY KEY CHECK (tier IN ('FREE', 'BRONZE', 'SILVER', 'GOLD')),
  name              text NOT NULL,
  description       text NOT NULL DEFAULT '',
  price_cc          numeric(38, 10) NOT NULL CHECK (price_cc >= 0),
  cards_per_pack    int  NOT NULL CHECK (cards_per_pack BETWEEN 1 AND 10),
  min_rarity        text CHECK (min_rarity IN ('RARE', 'EPIC')),
  odds_common       numeric(6, 2) NOT NULL CHECK (odds_common >= 0),
  odds_rare         numeric(6, 2) NOT NULL CHECK (odds_rare >= 0),
  odds_epic         numeric(6, 2) NOT NULL CHECK (odds_epic >= 0),
  odds_legendary    numeric(6, 2) NOT NULL CHECK (odds_legendary >= 0),
  buyback_common    numeric(38, 10) NOT NULL DEFAULT 0 CHECK (buyback_common >= 0),
  buyback_rare      numeric(38, 10) NOT NULL DEFAULT 0 CHECK (buyback_rare >= 0),
  buyback_epic      numeric(38, 10) NOT NULL DEFAULT 0 CHECK (buyback_epic >= 0),
  buyback_legendary numeric(38, 10) NOT NULL DEFAULT 0 CHECK (buyback_legendary >= 0),
  image_url         text NOT NULL,
  sort_order        int  NOT NULL DEFAULT 0,
  is_active         boolean NOT NULL DEFAULT true,
  CHECK (odds_common + odds_rare + odds_epic + odds_legendary = 100)
);

-- Each pulled card remembers its tier and the exact buyback price at pull time, so a later config
-- edit can never change what an existing card is worth. 0 = not for sale (Free pack, retired value).
ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS source_tier text;
ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS buyback_cc numeric(38, 10) NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE user_cards ADD CONSTRAINT user_cards_buyback_nonneg CHECK (buyback_cc >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE user_cards DROP CONSTRAINT IF EXISTS user_cards_source_tier_check;
ALTER TABLE user_cards ADD CONSTRAINT user_cards_source_tier_check
  CHECK (source_tier IS NULL OR source_tier IN ('FREE', 'BRONZE', 'SILVER', 'GOLD', 'CRAFT', 'LEGACY'));

DROP TABLE IF EXISTS pack_catalog;

-- Tables created before buyback_common existed pick it up here (the CREATE above does not alter them).
ALTER TABLE pack_tiers ADD COLUMN IF NOT EXISTS buyback_common numeric(38, 10) NOT NULL DEFAULT 0;
