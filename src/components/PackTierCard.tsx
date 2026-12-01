import { Loader2, ShieldCheck, Sparkles } from 'lucide-react'
import type { CatalogCardInfo, PackType } from '@/lib/api'
import { Pack3D } from './Pack3D'
import { PACK_THEME } from './PackArt'
import { RARITY } from './rarity'

export interface TierStat {
  label: string
  value: string
}

export interface TierCopy {
  type: PackType
  /** This tier's own pack artwork file. */
  imageUrl?: string
  badge: string
  title: string
  /** Big price line, e.g. "10 $CC" or "Free". */
  price: string
  priceNote: string
  blurb: string
  stats: TierStat[]
  bullets: string[]
  /** One honest line about instant buyback for this tier. */
  buybackNote: string
  buybackTone: 'open' | 'paused' | 'none'
}

interface PackTierCardProps {
  tier: TierCopy
  /** What the player holds for this pack, already formatted (a $CC balance, or a count of free packs). */
  ownedValue: string
  ownedLabel: string
  featured: CatalogCardInfo[]
  opening: boolean
  /** When set, ripping is blocked and this explains why. */
  blockedReason: string | null
  onRip: () => void
  /** Optional shortcut shown with the blocked reason (e.g. go to Wallet). */
  onFix?: { label: string; run: () => void }
}

const TONE: Record<TierCopy['buybackTone'], string> = {
  open: 'var(--success)',
  paused: '#fbbf24',
  none: 'var(--subtle)',
}

/** The selected pack as a split "machine" panel: art stage on one half, details and the Rip Pack action on the other. */
export function PackTierCard({ tier, ownedValue, ownedLabel, featured, opening, blockedReason, onRip, onFix }: PackTierCardProps) {
  const paid = tier.type !== 'FREE'
  const theme = PACK_THEME[tier.type]
  return (
    <article className="glass-card relative grid overflow-hidden rounded-3xl md:grid-cols-2">
      <div className="spectral-strip absolute inset-x-0 top-0 z-10 h-[3px]" />

      {/* art stage */}
      <div
        className="relative flex flex-col items-center justify-center gap-6 px-6 py-10 md:px-8"
        style={{
          background: `radial-gradient(80% 70% at 50% 42%, ${theme.glow.replace(/[\d.]+\)$/, '0.30)')} 0%, transparent 72%)`,
        }}
      >
        <div className={opening ? 'pack-shaking' : ''} style={{ transform: 'scale(1.1)' }}>
          <Pack3D packType={tier.type} imageUrl={tier.imageUrl} />
        </div>
        <div className="mt-2 w-full text-center">
          <p className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
            Featured in the pool
          </p>
          <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
            {featured.map((c) => (
              <li
                key={c.id}
                className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs"
                style={{ border: `1px solid ${RARITY[c.rarity].border}`, background: 'rgba(7,7,10,0.5)' }}
              >
                <span className="font-semibold" style={{ color: RARITY[c.rarity].color }}>{c.name}</span>
                <span className="mono tabular-nums" style={{ color: 'var(--muted)' }}>{c.powerScore}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* details */}
      <div className="flex flex-col p-6 md:border-l md:p-8" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              className="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase"
              style={{
                letterSpacing: '0.1em',
                background: 'var(--surface-muted)',
                color: theme.accent,
              }}
            >
              {tier.badge}
            </span>
            <h3 className="display mt-2 text-3xl font-bold">{tier.title}</h3>
          </div>
          <div className="text-right">
            <p className="display text-3xl font-bold tabular-nums" style={{ color: paid ? theme.accent : 'var(--ink)' }}>
              {tier.price}
            </p>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>{tier.priceNote}</p>
          </div>
        </div>

        <p className="mt-3 text-sm text-pretty" style={{ color: 'var(--ink-2)' }}>{tier.blurb}</p>

        <dl className="mt-4 grid grid-cols-2 gap-2">
          {tier.stats.map((s) => (
            <div key={s.label} className="glass-inner rounded-2xl px-3 py-2.5">
              <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>{s.label}</dt>
              <dd className="display mt-0.5 text-lg font-bold tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>

        <ul className="mt-4 space-y-1.5 text-sm" style={{ color: 'var(--ink-2)' }}>
          {tier.bullets.map((b) => (
            <li key={b} className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--accent)' }} />
              <span>{b}</span>
            </li>
          ))}
        </ul>

        <p className="glass-inner mt-4 flex items-start gap-2 rounded-2xl p-3 text-xs text-pretty" style={{ color: 'var(--ink-2)' }}>
          <ShieldCheck size={15} className="mt-px shrink-0" style={{ color: TONE[tier.buybackTone] }} />
          <span>{tier.buybackNote}</span>
        </p>

        {/* action area pinned to the bottom */}
        <div className="mt-auto pt-6">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--muted)' }}>
            <span>{ownedLabel}</span>
            <span className="display text-base font-bold tabular-nums" style={{ color: 'var(--ink)' }}>{ownedValue}</span>
          </div>

          <button
            type="button"
            onClick={onRip}
            disabled={opening || blockedReason !== null}
            className="mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-5 text-base font-semibold text-[color:var(--on-accent)] transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
            style={{ background: 'var(--accent)' }}
          >
            {opening ? (
              <>
                <Loader2 size={18} className="animate-spin" /> Opening...
              </>
            ) : (
              <>
                <Sparkles size={18} /> Rip Pack
              </>
            )}
          </button>

          <div className="mt-2 min-h-[20px] text-center text-xs" aria-live="polite">
            {blockedReason && (
              <span style={{ color: 'var(--muted)' }}>
                {blockedReason}
                {onFix && (
                  <>
                    {' '}
                    <button type="button" onClick={onFix.run} className="min-h-[24px] font-semibold underline" style={{ color: 'var(--accent)' }}>
                      {onFix.label}
                    </button>
                  </>
                )}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
