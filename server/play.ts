import type postgres from 'postgres'

type Tx = postgres.TransactionSql

export type PlayKind = 'DEPOSIT' | 'PACK_OPEN' | 'CRAFT_FEE' | 'CONVERT_FROM_VAULT' | 'LEGACY_MIGRATION' | 'DEV_GRANT'

/**
 * Adds a signed decimal to a player's play balance and records it in play_ledger. The caller must
 * already hold the player's row lock (SELECT ... FOR UPDATE) and must have checked the balance is
 * sufficient; the CHECK (>= 0) constraint is the backstop. Returns the new balance as an exact string.
 */
export async function movePlay(tx: Tx, userId: string, delta: string, kind: PlayKind, ref: string | null = null): Promise<string> {
  const [row] = await tx<{ balance: string }[]>`
    UPDATE users SET play_balance_cc = play_balance_cc + ${delta}::numeric
    WHERE id = ${userId}
    RETURNING play_balance_cc::text AS balance`
  await tx`
    INSERT INTO play_ledger (user_id, kind, amount_cc, balance_after_cc, ref)
    VALUES (${userId}, ${kind}, ${delta}::numeric, ${row.balance}::numeric, ${ref})`
  return row.balance
}
