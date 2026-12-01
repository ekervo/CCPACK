-- Canton Pack ($CPACK) catalog seed. Idempotent: safe to run on every deploy.
--
-- 12 original Canton cyber-beast and vault-guardian cards. Target drop rates per single roll, total weight 10000:
--   COMMON    70%  : 5 cards  (1400 each)
--   RARE      22%  : 3 cards  (734 + 733 + 733)
--   EPIC       7%  : 2 cards  (350 each)
--   LEGENDARY  1%  : 2 cards  (50 each)
--
-- Artwork: every card and pack points at its own file under public/cards/. A missing file is
-- fine: the UI draws a branded fallback instead (see src/components/CardArt.tsx).
--
-- buyback_cc (what the treasury pays for one copy): COMMON 0, RARE 0.3, EPIC 1.2, LEGENDARY 6.
-- Selling every card of a premium pack pays about 1.2 $CC on average against 2 $CC funded
-- (retired catalog values; live prices come from pack_tiers). GET /admin/buyback re-checks the economy.

BEGIN;

-- Anything not listed below is retired. Rows stay in place so cards players already own keep
-- a valid foreign key, but retired cards can no longer drop or be crafted into.
UPDATE cards_catalog SET is_active = false;

INSERT INTO cards_catalog (id, name, description, rarity, drop_weight, power_score, image_url, buyback_cc) VALUES
  -- COMMON
  ('cpack_relay_node', 'Relay Hound', 'A cable-furred scout hound that sniffs out the fastest route between nodes.',        'COMMON',    1400,  10, '/cards/card_common_relay_01.png',        0),
  ('cpack_ledger_runner', 'Ledger Fox', 'A quick-witted fox that keeps a running tally of every block it crosses.',     'COMMON',    1400,  12, '/cards/card_common_ledger_02.png',       0),
  ('cpack_packet_scout', 'Packet Moth', 'A glass-winged moth drawn to the glow of unconfirmed transactions.',      'COMMON',    1400,  14, '/cards/card_common_packet_03.png',       0),
  ('cpack_firewall_cadet', 'Firewall Tortoise', 'An armored tortoise whose shell turns away anything unsigned.',    'COMMON',    1400,  16, '/cards/card_common_firewall_04.png',     0),
  ('cpack_gas_tinkerer', 'Gas Gecko', 'A tiny gecko that skims spare fuel from idle circuits.',      'COMMON',    1400,  18, '/cards/card_common_gas_05.png',          0),
  -- RARE
  ('cpack_node_guardian', 'Node Guardian', 'A silver-plated warden that stands watch at a validator''s gate.',     'RARE',       734,  45, '/cards/card_rare_guardian_06.png',       0.3),
  ('cpack_cipher_alchemist', 'Cipher Serpent', 'A coiled serpent whose scales rewrite themselves into unbreakable keys.',  'RARE',       733,  52, '/cards/card_rare_cipher_07.png',         0.3),
  ('cpack_sync_sentinel', 'Sync Sentinel', 'A tireless sentinel that keeps every domain in step.',     'RARE',       733,  60, '/cards/card_rare_sentinel_08.png',       0.3),
  -- EPIC
  ('cpack_shadow_validator', 'Shadow Validator', 'A phantom stalker that signs in the dark and is never late to consensus.',  'EPIC',       350, 120, '/cards/card_epic_validator_09.png',       1.2),
  ('cpack_diamond_hand', 'Diamond Stag', 'A crystal-antlered stag that holds its ground, whatever the market does.',      'EPIC',       350, 150, '/cards/card_epic_diamond_10.png',         1.2),
  -- LEGENDARY
  ('cpack_vault_keeper', 'Vault Keeper', 'The ancient guardian of the deepest vault, sealed in obsidian and violet light.',      'LEGENDARY',   50, 300, '/cards/card_legendary_vault_11.png',      6),
  ('cpack_cc_jackpot', 'Canton Leviathan', 'A network-sized beast whose tide carries the whole ledger.',        'LEGENDARY',   50, 400, '/cards/card_legendary_canton_12.png',     6)
ON CONFLICT (id) DO UPDATE SET
  name        = EXCLUDED.name,
  description = EXCLUDED.description,
  rarity      = EXCLUDED.rarity,
  drop_weight = EXCLUDED.drop_weight,
  power_score = EXCLUDED.power_score,
  image_url   = EXCLUDED.image_url,
  buyback_cc  = EXCLUDED.buyback_cc,
  is_active   = true;

