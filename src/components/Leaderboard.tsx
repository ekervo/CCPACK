import { useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { api, type Leaderboard as LeaderboardData, type LeaderboardEntry } from '@/lib/api'
import { formatCc, formatUtc } from '@/lib/format'

/** `totalPower` is passed only so the board re-reads after the player's collection changes. */
export function Leaderboard({ totalPower }: { totalPower: number }) {
  const [data, setData] = useState<LeaderboardData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api
      .leaderboard()
      .then((d) => alive && setData(d))
      .catch((err: unknown) => alive && setError(err instanceof Error ? err.message : 'Failed to load leaderboard'))
    return () => {
      alive = false
    }
  }, [totalPower])

  return (
    <div className="space-y-3">
      <section className="glass-card relative overflow-hidden rounded-3xl p-5">
        <div className="spectral-strip absolute inset-x-0 top-0 h-[3px]" />
        <p className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
          Weekly prize pool
        </p>
        <p className="display mt-1 text-5xl font-bold tabular-nums">
          {data ? formatCc(data.prizePoolCc) : '0'} <span className="text-2xl">$CC</span>
        </p>
        <p className="mt-2 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          {data ? `${data.prizeSharePct}%` : 'A share'} of this week's deposits, paid to the top collections by total power.
          {data && <> Resets {formatUtc(data.epochEndsAt)}.</>}
        </p>
      </section>

      <section className="glass-card rounded-3xl p-5">
        <h2 className="display flex items-center gap-2 text-xl font-bold">
          <Trophy size={18} /> Canton Pack leaderboard
        </h2>

        {error ? (
          <p className="mt-3 text-sm" style={{ color: 'var(--danger)' }}>{error}</p>
        ) : !data ? (
          <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>Loading...</p>
        ) : data.top.length === 0 ? (
          <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>No collections yet. Open a pack to get on the board.</p>
        ) : (
          <>
            <ol className="mt-3 space-y-1.5">
              {data.top.map((e) => (
                <Row key={`${e.rank}-${e.playerLabel}`} entry={e} />
              ))}
            </ol>
            {data.you && data.you.rank > data.top.length && (
              <>
                <p className="my-2 text-center text-xs" style={{ color: 'var(--subtle)' }}>...</p>
                <Row entry={data.you} />
              </>
            )}
          </>
        )}
      </section>
    </div>
  )
}

function Row({ entry }: { entry: LeaderboardEntry }) {
  return (
    <li
      className="flex items-center gap-3 rounded-xl px-3 py-2.5"
      style={
        entry.isYou
          ? { background: 'var(--accent)', color: 'var(--on-accent)' }
          : { background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)' }
      }
    >
      <span className="display w-7 text-center text-base font-bold tabular-nums">{entry.rank}</span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {entry.isYou ? 'You' : entry.playerLabel}
        <span className="ml-2 text-xs tabular-nums" style={{ opacity: 0.65 }}>{entry.cards} cards</span>
      </span>
      <span className="display text-base font-bold tabular-nums">{entry.power.toLocaleString()}</span>
    </li>
  )
}
