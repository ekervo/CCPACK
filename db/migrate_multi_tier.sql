-- One-off, idempotent migration to the multi-tier $CC economy. Run after db/schema.sql.
--   1. every legacy pack credit becomes 10 $CC of play balance (the old fixed pack price);
--   2. cards pulled before tiers existed are tagged LEGACY and keep the buyback price they had.
-- Re-running does nothing: credits are zeroed and cards already have a source_tier.

BEGIN;

WITH old AS (
  SELECT id, pack_credits FROM users WHERE pack_credits > 0 FOR UPDATE
), moved AS (
  UPDATE users u
  SET play_balance_cc = u.play_balance_cc + o.pack_credits * 10, pack_credits = 0
  FROM old o
  WHERE u.id = o.id
  RETURNING u.id, o.pack_credits AS credits, u.play_balance_cc
)
INSERT INTO play_ledger (user_id, kind, amount_cc, balance_after_cc, ref)
SELECT id, 'LEGACY_MIGRATION', credits * 10, play_balance_cc, credits || ' legacy pack credit(s) at 10 $CC each'
FROM moved;

UPDATE user_cards uc
SET source_tier = 'LEGACY',
    buyback_cc  = CASE WHEN uc.source IN ('PREMIUM', 'CRAFT') AND uc.status = 'OWNED' THEN c.buyback_cc ELSE 0 END
FROM cards_catalog c
WHERE c.id = uc.card_id AND uc.source_tier IS NULL;

COMMIT;
