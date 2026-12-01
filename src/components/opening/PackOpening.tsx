import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import type { BuybackReceipt, OpenPackResult } from '@/lib/api'
import { Burst } from './Burst'
import { CardStage } from './CardStage'

const BURST_MS = 2000
const ORDER = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const

interface PackOpeningProps {
  result: OpenPackResult
  /** Called when the sequence ends or is skipped. The caller then shows every card. */
  onFinish: () => void
  /** Instance id -> amount paid, for cards already sold. */
  sold: ReadonlyMap<string, string>
  onSold: (receipt: BuybackReceipt) => void
}

/**
 * Full-screen pack opening: pack spins and shatters into glass, white flash,
 * then each card rises, shows its series / power / rarity, and flips. Cards are
 * shown lowest rarity first so the best pull lands last. The result is already
 * decided by the server before this mounts; nothing here affects what you get.
 */
export function PackOpening({ result, onFinish, sold, onSold }: PackOpeningProps) {
  const [phase, setPhase] = useState<'burst' | 'cards'>('burst')
  const [index, setIndex] = useState(0)

  const cards = useMemo(
    () => [...result.cards].sort((a, b) => ORDER.indexOf(a.rarity) - ORDER.indexOf(b.rarity)),
    [result.cards],
  )

  useEffect(() => {
    const id = setTimeout(() => setPhase('cards'), BURST_MS)
    return () => clearTimeout(id)
  }, [])

  // Lock page scroll while the overlay is up, and let Escape skip.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFinish()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [onFinish])

  const card = cards[index]

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Opening your Canton Pack"
      className="fixed inset-0 z-[100] overflow-hidden"
      style={{ background: 'radial-gradient(90% 70% at 50% 40%, #1a0b33 0%, #07070A 70%)' }}
    >
      {phase === 'burst' && (
        <>
          <Burst packType={result.packType} />
          <div className="absolute inset-x-0 bottom-0 flex justify-center pb-8">
            <button type="button" onClick={onFinish} className="min-h-[44px] px-4 text-sm font-medium" style={{ color: '#94A3B8' }}>
              Skip
            </button>
          </div>
        </>
      )}

      {phase === 'cards' && card && (
        <CardStage
          key={card.instanceId}
          card={card}
          index={index}
          total={cards.length}
          onNext={() => (index + 1 < cards.length ? setIndex(index + 1) : onFinish())}
          onSkipAll={onFinish}
          soldAmount={sold.get(card.instanceId) ?? null}
          onSold={onSold}
        />
      )}

      {/* white flash that covers the swap from burst to cards */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30"
        style={{ background: 'radial-gradient(circle, #ffffff 0%, #f2ffc4 60%, #d9f95b 100%)' }}
        initial={{ opacity: 0 }}
        animate={phase === 'burst' ? { opacity: [0, 0, 0.25, 1] } : { opacity: 0 }}
        transition={
          phase === 'burst'
            ? { duration: BURST_MS / 1000, times: [0, 0.72, 0.85, 1], ease: 'easeIn' }
            : { duration: 0.55, ease: 'easeOut' }
        }
      />
    </div>,
    document.body,
  )
}
