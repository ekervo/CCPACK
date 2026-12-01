import { randomUUID } from 'node:crypto'
import { CRAFT_FEE_CC } from './config'
import { sql, type CatalogCard, type Rarity } from './db'
import { getPayGate } from './buyback'
import { ApiError } from './errors'
import { movePlay } from './play'
import { pickWeighted } from './rng'

export const CRAFT_COPIES = 3

/** COMMON -> RARE and RARE -> EPIC. EPIC and LEGENDARY cannot be crafted. */
export const NEXT_TIER: Partial<Record<Rarity, Rarity>> = { COMMON: 'RARE', RARE: 'EPIC' }

export interface CraftResult {
  burnedInstanceIds: string[]
  /** Craft fee charged to the play balance, in $CC. */
  feeCc: string
  playBalanceCc: string
  card: {
    instanceId: string
    cardId: string
    name: string
    rarity: Rarity
    powerScore: number
    imageUrl: string
    buybackCc: string
    canSell: boolean
    payable: boolean
  }
}

/**
 * Burns CRAFT_COPIES duplicates of one COMMON/RARE card and mints one random
 * card from the next tier. Everything happens in one transaction under a
 * FOR UPDATE lock on the user row, so concurrent crafts cannot burn the same
 * copies twice or overspend the play balance. The fee is a fixed $CC amount (CRAFT_FEE_CC).
 * A crafted card has no buyback price (it is for collecting and power), so crafting can never be
 * used to turn play balance into withdrawable $CC.
 */
export async function craftCard(userId: string, cardId: string): Promise<CraftResult> {
  return sql.begin(async (tx) => {
    const [user] = await tx<{ can_pay: boolean }[]>`
      SELECT (play_balance_cc >= ${CRAFT_FEE_CC}::numeric) AS can_pay FROM users WHERE id = ${userId} FOR UPDATE`
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found')

    const [source] = await tx<CatalogCard[]>`
      SELECT id, name, rarity, drop_weight, power_score, image_url FROM cards_catalog WHERE id = ${cardId}`
    if (!source) throw new ApiError(404, 'CARD_NOT_FOUND', 'Unknown card')

    const target = NEXT_TIER[source.rarity]
    if (!target) throw new ApiError(400, 'NOT_CRAFTABLE', 'Only Common and Rare cards can be crafted')

    const copies = await tx<{ id: string }[]>`
      SELECT id FROM user_cards
      WHERE user_id = ${userId} AND card_id = ${cardId} AND NOT is_burned
      ORDER BY acquired_at, id
      LIMIT ${CRAFT_COPIES}
      FOR UPDATE`
    if (copies.length < CRAFT_COPIES) {
      throw new ApiError(409, 'NOT_ENOUGH_COPIES', `You need ${CRAFT_COPIES} copies of this card to craft.`)
    }

    if (!user.can_pay) {
      throw new ApiError(402, 'INSUFFICIENT_BALANCE', `Crafting costs ${CRAFT_FEE_CC} $CC from your play balance.`)
    }

    const pool = await tx<CatalogCard[]>`
      SELECT id, name, rarity, drop_weight, power_score, image_url
      FROM cards_catalog WHERE is_active AND rarity = ${target} ORDER BY id`
    if (pool.length === 0) throw new ApiError(500, 'CATALOG_INVALID', 'No cards available in the next tier')

    const burnedIds = copies.map((c) => c.id)
    await tx`UPDATE user_cards SET is_burned = true WHERE id IN ${tx(burnedIds)}`

    const playBalance = await movePlay(tx, userId, `-${CRAFT_FEE_CC}`, 'CRAFT_FEE', cardId)

    const minted = pickWeighted(pool)
    // Crafted cards cannot be sold. Otherwise play balance (not withdrawable) could be turned into
    // withdrawable vault $CC by paying the fee for a card that sells for more than it cost.
    const buyback = '0'
    const instanceId = randomUUID()
    await tx`
      INSERT INTO user_cards (id, user_id, card_id, source, source_tier, buyback_cc)
      VALUES (${instanceId}, ${userId}, ${minted.id}, 'CRAFT', 'CRAFT', ${buyback}::numeric)`

    return {
      burnedInstanceIds: burnedIds,
      feeCc: CRAFT_FEE_CC,
      playBalanceCc: playBalance,
      card: {
        instanceId,
        cardId: minted.id,
        name: minted.name,
        rarity: minted.rarity,
        powerScore: minted.power_score,
        imageUrl: minted.image_url,
        buybackCc: buyback,
        canSell: Number(buyback) > 0,
        payable: (await getPayGate(tx as unknown as typeof sql))(buyback),
      },
    }
  })
}
