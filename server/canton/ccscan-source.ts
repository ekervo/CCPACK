import type { IncomingTransfer, TransferPage, TransferSource } from './types'

/**
 * Live Canton Coin (CC) deposit feed backed by the ccscan REST API
 * (https://ccscan.xyz/api-docs/). Uses `GET /api/party/{party}/txs?detail=1`,
 * which returns every transaction the treasury party appears in, oldest-first
 * with the `after_seq` cursor.
 *
 * A row counts as a deposit when it is a settled `transfer` whose receiver list
 * contains the treasury party and whose sender is someone else. The transfer
 * `description` (the memo / reason a wallet attaches) carries the player's
 * deposit reference code.
 */

export interface CcscanConfig {
  baseUrl: string
  /** ccscan API key (`cck_...`). The API rejects anonymous calls with `account_required`. */
  apiKey: string | null
  treasuryPartyId: string
  /** On first run (no saved cursor) scan this far back; later runs resume from the saved seq. */
  backfillHours: number
}

const PAGE_LIMIT = 100
const MAX_PAGES_PER_CALL = 10
const MAX_BACKFILL_PAGES = 20
const REQUEST_TIMEOUT_MS = 15_000
const SCALE = 10
const UNIT = 10n ** BigInt(SCALE)

/** Deposit reference codes are 12 hex characters (see users.deposit_memo). */
const MEMO_RE = /\b[0-9A-F]{12}\b/i

type Rec = Record<string, unknown>

const asRecord = (v: unknown): Rec | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rec) : null)
const asString = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
const asNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Exact decimal string -> integer units of 1e-10. Never goes through a float for strings. */
function toUnits(value: unknown): bigint | null {
  const text = typeof value === 'number' && Number.isFinite(value) ? value.toFixed(SCALE) : typeof value === 'string' ? value.trim() : ''
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text)
  if (!m) return null
  const frac = (m[2] ?? '').padEnd(SCALE, '0').slice(0, SCALE)
  return BigInt(m[1]) * UNIT + BigInt(frac)
}

