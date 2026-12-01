import { randomBytes } from 'node:crypto'
import type { IncomingTransfer, TransferPage, TransferSource } from './types'

interface QueuedTransfer extends IncomingTransfer {
  seq: number
}

/**
 * In-memory stand-in for the Canton transfer feed. The dev "simulate deposit"
 * endpoint pushes transfers here; the worker reads them like it would from a
 * real source. Replace with a Scan / explorer adapter later.
 */
export class MockTransferSource implements TransferSource {
  readonly name = 'mock'
  readonly persistCursor = false
  private seq = 0
  private queue: QueuedTransfer[] = []

  /** Queue a transfer. Pass txHash to re-deliver the same transfer (duplicate test). */
  push(input: { amountCc: string; memo: string | null; senderAddress?: string | null; txHash?: string }): IncomingTransfer {
    const transfer: IncomingTransfer = {
      txHash: input.txHash ?? `mock_${randomBytes(16).toString('hex')}`,
      senderAddress: input.senderAddress ?? null,
      amountCc: input.amountCc,
      memo: input.memo,
      confirmedAt: new Date().toISOString(),
    }
    this.queue.push({ ...transfer, seq: ++this.seq })
    if (this.queue.length > 500) this.queue.splice(0, this.queue.length - 500)
    return transfer
  }

  fetchIncomingTransfers(cursor: string | null): Promise<TransferPage> {
    const after = cursor ? Number(cursor) : 0
    const fresh = this.queue.filter((t) => t.seq > after)
    const last = fresh[fresh.length - 1]
    return Promise.resolve({
      transfers: fresh.map(({ seq: _seq, ...transfer }) => transfer),
      nextCursor: last ? String(last.seq) : cursor,
    })
  }
}

export const mockSource = new MockTransferSource()
