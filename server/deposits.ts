import { transferSource, type IncomingTransfer } from './canton'
import { DEPOSIT_POLL_MS } from './config'
import { creditDeposit } from './credit'
import { sql } from './db'

export type DepositOutcome = 'CREDITED' | 'DUPLICATE' | 'UNMATCHED' | 'INVALID'

export interface DepositResult {
  outcome: DepositOutcome
  txHash: string
  userId?: string
  /** $CC added to the play balance (exact decimal string). */
  creditedCc?: string
  matchedBy?: 'MEMO' | 'WALLET'
}

export interface WorkerSummary {
  fetched: number
  credited: number
  duplicates: number
  unmatched: number
  invalid: number
  /** Total $CC credited this run, as a plain number for logging. */
  creditedCc: number
}

const AMOUNT_RE = /^\d+(\.\d{1,10})?$/

/**
 * Credits one confirmed transfer. Idempotent on tx_hash: the UNIQUE constraint
 * plus INSERT ... ON CONFLICT DO NOTHING means a re-delivered transfer can
 * never credit twice, even across concurrent workers or restarts. The payment
 * row, the credit increment and the treasury accounting commit together.
 *
 * Who gets the credit, in priority order:
 *   1. the 12-hex memo code in the transfer description;
 *   2. a wallet an admin linked to the sending Party ID (only set when an admin
 *      assigns a parked deposit and chooses to remember the wallet);
 *   3. nobody: the transfer is parked in unmatched_deposits for admin review.
 */
export async function processTransfer(t: IncomingTransfer): Promise<DepositResult> {
  const txHash = t.txHash
  if (!txHash || !AMOUNT_RE.test(t.amountCc) || Number(t.amountCc) <= 0) {
    return { outcome: 'INVALID', txHash }
  }
  const memo = t.memo?.trim().toUpperCase() || null

  return sql.begin(async (tx): Promise<DepositResult> => {
    // A parked transfer is only ever resolved by an admin, never re-matched automatically.
    const [parkedRow] = await tx`SELECT 1 FROM unmatched_deposits WHERE tx_hash = ${txHash}`
    if (parkedRow) return { outcome: 'DUPLICATE', txHash }

    let userId: string | undefined
    let matchedBy: DepositResult['matchedBy']
    if (memo) {
      const [row] = await tx<{ id: string }[]>`SELECT id FROM users WHERE deposit_memo = ${memo}`
      if (row) {
        userId = row.id
        matchedBy = 'MEMO'
      }
    }

    if (!userId && t.senderAddress) {
      const [row] = await tx<{ id: string }[]>`SELECT id FROM users WHERE canton_wallet_address = ${t.senderAddress}`
      if (row) {
        userId = row.id
        matchedBy = 'WALLET'
      }
    }

    if (!userId) {
      const parked = await tx`
        INSERT INTO unmatched_deposits (tx_hash, sender_address, memo, amount_cc)
        VALUES (${txHash}, ${t.senderAddress}, ${t.memo}, ${t.amountCc}::numeric)
        ON CONFLICT (tx_hash) DO NOTHING
        RETURNING tx_hash`
      return { outcome: parked.length > 0 ? 'UNMATCHED' : 'DUPLICATE', txHash }
    }

    const credited = await creditDeposit(tx, userId, t)
    if (credited === null) return { outcome: 'DUPLICATE', txHash, userId }
    return { outcome: 'CREDITED', txHash, userId, creditedCc: credited, matchedBy }
  })
}

let memoryCursor: string | null = null

async function loadCursor(): Promise<string | null> {
  if (!transferSource.persistCursor) return memoryCursor
  const [row] = await sql<{ cursor: string }[]>`SELECT cursor FROM worker_cursors WHERE name = ${transferSource.name}`
  return row?.cursor ?? null
}

async function saveCursor(cursor: string | null): Promise<void> {
  if (cursor === null) return
  if (!transferSource.persistCursor) {
    memoryCursor = cursor
    return
  }
  await sql`
    INSERT INTO worker_cursors (name, cursor) VALUES (${transferSource.name}, ${cursor})
    ON CONFLICT (name) DO UPDATE SET cursor = EXCLUDED.cursor, updated_at = now()`
}

async function pollOnce(): Promise<WorkerSummary> {
  const summary: WorkerSummary = { fetched: 0, credited: 0, duplicates: 0, unmatched: 0, invalid: 0, creditedCc: 0 }
  let cursor = await loadCursor()

  for (let page = 0; page < 20; page++) {
    const { transfers, nextCursor } = await transferSource.fetchIncomingTransfers(cursor)
    for (const transfer of transfers) {
      summary.fetched++
      const result = await processTransfer(transfer)
      if (result.outcome === 'CREDITED') {
        summary.credited++
        summary.creditedCc += Number(result.creditedCc ?? 0)
      } else if (result.outcome === 'DUPLICATE') summary.duplicates++
      else if (result.outcome === 'UNMATCHED') summary.unmatched++
      else summary.invalid++
    }
    // Advance the cursor only after the whole page is processed (at-least-once, idempotent).
    // This also moves past pages that held no deposits, so they are not re-read forever.
    const advanced = nextCursor !== null && nextCursor !== cursor
    if (advanced) await saveCursor(nextCursor)
    cursor = nextCursor
    if (transfers.length === 0 || !advanced) break
  }
  return summary
}

// Runs are serialized so a manual trigger and the timer never overlap.
let chain: Promise<unknown> = Promise.resolve()

export function runDepositWorkerOnce(): Promise<WorkerSummary> {
  const run = chain.then(pollOnce)
  chain = run.catch(() => undefined)
  return run
}

export function startDepositWorker(): void {
  setInterval(() => {
    runDepositWorkerOnce().catch((err: unknown) => console.error('[deposits] poll failed', err))
  }, DEPOSIT_POLL_MS)
  console.log(`[deposits] worker started (source: ${transferSource.name}, every ${DEPOSIT_POLL_MS}ms, deposits go to the play balance)`)
}
