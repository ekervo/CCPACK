import { useEffect, useState } from 'react'
import { Zap } from 'lucide-react'
import { api, type PullFeedItem } from '@/lib/api'
import { formatAge } from '@/lib/format'
import { RARITY } from './rarity'

const POLL_MS = 15_000

/** Recent Rare, Epic and Legendary pulls from all players. Player names are short anonymous tags. */
export function LatestHits() {
  const [pulls, setPulls] = useState<PullFeedItem[] | null>(null)

  useEffect(() => {
    let alive = true
    const load = () =>
      api
        .pullFeed()
        .then((d) => alive && setPulls(d.pulls))
        .catch(() => undefined)
    void load()
    const id = setInterval(() => void load(), POLL_MS)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])

  return (
    <section className="glass-card flex h-full flex-col rounded-3xl p-5" aria-labelledby="hits-title">
      <h2 id="hits-title" className="display flex items-center gap-2 text-xl font-bold">
        <Zap size={18} style={{ color: 'var(--accent)' }} /> Latest hits
      </h2>
      <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>Rare and better pulls, newest first.</p>

      {pulls === null ? (
        <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>Loading...</p>
      ) : pulls.length === 0 ? (
        <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>No Rare or better pulls yet. Be the first.</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {pulls.slice(0, 6).map((p, i) => (
            <li key={`${p.cardName}-${p.player}-${i}`} className="glass-inner flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: RARITY[p.rarity].border, boxShadow: `0 0 8px ${RARITY[p.rarity].border}` }} />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-semibold" style={{ color: RARITY[p.rarity].color }}>{p.cardName}</span>
                <span className="ml-2 text-xs" style={{ color: 'var(--muted)' }}>{p.player}</span>
              </span>
              <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>{formatAge(p.secondsAgo)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
