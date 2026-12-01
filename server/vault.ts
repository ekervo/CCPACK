import { BUYBACK_FUNDING_PCT, MIN_WITHDRAW_CC, TREASURY_PARTY_ID } from './config'
import { sql } from './db'
import { ApiError } from './errors'
import { movePlay } from './play'

const AMOUNT_RE = /^\d+(\.\d{1,10})?$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Canton Party ID: `<hint>::1220<64 hex>` (the fingerprint is a SHA-256 multihash), at most 185 characters. */
const PARTY_ID_RE = /^[A-Za-z0-9._-]{1,115}::1220[0-9a-fA-F]{64}$/

/** Strict check on a withdrawal destination. Never accepts the treasury itself. */
function parseDestination(raw: unknown): string {
  const party = typeof raw === 'string' ? raw.trim() : ''
  if (!PARTY_ID_RE.test(party)) {
    throw new ApiError(
      400,
      'BAD_PARTY_ID',
      'Enter the full Canton Party ID (name::1220 followed by 64 hex characters). Shortened IDs with "..." are not accepted.',
    )
  }
  if (TREASURY_PARTY_ID && party.toLowerCase() === TREASURY_PARTY_ID.trim().toLowerCase()) {
    throw new ApiError(400, 'TREASURY_DESTINATION', 'That is the treasury address. Enter your own wallet Party ID.')
  }
  return party
}

export type WithdrawalStatus = 'PENDING' | 'PAID' | 'REJECTED'

interface WithdrawalRow {
  id: string
  destination_party_id: string
  amount_cc: string
  status: WithdrawalStatus
  tx_hash: string | null
  admin_note: string | null
  created_at: Date
  processed_at: Date | null
  player?: string
}

const COLUMNS = sql`id, destination_party_id, amount_cc::text AS amount_cc, status, tx_hash, admin_note, created_at, processed_at`

function mapWithdrawal(r: WithdrawalRow) {
  return {
    id: r.id,
    destinationPartyId: r.destination_party_id,
    amountCc: r.amount_cc,
    status: r.status,
    txHash: r.tx_hash,
    adminNote: r.admin_note,
    createdAt: r.created_at.toISOString(),
    processedAt: r.processed_at ? r.processed_at.toISOString() : null,
    player: r.player ?? null,
  }
}

function parseAmount(raw: unknown): string {
  const amount = typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
  if (!AMOUNT_RE.test(amount) || Number(amount) <= 0) {
    throw new ApiError(400, 'BAD_AMOUNT', 'Enter an amount in $CC, for example 12.5')
  }
  return amount
}

const trim = (v: string) => (v.includes('.') ? v.replace(/0+$/, '').replace(/\.$/, '') : v)

/** Everything the vault card needs: balance, rules, a suggested destination and recent requests. */
export async function getVault(userId: string) {
  const [u] = await sql<{ balance: string; last_destination: string | null }[]>`
    SELECT cc_balance::text AS balance,
           (SELECT destination_party_id FROM withdrawals WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 1) AS last_destination
    FROM users WHERE id = ${userId}`
  if (!u) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found')
  const history = await sql<WithdrawalRow[]>`
    SELECT ${COLUMNS} FROM withdrawals WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 10`
  return {
    balanceCc: u.balance,
    minWithdrawCc: MIN_WITHDRAW_CC,
    /** The last Party ID this player withdrew to, offered as a convenience. Never trusted. */
    suggestedPartyId: u.last_destination,
    history: history.map(mapWithdrawal),
  }
}

/**
 * Takes the amount out of the vault balance and opens a PENDING request. The player row is
 * locked first, so two submits at once cannot both pass the balance check; the unique index on
 * (user, PENDING) is the last line of defence. Nothing is sent on-chain: an admin pays manually.
 */
export async function requestWithdrawal(userId: string, rawAmount: unknown, rawDestination: unknown) {
  const amount = parseAmount(rawAmount)
  const destination = parseDestination(rawDestination)

  return sql.begin(async (tx) => {
    const [u] = await tx<{ meets_min: boolean; enough: boolean }[]>`
      SELECT (${amount}::numeric >= ${MIN_WITHDRAW_CC}::numeric) AS meets_min,
             (cc_balance >= ${amount}::numeric) AS enough
      FROM users WHERE id = ${userId} FOR UPDATE`
    if (!u) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found')
    if (!u.meets_min) {
      throw new ApiError(400, 'BELOW_MINIMUM', `The minimum withdrawal is ${trim(MIN_WITHDRAW_CC)} $CC.`)
    }
    const [open] = await tx`SELECT 1 FROM withdrawals WHERE user_id = ${userId} AND status = 'PENDING'`
    if (open) throw new ApiError(409, 'PENDING_EXISTS', 'You already have a withdrawal waiting to be paid.')
    if (!u.enough) throw new ApiError(409, 'INSUFFICIENT_BALANCE', 'Your vault balance is lower than that amount.')

    const [bal] = await tx<{ balance: string }[]>`
      UPDATE users SET cc_balance = cc_balance - ${amount}::numeric WHERE id = ${userId}
      RETURNING cc_balance::text AS balance`
    const [row] = await tx<WithdrawalRow[]>`
      INSERT INTO withdrawals (user_id, destination_party_id, amount_cc)
      VALUES (${userId}, ${destination}, ${amount}::numeric)
      RETURNING ${COLUMNS}`
    await tx`
      INSERT INTO cc_ledger (user_id, kind, amount_cc, balance_after_cc, withdrawal_id)
      VALUES (${userId}, 'WITHDRAWAL', ${amount}::numeric, ${bal.balance}::numeric, ${row.id})`
    return { withdrawal: mapWithdrawal(row), balanceCc: bal.balance }
  })
}

