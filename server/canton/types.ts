/** One incoming $CC transfer to the project treasury, as reported by a chain source. */
export interface IncomingTransfer {
  /** Unique transaction / update id on Canton. Used as the idempotency key. */
  txHash: string
  senderAddress: string | null
  /** Exact decimal string, e.g. "25.5". Never a JS float. */
  amountCc: string
  /** Reference code the payer put in the transfer memo. */
  memo: string | null
  confirmedAt: string
}

export interface TransferPage {
  transfers: IncomingTransfer[]
  /** Opaque cursor to pass to the next call. */
  nextCursor: string | null
}

/**
 * Adapter between the deposit worker and a Canton data source (Scan API,
 * explorer, or the mock). Implementations must return only CONFIRMED
 * transfers to the treasury, oldest first.
 */
export interface TransferSource {
  readonly name: string
  /** false for sources whose cursor is only valid for the current process (the mock). */
  readonly persistCursor: boolean
  fetchIncomingTransfers(cursor: string | null): Promise<TransferPage>
}
