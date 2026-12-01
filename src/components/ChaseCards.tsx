import type { CatalogInfo } from '@/lib/api'
import { trimDecimal } from '@/lib/format'
import { CardFront } from './CardFace'

/** The pool's top cards shown as real card faces, with the exact buyback price under each. */
export function ChaseCards({ catalog }: { catalog: CatalogInfo | null }) {
  const chase = (catalog?.cards ?? []).filter((c) => c.rarity === 'LEGENDARY' || c.rarity === 'EPIC').slice(0, 4)
  if (chase.length === 0) return null

  return (
    <section aria-labelledby="chase-title">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id="chase-title" className="display text-2xl font-bold">Chase cards</h2>
        <span className="text-xs" style={{ color: 'var(--muted)' }}>Top of the pool</span>
      </div>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {chase.map((c) => {
          // The price depends on the pack the card comes from, so show the best one.
          const best = Math.max(0, ...(catalog?.tiers ?? []).map((t) => Number(t.buyback[c.rarity])))
          const sells = best > 0
          return (
            <li key={c.id} className="glass-card rounded-2xl p-3">
              <div className="mx-auto aspect-[5/8] w-full max-w-[180px]">
                <CardFront name={c.name} rarity={c.rarity} powerScore={c.powerScore} imageUrl={c.imageUrl} />
              </div>
              <p className="mt-3 text-center text-xs font-semibold tabular-nums" style={{ color: sells ? 'var(--accent)' : 'var(--subtle)' }}>
                {sells ? `Buyback up to ${trimDecimal(String(best))} $CC` : 'No buyback'}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
