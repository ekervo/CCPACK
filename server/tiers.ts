import { sql, type Rarity } from './db'
import { ApiError } from './errors'

export type PackTierId = 'FREE' | 'BRONZE' | 'SILVER' | 'GOLD'

export const TIER_IDS: readonly PackTierId[] = ['BRONZE', 'SILVER', 'GOLD', 'FREE']
export const RARITY_RANK: Record<Rarity, number> = { COMMON: 0, RARE: 1, EPIC: 2, LEGENDARY: 3 }
const RARITIES: readonly Rarity[] = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY']

export function isTierId(value: unknown): value is PackTierId {
  return typeof value === 'string' && (TIER_IDS as readonly string[]).includes(value)
}

export interface PackTier {
  tier: PackTierId
  name: string
  description: string
  /** Exact decimal string; "0" for the free pack. */
  priceCc: string
  cards: number
  /** Guaranteed floor of a pack, or null. */
  minRarity: Rarity | null
  /** Percent per card slot, totalling 100. */
  odds: Record<Rarity, number>
  /** What the treasury pays per card of each rarity (exact decimal strings; all "0" for the Free Pack). */
  buyback: Record<Rarity, string>
  imageUrl: string
  sortOrder: number
}

interface TierRow {
  tier: PackTierId
  name: string
  description: string
  price_cc: string
  cards_per_pack: number
  min_rarity: 'RARE' | 'EPIC' | null
  odds_common: string
  odds_rare: string
  odds_epic: string
  odds_legendary: string
  buyback_common: string
  buyback_rare: string
  buyback_epic: string
  buyback_legendary: string
  image_url: string
  sort_order: number
}

const trimZeros = (v: string) => (v.includes('.') ? v.replace(/0+$/, '').replace(/\.$/, '') : v)

function mapTier(r: TierRow): PackTier {
  return {
    tier: r.tier,
    name: r.name,
    description: r.description,
    priceCc: trimZeros(r.price_cc),
    cards: r.cards_per_pack,
    minRarity: r.min_rarity,
    odds: {
      COMMON: Number(r.odds_common),
      RARE: Number(r.odds_rare),
      EPIC: Number(r.odds_epic),
      LEGENDARY: Number(r.odds_legendary),
    },
    buyback: {
      COMMON: trimZeros(r.buyback_common),
      RARE: trimZeros(r.buyback_rare),
      EPIC: trimZeros(r.buyback_epic),
      LEGENDARY: trimZeros(r.buyback_legendary),
    },
    imageUrl: r.image_url,
    sortOrder: r.sort_order,
  }
}

const COLUMNS = sql`tier, name, description, price_cc::text AS price_cc, cards_per_pack, min_rarity,
  odds_common::text AS odds_common, odds_rare::text AS odds_rare, odds_epic::text AS odds_epic,
  odds_legendary::text AS odds_legendary, buyback_common::text AS buyback_common, buyback_rare::text AS buyback_rare, buyback_epic::text AS buyback_epic,
  buyback_legendary::text AS buyback_legendary, image_url, sort_order`

/** All tiers on sale, in storefront order. */
export async function listTiers(): Promise<PackTier[]> {
  const rows = await sql<TierRow[]>`SELECT ${COLUMNS} FROM pack_tiers WHERE is_active ORDER BY sort_order`
  return rows.map(mapTier)
}

/** One tier, read inside the caller's transaction when `q` is a transaction handle. */
export async function getTier(tier: PackTierId, q: typeof sql = sql): Promise<PackTier> {
  const [row] = await q<TierRow[]>`SELECT ${COLUMNS} FROM pack_tiers WHERE tier = ${tier} AND is_active`
  if (!row) throw new ApiError(404, 'TIER_NOT_FOUND', 'That pack is not on sale.')
  return mapTier(row)
}

/** Buyback shown as "Min.": the lowest price any card of this pack sells for. "0" when nothing is bought back. */
export function minBuybackCc(t: PackTier): string {
  const prices = RARITIES.map((r) => t.buyback[r]).filter((p) => Number(p) > 0)
  return prices.length === 0 ? '0' : prices.reduce((a, b) => (Number(b) < Number(a) ? b : a))
}

/** Largest payout from one pack if every slot were a Legendary (the worst case, not an expectation). */
export function maxPackPayoutCc(t: PackTier): number {
  return t.cards * Number(t.buyback.LEGENDARY)
}

/** Buyback shown as "Top": the Legendary price. */
export function topBuybackCc(t: PackTier): string {
  return t.buyback.LEGENDARY
}

/**
 * Expected $CC paid out if a player sold every card of one pack, using the same roll rules as
 * openPack: each slot rolls a rarity by the tier odds, and when the pack has a guaranteed floor and
 * no card reached it, the last slot is re-rolled among rarities at or above the floor.
 * This is analysis only (floats are fine); real payouts use exact snapshots.
 */
export function expectedBuybackPerPack(t: PackTier): number {
  const p = (r: Rarity) => t.odds[r] / 100
  const v = (r: Rarity) => Number(t.buyback[r])
  const perSlot = RARITIES.reduce((sum, r) => sum + p(r) * v(r), 0)
  if (!t.minRarity) return t.cards * perSlot

  const floor = RARITY_RANK[t.minRarity]
  const atOrAbove = RARITIES.filter((r) => RARITY_RANK[r] >= floor)
  const below = RARITIES.filter((r) => RARITY_RANK[r] < floor)
  const pBelow = below.reduce((sum, r) => sum + p(r), 0)
  const massAbove = atOrAbove.reduce((sum, r) => sum + p(r), 0)
  const valueAbove = atOrAbove.reduce((sum, r) => sum + p(r) * v(r), 0) / massAbove
  // The last slot is only forced when every earlier slot fell below the floor.
  const allBelow = pBelow ** (t.cards - 1)
  return (t.cards - 1) * perSlot + (1 - allBelow) * perSlot + allBelow * valueAbove
}

/**
 * What a player actually gets per card, in percent, once the guaranteed floor is applied. The tier
 * odds are per slot; when a pack has a floor and the first slots miss it, the last slot is forced to
 * the floor or better, which moves a little probability from Common to the higher rarities.
 * Free Packs have no floor, so their odds are unchanged.
 */
export function effectiveOdds(t: PackTier): Record<Rarity, number> {
  if (!t.minRarity) return t.odds
  const n = t.cards
  const floor = RARITY_RANK[t.minRarity]
  const p = (r: Rarity) => t.odds[r] / 100
  const above = RARITIES.filter((r) => RARITY_RANK[r] >= floor)
  const mass = above.reduce((sum, r) => sum + p(r), 0)
  const pBelow = RARITIES.filter((r) => RARITY_RANK[r] < floor).reduce((sum, r) => sum + p(r), 0)
  const forced = pBelow ** (n - 1)
  const out = {} as Record<Rarity, number>
  for (const r of RARITIES) {
    const last = RARITY_RANK[r] >= floor ? (1 - forced) * p(r) + (forced * p(r)) / mass : (1 - forced) * p(r)
    out[r] = Math.round((((n - 1) * p(r) + last) / n) * 10000) / 100
  }
  return out
}