function fromUnits(units: bigint): string {
  const whole = units / UNIT
  const frac = (units % UNIT).toString().padStart(SCALE, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : `${whole}`
}

export class CcscanRequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export class CcscanTransferSource implements TransferSource {
  readonly name = 'ccscan'
  readonly persistCursor = true
  private readonly cfg: CcscanConfig

  constructor(cfg: CcscanConfig) {
    this.cfg = { ...cfg, baseUrl: cfg.baseUrl.replace(/\/+$/, '') }
  }

  async fetchIncomingTransfers(cursor: string | null): Promise<TransferPage> {
    return cursor === null ? this.initialScan() : this.scanForward(Number(cursor) || 0)
  }

  /** Oldest-first from a saved seq. Advances the cursor past rows that are not deposits too. */
  private async scanForward(afterSeq: number): Promise<TransferPage> {
    const transfers: IncomingTransfer[] = []
    let last = afterSeq

    for (let page = 0; page < MAX_PAGES_PER_CALL; page++) {
      const body = await this.getTxs({ after_seq: String(last) })
      const rows = this.rows(body)
      if (rows.length === 0) break
      for (const row of rows) {
        const seq = asNumber(row.seq)
        if (seq !== null && seq > last) last = seq
        const transfer = this.toDeposit(row)
        if (transfer) transfers.push(transfer)
      }
      if (rows.length < PAGE_LIMIT) break
    }
    return { transfers, nextCursor: String(last) }
  }

  /**
   * First run only: read newest-first back to the lookback cutoff so a deposit
   * sent just before the worker started is not missed, without crawling the
   * party's whole history. Safe to overlap: crediting is idempotent per tx.
   */
  private async initialScan(): Promise<TransferPage> {
    const cutoff = Date.now() - this.cfg.backfillHours * 3_600_000
    const collected: Rec[] = []
    let head = 0
    let before = 0

    for (let page = 0; page < MAX_BACKFILL_PAGES; page++) {
      let body: unknown
      try {
        body = await this.getTxs({ before_seq: String(before) })
      } catch (err) {
        // A party with no history yet is a normal fresh-treasury state.
        if (err instanceof CcscanRequestError && err.status === 404) break
        throw err
      }
      const rows = this.rows(body)
      if (rows.length === 0) break
      if (page === 0) head = asNumber(rows[0].seq) ?? 0

      let reachedCutoff = false
      for (const row of rows) {
        const at = Date.parse(asString(row.tx_date) ?? '')
        if (Number.isFinite(at) && at < cutoff) {
          reachedCutoff = true
          break
        }
        collected.push(row)
      }
      const nextBefore = asNumber(asRecord(body)?.next_before_seq)
      if (reachedCutoff || rows.length < PAGE_LIMIT || nextBefore === null) break
      before = nextBefore
    }

    const transfers = collected
      .reverse()
      .map((row) => this.toDeposit(row))
      .filter((t): t is IncomingTransfer => t !== null)
    return { transfers, nextCursor: String(head) }
  }

  private rows(body: unknown): Rec[] {
    const txs = asRecord(body)?.txs
    return Array.isArray(txs) ? txs.map(asRecord).filter((r): r is Rec => r !== null) : []
  }

  /** Converts one ccscan party-tx row into a deposit, or null when it is not an incoming payment. */
  private toDeposit(row: Rec): IncomingTransfer | null {
    if (row.tx_type !== 'transfer') return null

    const treasury = this.cfg.treasuryPartyId
    const transfer = asRecord(asRecord(row.detail)?.transfer)
    if (!transfer) return null

    // A transfer-instruction offer is not money until the treasury accepts it.
    const kind = asString(row.kind) ?? asString(transfer.transfer_kind)
    if (kind === 'create_transfer_instruction') return null

    const sender = asString(asRecord(transfer.sender)?.party)
    if (sender === treasury) return null

    const receivers = Array.isArray(transfer.receivers) ? transfer.receivers : []
    let total = 0n
    for (const r of receivers) {
      const rec = asRecord(r)
      if (rec && rec.party === treasury) total += toUnits(rec.amount) ?? 0n
    }
    if (total <= 0n) return null

    const eventId = asString(row.event_id)
    if (!eventId) return null

    const description =
      asString(transfer.description) ??
      asString(asRecord(transfer.meta)?.['splice.lfdecentralizedtrust.org/reason']) ??
      null

    return {
      txHash: eventId,
      senderAddress: sender,
      amountCc: fromUnits(total),
      // Players may write "CPACK 7682F8FFF28F"; pull the reference code out when present.
      memo: description ? (MEMO_RE.exec(description)?.[0].toUpperCase() ?? description.trim()) : null,
      confirmedAt: asString(row.tx_date) ?? new Date().toISOString(),
    }
  }

  private async getTxs(params: Record<string, string>): Promise<unknown> {
    const query = new URLSearchParams({ ...params, limit: String(PAGE_LIMIT), detail: '1' })
    const url = `${this.cfg.baseUrl}/api/party/${encodeURIComponent(this.cfg.treasuryPartyId)}/txs?${query}`
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (this.cfg.apiKey) headers.Authorization = `Bearer ${this.cfg.apiKey}`

    let res: Response
    try {
      res = await fetch(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    } catch (err) {
      throw new CcscanRequestError(0, `ccscan unreachable: ${err instanceof Error ? err.message : 'network error'}`)
    }

    if (res.ok) return (await res.json()) as unknown

    const detail = asString(asRecord(await res.json().catch(() => null))?.message) ?? res.statusText
    if (res.status === 429) {
      throw new CcscanRequestError(429, `ccscan rate limit hit, retry after ${res.headers.get('Retry-After') ?? '?'}s`)
    }
    if (res.status === 401 || detail.includes('account_required')) {
      throw new CcscanRequestError(res.status, 'ccscan rejected the API key. Set CANTON_EXPLORER_API_KEY to a valid key from ccscan.xyz/pricing.')
    }
    if (res.status === 503) throw new CcscanRequestError(503, 'ccscan index is still building, will retry')
    throw new CcscanRequestError(res.status, `ccscan error ${res.status}: ${detail}`)
  }
}
