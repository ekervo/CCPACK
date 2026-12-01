import { randomInt } from 'node:crypto'

/**
 * Cryptographically secure weighted pick. Uses crypto.randomInt (rejection
 * sampling, no modulo bias). Never call this from client code.
 */
export function pickWeighted<T extends { drop_weight: number }>(items: readonly T[]): T {
  if (items.length === 0) throw new Error('pickWeighted: empty pool')
  let total = 0
  for (const item of items) total += item.drop_weight
  if (!Number.isSafeInteger(total) || total <= 0) throw new Error('pickWeighted: invalid weights')

  let roll = randomInt(0, total) // uniform in [0, total)
  for (const item of items) {
    if (roll < item.drop_weight) return item
    roll -= item.drop_weight
  }
  // Unreachable: roll < total guarantees a hit above.
  return items[items.length - 1]
}
