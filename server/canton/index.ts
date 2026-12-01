import { CANTON_BACKFILL_HOURS, CANTON_EXPLORER_API_KEY, CANTON_EXPLORER_API_URL, CANTON_SOURCE, TREASURY_PARTY_ID } from '../config'
import { CcscanTransferSource } from './ccscan-source'
import { mockSource } from './mock-source'
import type { TransferSource } from './types'

/**
 * Picks the deposit source. `CANTON_SOURCE=ccscan|mock` wins; otherwise the
 * live ccscan feed is used as soon as TREASURY_PARTY_ID is set, and the mock
 * is used until then.
 */
function selectSource(): TransferSource {
  const kind = CANTON_SOURCE ?? (TREASURY_PARTY_ID ? 'ccscan' : 'mock')

  if (kind === 'mock') return mockSource
  if (kind === 'ccscan') {
    if (!TREASURY_PARTY_ID) throw new Error('CANTON_SOURCE=ccscan needs TREASURY_PARTY_ID (the treasury wallet Party ID).')
    if (!CANTON_EXPLORER_API_KEY) {
      console.warn('[canton] CANTON_EXPLORER_API_KEY is not set. ccscan rejects anonymous requests, so deposits will not be read until you add a key.')
    }
    return new CcscanTransferSource({
      baseUrl: CANTON_EXPLORER_API_URL,
      apiKey: CANTON_EXPLORER_API_KEY,
      treasuryPartyId: TREASURY_PARTY_ID,
      backfillHours: CANTON_BACKFILL_HOURS,
    })
  }
  throw new Error(`CANTON_SOURCE="${kind}" is not supported. Use "ccscan" or "mock".`)
}

export const transferSource = selectSource()
export { mockSource }
export type { IncomingTransfer, TransferSource } from './types'
