import { useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { api, type Leaderboard } from '@/lib/api'
import { formatCc } from '@/lib/format'

interface TopCollectorsProps {
  /** Passed so the preview re-reads after the player's collection changes. */
  totalPower: number
  onOpenRanks: () => void
}

/** Top five collectors and this week's prize pool, with a shortcut to the full Ranks tab. */
export function TopCollectors({ totalPower, onOpenRanks }: TopCollectorsProps) {
  const [data, setData] = useState<Leaderboard | null>(null)

  useEffect(() => {
    let alive = true
    api
      .leaderboard()
      .then((d) => alive && setData(d))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [totalPower])

  const top = data?.top.slice(0, 5) ?? []

  return (
    <section className="glass-card flex h-full flex-col rounded-3xl p-5" aria-labelledby="collectors-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="collectors-title" className="display flex items-center gap-2 text-xl font-bold">
            <Trophy size={18} style={{ color: 'var(--accent)' }} /> Top collectors
          </h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>Ranked by total card power.</p>
        </div>
        <div className="text-right">
          <p className="display text-xl font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
            {data ? formatCc(data.prizePoolCc) : '0'} $CC
          </p>
          <p className="text-[11px]" style={{ color: 'var(--muted)' }}>weekly prize pool</p>
        </div>
      </div>

      {top.length === 0 ? (
        <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>No collections yet. Open a pack to get on the board.</p>
      ) : (
        <ol className="mt-3 space-y-1.5">
          {top.map((e) => (
            <li
              key={`${e.rank}-${e.playerLabel}`}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm"
              style={e.isYou ? { background: 'var(--accent)', color: 'var(--on-accent)' } : { background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)' }}
            >
              <span className="display w-6 text-center font-bold tabular-nums">{e.rank}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{e.isYou ? 'You' : e.playerLabel}</span>
              <span className="display font-bold tabular-nums">{e.power.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}

      <button
        type="button"
        onClick={onOpenRanks}
        className="mt-auto min-h-[44px] pt-3 text-left text-sm font-semibold underline"
        style={{ color: 'var(--accent)' }}
      >
        {data?.you && data.you.rank > 5 ? `You are #${data.you.rank}. See full ranks` : 'See full ranks'}
      </button>
    </section>
  )
}
