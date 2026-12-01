import { useState } from 'react'
import { motion } from 'framer-motion'
import { Hammer, Loader2 } from 'lucide-react'
import { api, ApiRequestError, type CraftResult, type DepositInfo, type Inventory, type InventoryCard, type Profile } from '@/lib/api'
import { cmpDecimal, trimDecimal } from '@/lib/format'
import { CardFront } from './CardFace'
import { FlipCard } from './FlipCard'
import { RARITY } from './rarity'

interface CraftProps {
  inventory: Inventory
  profile: Profile
  info: DepositInfo | null
  onChanged: () => Promise<void>
}

const NEXT: Partial<Record<InventoryCard['rarity'], InventoryCard['rarity']>> = { COMMON: 'RARE', RARE: 'EPIC' }

export function Craft({ inventory, profile, info, onChanged }: CraftProps) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [result, setResult] = useState<CraftResult | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const need = info?.craftCopies ?? 3
  const fee = info?.craftFeeCc ?? '10'
  const candidates = inventory.cards
    .filter((c) => NEXT[c.rarity])
    .sort((a, b) => Number(b.copies >= need) - Number(a.copies >= need) || b.copies - a.copies)

  const craft = async (card: InventoryCard) => {
    if (busyId) return
    setBusyId(card.cardId)
    setError(null)
    try {
      const res = await api.craft(card.cardId)
      setResult(res)
      setRevealed(false)
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Crafting failed.')
    } finally {
      await onChanged()
      setBusyId(null)
    }
  }

  return (
    <section className="glass-card relative overflow-hidden rounded-3xl p-5">
      <div className="spectral-strip absolute inset-x-0 top-0 h-[3px]" />
      <h2 className="display flex items-center gap-2 text-xl font-bold">
        <Hammer size={18} /> Craft
      </h2>
      <p className="mt-1 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
        Burn {need} copies of the same Common or Rare card to mint one random card of the next tier. Costs{' '}
        <span className="font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>{trimDecimal(fee)} $CC</span> from your play
        balance (you have <span className="tabular-nums">{trimDecimal(profile.playBalanceCc)} $CC</span>). Burned cards are gone for good, and crafted cards are for collecting: they cannot be sold back for $CC.
      </p>

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-inner mt-4 rounded-2xl p-4"
          aria-live="polite"
        >
          <p className="text-center text-sm" style={{ color: 'var(--ink-2)' }}>
            {need} cards burned. Tap to reveal your new card.
          </p>
          <div className="mx-auto mt-3 w-28">
            <FlipCard card={result.card} index={0} flipped={revealed} onFlip={() => setRevealed(true)} />
          </div>
          {revealed && (
            <div className="mt-3 text-center">
              <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: RARITY[result.card.rarity].border }} />
                {result.card.name} ({RARITY[result.card.rarity].label})
              </p>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="mt-3 min-h-[44px] rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)]"
                style={{ background: 'var(--accent)' }}
              >
                Done
              </button>
            </div>
          )}
        </motion.div>
      )}

      <div className="mt-2 min-h-[20px] text-center text-xs" aria-live="polite">
        {error && <span style={{ color: 'var(--danger)' }}>{error}</span>}
      </div>

      {candidates.length === 0 ? (
        <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
          No Common or Rare cards yet. Open a pack first.
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {candidates.map((c) => {
            const ready = c.copies >= need
            const target = NEXT[c.rarity]
            return (
              <li key={c.cardId} className="glass-inner flex flex-col rounded-2xl p-2.5" style={{ opacity: ready ? 1 : 0.7 }}>
                <div className="mx-auto aspect-[5/8] w-24">
                  <CardFront name={c.name} rarity={c.rarity} powerScore={c.powerScore} imageUrl={c.imageUrl} />
                </div>
                <p className="mono mt-2 text-center text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  {c.copies}/{need} copies
                </p>
                <button
                  type="button"
                  disabled={!ready || busyId !== null || cmpDecimal(profile.playBalanceCc, fee) < 0}
                  onClick={() => void craft(c)}
                  className="mt-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[color:var(--on-accent)] disabled:cursor-not-allowed disabled:opacity-45"
                  style={{ background: 'var(--accent)' }}
                >
                  {busyId === c.cardId ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <>Craft to {target && RARITY[target].label}</>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
