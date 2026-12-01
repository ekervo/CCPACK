import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { ADMIN_TOKEN } from './config'
import { creditDeposit, setVerifiedWallet } from './credit'
import { sql } from './db'
import { ApiError } from './errors'

const sha = (v: string) => createHash('sha256').update(v).digest()

export function requireAdmin(req: IncomingMessage): void {
  if (!ADMIN_TOKEN) throw new ApiError(503, 'ADMIN_DISABLED', 'ADMIN_TOKEN is not configured on the server.')
  const header = req.headers.authorization ?? ''
  const given = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!given || !timingSafeEqual(sha(given), sha(ADMIN_TOKEN))) {
    throw new ApiError(401, 'ADMIN_UNAUTHORIZED', 'Invalid admin token')
  }
}

export type ReviewStatus = 'PENDING' | 'RESOLVED' | 'REJECTED'

export interface UnmatchedDeposit {
  txHash: string
  senderAddress: string | null
  memo: string | null
  amountCc: string
  status: ReviewStatus
  note: string | null
  resolvedUserId: string | null
  createdAt: string
  resolvedAt: string | null
}

interface Row {
  tx_hash: string
  sender_address: string | null
  memo: string | null
  amount_cc: string
  status: ReviewStatus
  note: string | null
  resolved_user_id: string | null
  created_at: Date
  resolved_at: Date | null
}

const toDto = (r: Row): UnmatchedDeposit => ({
  txHash: r.tx_hash,
  senderAddress: r.sender_address,
  memo: r.memo,
  amountCc: r.amount_cc,
  status: r.status,
  note: r.note,
  resolvedUserId: r.resolved_user_id,
  createdAt: r.created_at.toISOString(),
  resolvedAt: r.resolved_at ? r.resolved_at.toISOString() : null,
})

export async function listUnmatched(status: ReviewStatus): Promise<UnmatchedDeposit[]> {
  const rows = await sql<Row[]>`
    SELECT tx_hash, sender_address, memo, amount_cc::text, status, note, resolved_user_id, created_at, resolved_at
    FROM unmatched_deposits WHERE status = ${status}
    ORDER BY created_at DESC LIMIT 100`
  return rows.map(toDto)
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Credits a parked deposit to a player (identified by memo code or user id)
 * and, when asked, links the sending Party ID to that player so future
 * deposits from it are matched automatically. All-or-nothing in one transaction.
 */
export async function assignUnmatched(
  txHash: string,
  userRef: string,
  linkWallet: boolean,
): Promise<{ creditedCc: string; userId: string; walletLinked: boolean }> {
  return sql.begin(async (tx) => {
    const [row] = await tx<Row[]>`
      SELECT tx_hash, sender_address, memo, amount_cc::text, status, note, resolved_user_id, created_at, resolved_at
      FROM unmatched_deposits WHERE tx_hash = ${txHash} FOR UPDATE`
    if (!row) throw new ApiError(404, 'NOT_FOUND', 'Unknown deposit')
    if (row.status !== 'PENDING') throw new ApiError(409, 'ALREADY_REVIEWED', `Deposit already ${row.status.toLowerCase()}`)

    const ref = userRef.trim()
    const [user] = UUID_RE.test(ref)
      ? await tx<{ id: string }[]>`SELECT id FROM users WHERE id = ${ref}`
      : await tx<{ id: string }[]>`SELECT id FROM users WHERE deposit_memo = ${ref.toUpperCase()}`
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'No player with that memo code or id')

    const credited = await creditDeposit(tx, user.id, {
      txHash: row.tx_hash,
      senderAddress: row.sender_address,
      amountCc: row.amount_cc,
      memo: row.memo,
      confirmedAt: row.created_at.toISOString(),
    })
    if (credited === null) throw new ApiError(409, 'ALREADY_CREDITED', 'This transaction was already credited')

    const walletLinked = linkWallet && row.sender_address ? await setVerifiedWallet(tx, user.id, row.sender_address) : false

    await tx`
      UPDATE unmatched_deposits
      SET status = 'RESOLVED', resolved_user_id = ${user.id}, resolved_at = now()
      WHERE tx_hash = ${txHash}`
    return { creditedCc: credited, userId: user.id, walletLinked }
  })
}

export async function rejectUnmatched(txHash: string, note: string | null): Promise<void> {
  const rows = await sql`
    UPDATE unmatched_deposits
    SET status = 'REJECTED', resolved_at = now(), note = ${note}
    WHERE tx_hash = ${txHash} AND status = 'PENDING'
    RETURNING tx_hash`
  if (rows.length === 0) throw new ApiError(404, 'NOT_FOUND', 'No pending deposit with that hash')
}
