import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { CatalogInfo, PackTierInfo, Rarity } from '@/lib/api'
import { trimDecimal } from '@/lib/format'
import { cardCode } from '@/lib/artResolve'
import { CardArt } from './CardArt'
import { PACK_THEME } from './PackArt'
import { RARITY } from './rarity'

const ORDER: Rarity[] = ['LEGENDARY', 'EPIC', 'RARE', 'COMMON']
const ASCENDING: Rarity[] = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY']

const RULES = [
  'Every pack is rolled on the server when you press Rip Pack. The page cannot change what you get.',
  'Paid packs are charged to your play balance. Each pack guarantees a minimum rarity, shown in the table above.',
  'Instant buyback pays the fixed $CC price shown for that pack, locked in when you pull the card. Free Pack cards are keep-or-craft.',
  'Buybacks come from a pool funded by a share of deposits. If the pool is low it pauses, and you can keep the card instead.',
  'Buyback earnings go to your vault. Withdraw to your own Canton wallet (paid out by hand) or move them into your play balance. Play balance cannot be withdrawn.',
]

const cc = (v: string) => `${trimDecimal(v)} $CC`

/** Odds and buyback of one pack, as a stacked bar plus four rarity cells. */
function TierRow({ t }: { t: PackTierInfo }) {
  const theme = PACK_THEME[t.tier]
  const paid = Number(t.priceCc) > 0
  return (
    <li className="glass-inner rounded-2xl p-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="display text-base font-bold" style={{ color: paid ? theme.accent : 'var(--ink)' }}>{t.name}</span>
        <span className="mono text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
          {paid ? cc(t.priceCc) : 'Free'} · {t.cards} cards · {t.minRarity ? `${RARITY[t.minRarity].label}+ guaranteed` : 'no guarantee'}
        </span>
      </div>
      <div className="mt-2.5 flex h-2 overflow-hidden rounded-full" style={{ background: 'var(--border)' }} role="img" aria-label={`${t.name} odds by rarity`}>
        {ASCENDING.map((r) => (
          <div key={r} style={{ width: `${Math.max(t.odds[r], 0.8)}%`, background: RARITY[r].border }} />
        ))}
      </div>
      <dl className="mt-2.5 grid grid-cols-4 gap-2 text-center">
        {ASCENDING.map((r) => (
          <div key={r}>
            <dt className="text-[10px] font-semibold uppercase" style={{ color: RARITY[r].color, letterSpacing: '0.06em' }}>{RARITY[r].label}</dt>
            <dd className="mono text-sm font-semibold tabular-nums">{t.odds[r]}%</dd>
            <dd className="text-[11px] tabular-nums" style={{ color: Number(t.buyback[r]) > 0 ? 'var(--accent)' : 'var(--subtle)' }}>
              {Number(t.buyback[r]) > 0 ? cc(t.buyback[r]) : 'No buyback'}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  )
}

export function PoolOdds({ catalog }: { catalog: CatalogInfo | null }) {
  const [openTier, setOpenTier] = useState<Rarity | null>(null)

  if (!catalog) return null

  return (
    <section className="glass-card rounded-3xl p-5 md:p-6" aria-labelledby="pool-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="pool-title" className="display text-2xl font-bold">Pool and odds</h2>
        <span className="text-xs" style={{ color: 'var(--muted)' }}>
          {catalog.cards.length} cards, odds per card, including the guaranteed card
        </span>
      </div>

      <h3 className="mt-4 text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
        Odds and buyback by pack
      </h3>
      <ul className="mt-2 grid gap-2 lg:grid-cols-2">
        {catalog.tiers.map((t) => (
          <TierRow key={t.tier} t={t} />
        ))}
      </ul>

      <h3 className="mt-6 text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
        Cards in the pool
      </h3>
      <ul className="mt-2 space-y-2">
        {ORDER.map((r) => {
          const cards = catalog.cards.filter((c) => c.rarity === r)
          if (cards.length === 0) return null
          const open = openTier === r
          return (
            <li key={r} className="glass-inner overflow-hidden rounded-2xl" style={{ borderColor: open ? RARITY[r].border : undefined }}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenTier(open ? null : r)}
                className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left"
              >
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: RARITY[r].border, boxShadow: `0 0 10px ${RARITY[r].border}` }} />
                <span className="display w-24 text-base font-bold" style={{ color: RARITY[r].color }}>{RARITY[r].label}</span>
                <span className="flex-1 text-xs" style={{ color: 'var(--muted)' }}>
                  {cards.length} card{cards.length > 1 ? 's' : ''}
                </span>
                <ChevronDown size={16} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} style={{ color: 'var(--muted)' }} />
              </button>
              {open && (
                <ul className="grid gap-px border-t sm:grid-cols-2" style={{ borderColor: 'var(--border)', background: 'var(--border)' }}>
                  {cards.map((c) => (
                    <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm" style={{ background: 'rgba(16,14,26,0.95)' }}>
                      <span className="relative h-14 w-10 shrink-0 overflow-hidden rounded-md" style={{ border: `1px solid ${RARITY[r].border}` }}>
                        <CardArt imageUrl={c.imageUrl} rarity={c.rarity} name={c.name} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c.name}</span>
                        <span className="block truncate text-[11px]" title={c.description} style={{ color: 'var(--subtle)' }}>
                          <span className="mono">{cardCode(c.imageUrl) ?? RARITY[r].label}</span>
                          {c.description ? ` · ${c.description}` : ''}
                        </span>
                      </span>
                      <span className="mono text-xs tabular-nums" style={{ color: 'var(--muted)' }}>Power {c.powerScore}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>

      <h3 className="mt-6 text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
        How it works
      </h3>
      <ul className="mt-2 grid gap-2 md:grid-cols-2">
        {RULES.map((rule) => (
          <li key={rule} className="flex gap-2 text-sm text-pretty" style={{ color: 'var(--ink-2)' }}>
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--violet)' }} />
            {rule}
          </li>
        ))}
      </ul>
    </section>
  )
}
