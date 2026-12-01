import { randomUUID } from 'node:crypto'
import { sql, type CatalogCard, type Rarity } from './db'
import { getPayGate } from './buyback'
import { ApiError } from './errors'
import { movePlay } from './play'
import { pickWeighted } from './rng'
import { getTier, RARITY_RANK, type PackTier, type PackTierId } from './tiers'

export type { PackTierId } from './tiers'

export interface OpenedCard {
  instanceId: string
  cardId: string
  name: string
  rarity: Rarity
  powerScore: number
  imageUrl: string
  sourceTier: PackTierId
  /** What the treasury pays for this exact copy, snapshotted at pull time (exact decimal string). */
  buybackCc: string
  /** True when this copy can be sold: its snapshot is above 0 (never true for Free Pack cards). */
  canSell: boolean
  /** True when the buyback pool can pay this price right now. A yes/no only; the pool balance is never sent to players. */
  payable: boolean
}

export interface OpenPackResult {
  packType: PackTierId
  cards: OpenedCard[]
  /** Play balance after paying for the pack (exact decimal string). */
  playBalanceCc: string
  freePacksAvailable: number
}

interface UserRow {
  play_balance_cc: string
  free_packs_available: number
  can_afford: boolean
}

/** Picks a rarity by the tier odds (percent). Only ranks at or above `minRank` can be picked. */
function rollRarity(tier: PackTier, minRank: number): Rarity {
  const options = (Object.keys(tier.odds) as Rarity[])
    .filter((r) => RARITY_RANK[r] >= minRank && tier.odds[r] > 0)
    // Odds have at most two decimals, so x100 gives exact integer weights.
    .map((rarity) => ({ rarity, drop_weight: Math.round(tier.odds[rarity] * 100) }))
  return pickWeighted(options).rarity
}

function rollCards(tier: PackTier, byRarity: Map<Rarity, CatalogCard[]>): CatalogCard[] {
  const draw = (rarity: Rarity): CatalogCard => {
    const pool = byRarity.get(rarity)
    if (!pool?.length) throw new ApiError(500, 'CATALOG_INVALID', `No ${rarity} cards available`)
    return pickWeighted(pool)
  }

  const rolled: CatalogCard[] = []
  for (let i = 0; i < tier.cards; i++) rolled.push(draw(rollRarity(tier, 0)))

  if (tier.minRarity) {
    const floor = RARITY_RANK[tier.minRarity]
    if (!rolled.some((c) => RARITY_RANK[c.rarity] >= floor)) {
      // Nothing reached the guaranteed floor: the last slot is re-rolled among rarities at or above it.
      rolled[rolled.length - 1] = draw(rollRarity(tier, floor))
    }
  }
  return rolled
}

/**
 * Opens one pack atomically.
 *
 * The player row is locked with FOR UPDATE for the whole transaction, so two concurrent requests
 * for the same player are serialized: the second one sees the already-debited balance and is
 * rejected instead of spending the same $CC twice. Paid packs are charged to the play balance
 * (never the vault); the Free Pack consumes one earned free pack instead. Each card stores the
 * tier it came from and its buyback price at pull time, so later config edits cannot change it.
 */
export async function openPack(userId: string, packType: PackTierId): Promise<OpenPackResult> {
  return sql.begin(async (tx) => {
    const tier = await getTier(packType, tx as unknown as typeof sql)
    const isFree = tier.tier === 'FREE'

    const [user] = await tx<UserRow[]>`
      SELECT play_balance_cc::text AS play_balance_cc, free_packs_available,
             (play_balance_cc >= ${tier.priceCc}::numeric) AS can_afford
      FROM users WHERE id = ${userId} FOR UPDATE`
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found')

    if (isFree && user.free_packs_available < 1) {
      throw new ApiError(409, 'NO_PACKS', 'No free packs available. Win more matches to earn one.')
    }
    if (!isFree && !user.can_afford) {
      throw new ApiError(402, 'INSUFFICIENT_BALANCE', `A ${tier.name} costs ${tier.priceCc} $CC. Add $CC to your play balance first.`)
    }

    const catalog = await tx<CatalogCard[]>`
      SELECT id, name, rarity, drop_weight, power_score, image_url
      FROM cards_catalog WHERE is_active ORDER BY id`
    if (catalog.length === 0) throw new ApiError(500, 'CATALOG_EMPTY', 'Card catalog is empty')
    const byRarity = new Map<Rarity, CatalogCard[]>()
    for (const c of catalog) byRarity.set(c.rarity, [...(byRarity.get(c.rarity) ?? []), c])

    let playBalance = user.play_balance_cc
    let freePacks = user.free_packs_available
    if (isFree) {
      const [row] = await tx<{ n: number }[]>`
        UPDATE users SET free_packs_available = free_packs_available - 1
        WHERE id = ${userId} RETURNING free_packs_available AS n`
      freePacks = row.n
    } else {
      playBalance = await movePlay(tx, userId, `-${tier.priceCc}`, 'PACK_OPEN', tier.tier)
    }

    const rolled = rollCards(tier, byRarity)
    const rows = rolled.map((card) => ({
      id: randomUUID(),
      user_id: userId,
      card_id: card.id,
      source: 'PACK',
      source_tier: tier.tier,
      // Free Pack cards are never bought back; paid tiers snapshot their own price for the rarity.
      buyback_cc: isFree ? '0' : tier.buyback[card.rarity],
    }))
    await tx`INSERT INTO user_cards ${tx(rows, 'id', 'user_id', 'card_id', 'source', 'source_tier', 'buyback_cc')}`

    const canPay = await getPayGate(tx as unknown as typeof sql)
    return {
      packType: tier.tier,
      cards: rolled.map((card, i) => ({
        instanceId: rows[i].id,
        cardId: card.id,
        name: card.name,
        rarity: card.rarity,
        powerScore: card.power_score,
        imageUrl: card.image_url,
        sourceTier: tier.tier,
        buybackCc: rows[i].buyback_cc,
        canSell: Number(rows[i].buyback_cc) > 0,
        payable: canPay(rows[i].buyback_cc),
      })),
      playBalanceCc: playBalance,
      freePacksAvailable: freePacks,
    }
  })
}
