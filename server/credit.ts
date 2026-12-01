import type postgres from 'postgres'
import type { IncomingTransfer } from './canton'
import { BUYBACK_FUNDING_PCT, REVENUE_SPLIT } from './config'
import { movePlay } from './play'

export type Tx = postgres.TransactionSql

/**
 * Records a confirmed deposit for a user: payment row, the full amount added to the play balance
 * (no remainder is dropped), the weekly treasury split and the buyback pool share, all inside the
 * caller's transaction. Returns the credited $CC (exact string), or null when this tx_hash was
 * already recorded (idempotent).
 */
export async function creditDeposit(tx: Tx, userId: string, t: IncomingTransfer): Promise<string | null> {
  const inserted = await tx<{ amount: string }[]>`
    INSERT INTO payment_transactions (tx_hash, user_id, sender_address, memo, amount_cc, packs_credited, status)
    VALUES (${t.txHash}, ${userId}, ${t.senderAddress}, ${t.memo}, ${t.amountCc}::numeric, 0, 'CONFIRMED')
    ON CONFLICT (tx_hash) DO NOTHING
    RETURNING amount_cc::text AS amount`
  if (inserted.length === 0) return null

  const amount = inserted[0].amount
  await movePlay(tx, userId, amount, 'DEPOSIT', t.txHash)

  // Flow E: weekly revenue split (UTC weeks starting Monday). The buyback pool takes its share first;
  // the remainder (the protocol margin) is what splits 50/30/20 into treasury, prize pool and burn.
  await tx`
    WITH w AS (SELECT (date_trunc('week', timezone('utc', now())) AT TIME ZONE 'utc') AS starts_at)
    INSERT INTO treasury_epochs
      (starts_at, ends_at, total_cc_collected, treasury_cc, prize_pool_cc, buyback_burn_cc)
    SELECT w.starts_at, w.starts_at + interval '7 days', a.amt,
           k.kept * ${REVENUE_SPLIT.treasury} / 100,
           k.kept * ${REVENUE_SPLIT.prizePool} / 100,
           k.kept * ${REVENUE_SPLIT.buybackBurn} / 100
    FROM w, (SELECT ${t.amountCc}::numeric AS amt) a, (SELECT ${t.amountCc}::numeric * (100 - ${BUYBACK_FUNDING_PCT}::numeric) / 100 AS kept) k
    ON CONFLICT (starts_at, ends_at) DO UPDATE SET
      total_cc_collected = treasury_epochs.total_cc_collected + EXCLUDED.total_cc_collected,
      treasury_cc        = treasury_epochs.treasury_cc + EXCLUDED.treasury_cc,
      prize_pool_cc      = treasury_epochs.prize_pool_cc + EXCLUDED.prize_pool_cc,
      buyback_burn_cc    = treasury_epochs.buyback_burn_cc + EXCLUDED.buyback_burn_cc`

  // Instant-buyback budget: a fixed share of each deposit, so payouts can never exceed what was paid in.
  await tx`
    UPDATE buyback_pool
    SET balance_cc = balance_cc + ${t.amountCc}::numeric * ${BUYBACK_FUNDING_PCT}::numeric / 100,
        funded_total_cc = funded_total_cc + ${t.amountCc}::numeric * ${BUYBACK_FUNDING_PCT}::numeric / 100,
        updated_at = now()
    WHERE id = 1`

  return amount
}

/**
 * Links a Party ID to a user so later transfers from it are matched without a memo. Only an admin
 * does this (when assigning a parked deposit); players cannot link a wallet themselves. Refuses
 * (returns false) when another user already owns that Party ID.
 */
export async function setVerifiedWallet(tx: Tx, userId: string, party: string): Promise<boolean> {
  const rows = await tx`
    UPDATE users SET canton_wallet_address = ${party}
    WHERE id = ${userId}
      AND NOT EXISTS (SELECT 1 FROM users WHERE canton_wallet_address = ${party} AND id <> ${userId})
    RETURNING id`
  return rows.length > 0
}
