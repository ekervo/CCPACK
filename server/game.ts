import { sql } from './db'
import { ApiError } from './errors'

export const FREE_PACK_THRESHOLD = Math.max(1, Number(process.env.FREE_PACK_THRESHOLD ?? 5))

export interface ProgressResult {
  freePackProgress: number
  freePacksAvailable: number
  grantedFreePack: boolean
}

/**
 * Adds validated match points to a player. When the threshold is reached the
 * progress wraps and one Basic Pack is granted. Callers must validate the
 * match result server-side before calling this.
 */
export async function addFreePackProgress(userId: string, points: number): Promise<ProgressResult> {
  if (!Number.isInteger(points) || points < 1) throw new ApiError(400, 'BAD_POINTS', 'Invalid points')

  return sql.begin(async (tx) => {
    const [user] = await tx<{ free_pack_progress: number; free_packs_available: number }[]>`
      SELECT free_pack_progress, free_packs_available FROM users WHERE id = ${userId} FOR UPDATE`
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found')

    const total = user.free_pack_progress + points
    const granted = Math.floor(total / FREE_PACK_THRESHOLD)
    const progress = total % FREE_PACK_THRESHOLD

    const [updated] = await tx<{ free_pack_progress: number; free_packs_available: number }[]>`
      UPDATE users
      SET free_pack_progress = ${progress}, free_packs_available = free_packs_available + ${granted}
      WHERE id = ${userId}
      RETURNING free_pack_progress, free_packs_available`

    return {
      freePackProgress: updated.free_pack_progress,
      freePacksAvailable: updated.free_packs_available,
      grantedFreePack: granted > 0,
    }
  })
}
