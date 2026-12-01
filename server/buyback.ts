import { BUYBACK_FUNDING_PCT } from './config'
import { sql } from './db'
import { ApiError } from './errors'
import { expectedBuybackPerPack, listTiers, maxPackPayoutCc, type PackTierId } from './tiers'

export const PAUSED_MESSAGE = 'Buyback pool paused. Keep the card in your vault and try again later.'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface BuybackReceipt {
  ledgerId: string
  userCardId: string
  cardId: string
  name: string
  rarity: string
  amountCc: string
  ccBalance: string
  createdAt: string
}

interface CardRow {
  id: string
  card_id: string
  status: string
  is_burned: boolean
  name: string
  rarity: string
  buyback_cc: string
  sellable: boolean
}

/**
 * Sells one owned card back to the treasury for the `buyback_cc` snapshot stored on that copy.
 *
 * Everything runs in one transaction with locks taken in a fixed order
 * (user, then card, then the pool row). A double-click, a parallel request
 * from another tab, or two players racing for the last of the budget all
 * serialize on those locks, so a card pays out at most once and the pool can
 * never go below its reserve floor. A unique index on the ledger (one BUYBACK
 * entry per card) is a second guard.
 */
export async function sellCard(userId: string, userCardId: unknown): Promise<BuybackReceipt> {
  if (typeof userCardId !== 'string' || !UUID_RE.test(userCardId)) {
    throw new ApiError(400, 'BAD_CARD', 'user_card_id must be a card id')
  }

  return sql.begin(async (tx) => {
    const [user] = await tx`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found')

    // Scoping by user_id means another player's card looks exactly like a missing one.
    const [card] = await tx<CardRow[]>`
      SELECT uc.id, uc.card_id, uc.status, uc.is_burned,
             c.name, c.rarity, uc.buyback_cc::text AS buyback_cc, (uc.buyback_cc > 0) AS sellable
      FROM user_cards uc JOIN cards_catalog c ON c.id = uc.card_id
      WHERE uc.id = ${userCardId} AND uc.user_id = ${userId}
      FOR UPDATE OF uc`
    if (!card) throw new ApiError(404, 'CARD_NOT_FOUND', 'Card not found in your vault')

    if (card.status === 'RECYCLED') throw new ApiError(409, 'ALREADY_SOLD', 'This card was already sold.')
    if (card.is_burned) throw new ApiError(409, 'ALREADY_USED', 'This card was already used in crafting.')
    // The price is the snapshot taken when the card was pulled (0 for Free Pack cards), never today's config.
    if (!card.sellable) throw new ApiError(400, 'NOT_SELLABLE', 'This card has no buyback value. Free Pack cards can only be kept or crafted.')

    const price = card.buyback_cc
    const [pool] = await tx<{ paused: boolean; can_pay: boolean }[]>`
      SELECT paused, (balance_cc - ${price}::numeric >= reserve_floor_cc) AS can_pay
      FROM buyback_pool WHERE id = 1 FOR UPDATE`
    if (!pool || pool.paused || !pool.can_pay) throw new ApiError(503, 'BUYBACK_PAUSED', PAUSED_MESSAGE)

    await tx`
      UPDATE buyback_pool
      SET balance_cc = balance_cc - ${price}::numeric, paid_total_cc = paid_total_cc + ${price}::numeric, updated_at = now()
      WHERE id = 1`
    await tx`
      UPDATE user_cards
      SET status = 'RECYCLED', is_burned = true, bought_back_at = now(), buyback_paid_cc = ${price}::numeric
      WHERE id = ${userCardId}`
    const [bal] = await tx<{ cc_balance: string }[]>`
      UPDATE users SET cc_balance = cc_balance + ${price}::numeric WHERE id = ${userId}
      RETURNING cc_balance::text`
    const [entry] = await tx<{ id: string; created_at: Date }[]>`
      INSERT INTO cc_ledger (user_id, kind, amount_cc, balance_after_cc, user_card_id)
      VALUES (${userId}, 'BUYBACK', ${price}::numeric, ${bal.cc_balance}::numeric, ${userCardId})
      RETURNING id, created_at`

    return {
      ledgerId: entry.id,
      userCardId,
      cardId: card.card_id,
      name: card.name,
      rarity: card.rarity,
      amountCc: price,
      ccBalance: bal.cc_balance,
      createdAt: entry.created_at.toISOString(),
    }
  })
}

const UNIT = 10n ** 10n
function units(value: string): bigint {
  const [whole, frac = ''] = value.split('.')
  return BigInt(whole || '0') * UNIT + BigInt(frac.padEnd(10, '0').slice(0, 10))
}

/**
 * Reads the pool once and returns a yes/no check for a card price. Players only ever see the answer
 * (a card is payable or "Buyback paused"), never the pool balance. Same rule the sale enforces:
 * balance - price must stay at or above the reserve floor, and a paused pool pays nothing.
 */
export async function getPayGate(q: typeof sql = sql): Promise<(priceCc: string) => boolean> {
  const [p] = await q<{ paused: boolean; headroom: string }[]>`
    SELECT paused, greatest(balance_cc - reserve_floor_cc, 0)::text AS headroom FROM buyback_pool WHERE id = 1`
  if (!p || p.paused) return () => false
  const room = units(p.headroom)
  return (priceCc) => {
    const price = units(priceCc)
    return price > 0n && price <= room
  }
}

/** Whether the pool is accepting sales at all. A yes/no for player screens, no amounts. */
export async function isPoolOpen(): Promise<boolean> {
  return (await getPoolStatus()).open
}

export interface PoolStatus {
  paused: boolean
  balanceCc: string
  reserveFloorCc: string
  /** What can still be paid out: balance above the reserve floor (0 while paused). */
  headroomCc: string
  open: boolean
  fundedTotalCc: string
  paidTotalCc: string
}

export async function getPoolStatus(): Promise<PoolStatus> {
  const [p] = await sql<
    { paused: boolean; balance_cc: string; reserve_floor_cc: string; headroom: string; funded: string; paid: string }[]
  >`
    SELECT paused, balance_cc::text, reserve_floor_cc::text,
           greatest(balance_cc - reserve_floor_cc, 0)::text AS headroom,
           funded_total_cc::text AS funded, paid_total_cc::text AS paid
    FROM buyback_pool WHERE id = 1`
  const headroom = p.paused ? '0' : p.headroom
  return {
    paused: p.paused,
    balanceCc: p.balance_cc,
    reserveFloorCc: p.reserve_floor_cc,
    headroomCc: headroom,
    open: !p.paused && Number(p.headroom) > 0,
    fundedTotalCc: p.funded,
    paidTotalCc: p.paid,
  }
}

export interface TierEconomics {
  tier: PackTierId
  name: string
  priceCc: string
  /** Average buyback value of one pack if the player sells every card. */
  expectedPayoutCc: number
  /** expectedPayoutCc as a percent of the pack price. The target band is 55-58%. */
  expectedPctOfPrice: number
  /** What a pack of this price adds to the buyback pool (BUYBACK_FUNDING_PCT of the price). */
  fundingCc: number
  /** expectedPayoutCc / fundingCc. Must stay below 1 so the pool grows over time. */
  ratio: number
  /** Worst case for one pack: every card a Legendary. Far above the funding, which is why the pool pauses when low. */
  maxPayoutCc: number
  /** Legendary price as a multiple of the pack price (the jackpot). */
  jackpotMultiple: number
  /** expectedPctOfPrice sits inside the 55-58% design band. */
  inTarget: boolean
  safe: boolean
}

export interface Economics {
  /** Percent of each deposit that funds the buyback pool. */
  fundingPct: number
  tiers: TierEconomics[]
  /** true when every paid tier pays back less than it funds. */
  safe: boolean
}

/** Per-tier analytic check: selling every card of a pack must cost less than the pack funded the pool. */
export async function getEconomics(): Promise<Economics> {
  const tiers = (await listTiers()).filter((t) => Number(t.priceCc) > 0)
  const rows = tiers.map((t): TierEconomics => {
    const price = Number(t.priceCc)
    const expected = expectedBuybackPerPack(t)
    const funding = (price * BUYBACK_FUNDING_PCT) / 100
    const pct = (expected / price) * 100
    return {
      tier: t.tier,
      name: t.name,
      priceCc: t.priceCc,
      expectedPayoutCc: Math.round(expected * 1e4) / 1e4,
      expectedPctOfPrice: Math.round(pct * 100) / 100,
      fundingCc: funding,
      ratio: funding > 0 ? Math.round((expected / funding) * 1e4) / 1e4 : 0,
      maxPayoutCc: maxPackPayoutCc(t),
      jackpotMultiple: Math.round((Number(t.buyback.LEGENDARY) / price) * 100) / 100,
      inTarget: pct >= 55 && pct <= 58,
      safe: expected <= funding,
    }
  })
  return { fundingPct: BUYBACK_FUNDING_PCT, tiers: rows, safe: rows.every((r) => r.safe) }
}

export interface TreasuryStats {
  totalDepositsCc: string
  depositCount: number
  pendingWithdrawalsCc: string
  pendingWithdrawalCount: number
  paidWithdrawalsCc: string
  /** Sum of every player's vault balance: what the treasury owes before any withdrawal. */
  vaultLiabilityCc: string
  /** Sum of every player's play balance: prepaid $CC not yet spent on packs. */
  playBalancesCc: string
}

/** Admin-only treasury numbers shown next to the buyback pool. */
export async function getTreasuryStats(): Promise<TreasuryStats> {
  const [r] = await sql<
    { deposits: string; deposit_count: number; pending: string; pending_count: number; paid: string; vault: string; play: string }[]
  >`
    SELECT
      (SELECT coalesce(sum(amount_cc), 0)::text FROM payment_transactions WHERE status = 'CONFIRMED') AS deposits,
      (SELECT count(*)::int FROM payment_transactions WHERE status = 'CONFIRMED') AS deposit_count,
      (SELECT coalesce(sum(amount_cc), 0)::text FROM withdrawals WHERE status = 'PENDING') AS pending,
      (SELECT count(*)::int FROM withdrawals WHERE status = 'PENDING') AS pending_count,
      (SELECT coalesce(sum(amount_cc), 0)::text FROM withdrawals WHERE status = 'PAID') AS paid,
      (SELECT coalesce(sum(cc_balance), 0)::text FROM users) AS vault,
      (SELECT coalesce(sum(play_balance_cc), 0)::text FROM users) AS play`
  return {
    totalDepositsCc: r.deposits,
    depositCount: r.deposit_count,
    pendingWithdrawalsCc: r.pending,
    pendingWithdrawalCount: r.pending_count,
    paidWithdrawalsCc: r.paid,
    vaultLiabilityCc: r.vault,
    playBalancesCc: r.play,
  }
}

export interface PoolUpdate {
  paused?: boolean
  reserveFloorCc?: string
  topUpCc?: string
}

const DEC_RE = /^\d+(\.\d{1,10})?$/

/** Admin controls: pause/resume, change the reserve floor, or add budget. */
export async function updatePool(update: PoolUpdate): Promise<PoolStatus> {
  if (update.reserveFloorCc !== undefined && !DEC_RE.test(update.reserveFloorCc)) {
    throw new ApiError(400, 'BAD_AMOUNT', 'reserve_floor_cc must be a non-negative decimal')
  }
  if (update.topUpCc !== undefined && (!DEC_RE.test(update.topUpCc) || Number(update.topUpCc) <= 0 || Number(update.topUpCc) > 1_000_000)) {
    throw new ApiError(400, 'BAD_AMOUNT', 'top_up_cc must be a positive decimal up to 1000000')
  }
  await sql.begin(async (tx) => {
    await tx`SELECT 1 FROM buyback_pool WHERE id = 1 FOR UPDATE`
    if (update.paused !== undefined) await tx`UPDATE buyback_pool SET paused = ${update.paused}, updated_at = now() WHERE id = 1`
    if (update.reserveFloorCc !== undefined) {
      await tx`UPDATE buyback_pool SET reserve_floor_cc = ${update.reserveFloorCc}::numeric, updated_at = now() WHERE id = 1`
    }
    if (update.topUpCc !== undefined) {
      await tx`
        UPDATE buyback_pool
        SET balance_cc = balance_cc + ${update.topUpCc}::numeric,
            funded_total_cc = funded_total_cc + ${update.topUpCc}::numeric, updated_at = now()
        WHERE id = 1`
    }
  })
  return getPoolStatus()
}