-- Retired cards that players still hold are bought back at the same conservative prices.
UPDATE cards_catalog
SET buyback_cc = CASE rarity WHEN 'RARE' THEN 0.3 WHEN 'EPIC' THEN 1.2 WHEN 'LEGENDARY' THEN 6 ELSE 0 END
WHERE NOT is_active;

-- Pack tiers. 65% of every deposit funds the buyback pool, and each paid tier is tuned so that selling EVERY
-- card of a pack pays on average 55-58% of the pack price, leaving the pool a built-in buffer.
-- GET /admin/buyback recomputes this per tier (expected payout, share of price, pool share, jackpot) from these rows.
--
--   tier    price  odds per card C/R/E/L        guarantee  buyback C/R/E/L          jackpot    expected payout
--   BRONZE    30   84.47/14.41/0.85/0.27        Rare+      1 / 9 / 26 / 65          2.17x      ~56.5% of price
--   SILVER   100   83.03/15.29/1.20/0.48        Rare+      2 / 30 / 85 / 225        2.25x      ~56.5% of price
--   GOLD     300   78.90/19.20/1.30/0.60        Rare+      5 / 85 / 240 / 670       2.23x      ~56.5% of price
--   FREE       0   70/22/7/1                    none       0 / 0 / 0 / 0            nothing is ever bought back
--
-- The requested scale (Gold Common ~10, guaranteed Epic) cannot meet a 55-58% payout: the guaranteed card plus four
-- Commons alone would already cost 90%+ of the price, so Gold guarantees a Rare and Silver and Gold Commons are lower.
INSERT INTO pack_tiers
  (tier, name, description, price_cc, cards_per_pack, min_rarity, odds_common, odds_rare, odds_epic, odds_legendary,
   buyback_common, buyback_rare, buyback_epic, buyback_legendary, image_url, sort_order)
VALUES
  ('BRONZE', 'Bronze Pack', 'The entry pack: five cards with at least one Rare or better. A Legendary pays a jackpot.',
   30, 5, 'RARE', 84.47, 14.41, 0.85, 0.27, 1, 9, 26, 65, '/cards/pack_bronze_cpack.png', 1),
  ('SILVER', 'Silver Pack', 'Stronger Epic and Legendary odds and a higher buyback on every card.',
   100, 5, 'RARE', 83.03, 15.29, 1.20, 0.48, 2, 30, 85, 225, '/cards/pack_silver_cpack.png', 2),
  ('GOLD', 'Gold Pack', 'The high-stakes pack: the best Rare odds and boosted Legendary odds, with jackpots over 2x the price.',
   300, 5, 'RARE', 78.90, 19.20, 1.30, 0.60, 5, 85, 240, 670, '/cards/pack_gold_cpack.png', 3),
  ('FREE', 'Free Pack', 'Earned by winning matches. Keep the cards or craft them up.',
   0, 5, NULL, 70, 22, 7, 1, 0, 0, 0, 0, '/cards/pack_free_cpack.png', 4)
ON CONFLICT (tier) DO UPDATE SET
  name = EXCLUDED.name, description = EXCLUDED.description, price_cc = EXCLUDED.price_cc,
  cards_per_pack = EXCLUDED.cards_per_pack, min_rarity = EXCLUDED.min_rarity,
  odds_common = EXCLUDED.odds_common, odds_rare = EXCLUDED.odds_rare, odds_epic = EXCLUDED.odds_epic,
  odds_legendary = EXCLUDED.odds_legendary, buyback_common = EXCLUDED.buyback_common,
  buyback_rare = EXCLUDED.buyback_rare, buyback_epic = EXCLUDED.buyback_epic,
  buyback_legendary = EXCLUDED.buyback_legendary,
  image_url = EXCLUDED.image_url, sort_order = EXCLUDED.sort_order, is_active = true;

COMMIT;

-- Quick check: effective drop rate per rarity (active cards only).
CREATE OR REPLACE VIEW v_drop_rates AS
SELECT
  rarity,
  count(*)                                                   AS cards,
  sum(drop_weight)                                           AS total_weight,
  round(100.0 * sum(drop_weight) / sum(sum(drop_weight)) OVER (), 2) AS drop_pct
FROM cards_catalog
WHERE is_active
GROUP BY rarity
ORDER BY min(power_score);
