import { BUYBACK_FUNDING_PCT, REVENUE_SPLIT } from './config'
import { sql } from './db'

export interface LeaderboardEntry {
  rank: number
  playerLabel: string
  power: number
  cards: number
  isYou: boolean
}

export interface LeaderboardResult {
  top: LeaderboardEntry[]
  you: LeaderboardEntry | null
  prizePoolCc: string
  /** Percent of each deposit that goes to the weekly prize pool. */
  prizeSharePct: number
  epochEndsAt: string
}

interface Row {
  user_id: string
  label: string
  power: number
  cards: number
  rank: number
}

const maskWallet = (addr: string) => (addr.length > 12 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr)

/**
 * Ranks players by the summed power_score of their live (non-burned) cards.
 * Ties share a rank. Players are labelled by linked wallet (masked) or a short
 * id fragment; deposit memos are never exposed.
 */
export async function getLeaderboard(viewerId: string, limit = 20): Promise<LeaderboardResult> {
  const rows = await sql<Row[]>`
    WITH scores AS (
      SELECT uc.user_id, sum(c.power_score)::int AS power, count(*)::int AS cards
      FROM user_cards uc JOIN cards_catalog c ON c.id = uc.card_id
      WHERE NOT uc.is_burned
      GROUP BY uc.user_id
    ), ranked AS (
      SELECT s.user_id, s.power, s.cards, rank() OVER (ORDER BY s.power DESC)::int AS rank
      FROM scores s
    )
    SELECT r.user_id, r.power, r.cards, r.rank,
           coalesce(u.canton_wallet_address, 'Player ' || upper(left(u.id::text, 4))) AS label
    FROM ranked r JOIN users u ON u.id = r.user_id
    WHERE r.rank <= ${limit} OR r.user_id = ${viewerId}
    ORDER BY r.rank, r.user_id`

  const toEntry = (r: Row): LeaderboardEntry => ({
    rank: r.rank,
    playerLabel: r.label.startsWith('Player ') ? r.label : maskWallet(r.label),
    power: r.power,
    cards: r.cards,
    isYou: r.user_id === viewerId,
  })

  const top = rows.filter((r) => r.rank <= limit).map(toEntry)
  const youRow = rows.find((r) => r.user_id === viewerId)

  const [epoch] = await sql<{ prize_pool_cc: string; ends_at: Date }[]>`
    WITH w AS (SELECT (date_trunc('week', timezone('utc', now())) AT TIME ZONE 'utc') AS starts_at)
    SELECT coalesce(e.prize_pool_cc, 0)::text AS prize_pool_cc, w.starts_at + interval '7 days' AS ends_at
    FROM w LEFT JOIN treasury_epochs e ON e.starts_at = w.starts_at`

  return {
    top,
    you: youRow ? toEntry(youRow) : null,
    prizePoolCc: epoch.prize_pool_cc,
    prizeSharePct: ((100 - BUYBACK_FUNDING_PCT) * REVENUE_SPLIT.prizePool) / 100,
    epochEndsAt: new Date(epoch.ends_at).toISOString(),
  }
}