/**
 * Moves vault $CC into the play balance, where it can be spent on packs and crafting (but no longer
 * withdrawn). The $CC never leaves the treasury, so the buyback pool is topped up by the same share a
 * deposit would add: otherwise packs bought this way could be sold back without funding their own
 * buybacks. Locks the player first, then the pool (the same order every other path uses).
 */
export async function convertToPlay(userId: string, rawAmount: unknown) {
  const amount = parseAmount(rawAmount)

  return sql.begin(async (tx) => {
    const [u] = await tx<{ enough: boolean }[]>`
      SELECT (cc_balance >= ${amount}::numeric) AS enough FROM users WHERE id = ${userId} FOR UPDATE`
    if (!u) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found')
    if (!u.enough) throw new ApiError(409, 'INSUFFICIENT_BALANCE', 'Your vault balance is lower than that amount.')

    const [vault] = await tx<{ balance: string }[]>`
      UPDATE users SET cc_balance = cc_balance - ${amount}::numeric
      WHERE id = ${userId} RETURNING cc_balance::text AS balance`
    const playBalance = await movePlay(tx, userId, amount, 'CONVERT_FROM_VAULT')
    await tx`
      UPDATE buyback_pool
      SET balance_cc = balance_cc + ${amount}::numeric * ${BUYBACK_FUNDING_PCT}::numeric / 100,
          funded_total_cc = funded_total_cc + ${amount}::numeric * ${BUYBACK_FUNDING_PCT}::numeric / 100,
          updated_at = now()
      WHERE id = 1`
    await tx`
      INSERT INTO cc_ledger (user_id, kind, amount_cc, balance_after_cc)
      VALUES (${userId}, 'PLAY_CONVERSION', ${amount}::numeric, ${vault.balance}::numeric)`
    return { convertedCc: amount, balanceCc: vault.balance, playBalanceCc: playBalance }
  })
}

// ---------------------------------------------------------------------------
// Admin (payouts are executed by hand from the treasury wallet, then recorded here)
// ---------------------------------------------------------------------------

export async function listWithdrawals(status: WithdrawalStatus) {
  const rows = await sql<WithdrawalRow[]>`
    SELECT ${COLUMNS}, 'Player ' || upper(left(user_id::text, 4)) AS player
    FROM withdrawals WHERE status = ${status}
    ORDER BY created_at ${status === 'PENDING' ? sql`ASC` : sql`DESC`} LIMIT 100`
  return rows.map(mapWithdrawal)
}

/** Locks the player first, then the request (same order as the player-facing paths), and returns it if still PENDING. */
async function lockPending(tx: typeof sql, id: string): Promise<{ userId: string; row: WithdrawalRow }> {
  if (!UUID_RE.test(id)) throw new ApiError(400, 'BAD_ID', 'Invalid withdrawal id')
  const [owner] = await tx<{ user_id: string }[]>`SELECT user_id FROM withdrawals WHERE id = ${id}`
  if (!owner) throw new ApiError(404, 'NOT_FOUND', 'Withdrawal not found')
  await tx`SELECT 1 FROM users WHERE id = ${owner.user_id} FOR UPDATE`
  const [row] = await tx<WithdrawalRow[]>`SELECT ${COLUMNS} FROM withdrawals WHERE id = ${id} FOR UPDATE`
  if (row.status !== 'PENDING') throw new ApiError(409, 'ALREADY_PROCESSED', `This withdrawal is already ${row.status.toLowerCase()}.`)
  return { userId: owner.user_id, row }
}

export async function markWithdrawalPaid(id: string, rawTxHash: string | null, rawNote: string | null) {
  const txHash = rawTxHash?.trim() ? rawTxHash.trim().slice(0, 200) : null
  const note = rawNote?.trim() ? rawNote.trim().slice(0, 300) : null
  try {
    return await sql.begin(async (tx) => {
      await lockPending(tx as unknown as typeof sql, id)
      const [row] = await tx<WithdrawalRow[]>`
        UPDATE withdrawals SET status = 'PAID', tx_hash = ${txHash}, admin_note = ${note}, processed_at = now()
        WHERE id = ${id} RETURNING ${COLUMNS}`
      return mapWithdrawal(row)
    })
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      throw new ApiError(409, 'TX_REUSED', 'That transaction hash is already recorded for another withdrawal.')
    }
    throw err
  }
}

/** Rejects a request and puts the whole amount back into the vault balance, atomically. */
export async function rejectWithdrawal(id: string, rawNote: string | null) {
  const note = rawNote?.trim() ? rawNote.trim().slice(0, 300) : null
  return sql.begin(async (tx) => {
    const { userId, row } = await lockPending(tx as unknown as typeof sql, id)
    const [bal] = await tx<{ balance: string }[]>`
      UPDATE users SET cc_balance = cc_balance + ${row.amount_cc}::numeric WHERE id = ${userId}
      RETURNING cc_balance::text AS balance`
    const [updated] = await tx<WithdrawalRow[]>`
      UPDATE withdrawals SET status = 'REJECTED', admin_note = ${note}, processed_at = now()
      WHERE id = ${id} RETURNING ${COLUMNS}`
    await tx`
      INSERT INTO cc_ledger (user_id, kind, amount_cc, balance_after_cc, withdrawal_id)
      VALUES (${userId}, 'WITHDRAWAL_REFUND', ${row.amount_cc}::numeric, ${bal.balance}::numeric, ${id})`
    return { withdrawal: mapWithdrawal(updated), refundedCc: row.amount_cc }
  })
}
