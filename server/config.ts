const positiveInt = (raw: string | undefined, fallback: number) => {
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 ? n : fallback
}

const decimal = (raw: string | undefined, fallback: string) =>
  raw && /^\d+(\.\d{1,10})?$/.test(raw) && Number(raw) > 0 ? raw : fallback

/** Fee for one craft, in $CC taken from the play balance. */
export const CRAFT_FEE_CC = decimal(process.env.CRAFT_FEE_CC, '10')

const optional = (raw: string | undefined) => raw?.trim() || null

/** Canton Party ID of the treasury wallet that receives $CC deposits. Never defaulted. */
export const TREASURY_PARTY_ID = optional(process.env.TREASURY_PARTY_ID)

/** Base URL of the explorer API used to read incoming transfers. */
export const CANTON_EXPLORER_API_URL = optional(process.env.CANTON_EXPLORER_API_URL) ?? 'https://ccscan.xyz'

/** Explorer API key. ccscan requires one (free account) even for reads. */
export const CANTON_EXPLORER_API_KEY = optional(process.env.CANTON_EXPLORER_API_KEY)

/** Explicit source override: `ccscan` or `mock`. Unset = ccscan when TREASURY_PARTY_ID is set, else mock. */
export const CANTON_SOURCE = optional(process.env.CANTON_SOURCE)

/** How far back the first live poll looks for deposits made just before the worker started. */
export const CANTON_BACKFILL_HOURS = Math.min(168, Math.max(1, positiveInt(process.env.CANTON_BACKFILL_HOURS, 24)))


/** Smallest vault withdrawal, in $CC. */
export const MIN_WITHDRAW_CC = decimal(process.env.MIN_WITHDRAW_CC, '5')

/** Bearer token for /admin endpoints. Unset disables them. */
export const ADMIN_TOKEN = optional(process.env.ADMIN_TOKEN)

export const DEPOSIT_POLL_MS = Math.max(1000, positiveInt(process.env.DEPOSIT_POLL_MS, 5000))

/** Share of every deposit and vault conversion that funds the instant-buyback pool. The rest is the protocol margin. */
export const BUYBACK_FUNDING_PCT = Math.min(100, positiveInt(process.env.BUYBACK_FUNDING_PCT, 65))

/** Weekly revenue split (Flow E). Must sum to 100. */
export const REVENUE_SPLIT = { treasury: 50, prizePool: 30, buybackBurn: 20 } as const
