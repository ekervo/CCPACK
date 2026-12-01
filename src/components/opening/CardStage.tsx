import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { BuybackReceipt, OpenedCard, Rarity } from '@/lib/api'
import { CardBack, CardFront } from '../CardFace'
import { trimDecimal } from '@/lib/format'
import { RARITY } from '../rarity'
import { SellButton } from '../SellButton'
import { Rays } from './Rays'

/** "r,g,b" aura colour per rarity. */
const AURA: Record<Rarity, string> = {
  COMMON: '100,116,139',
  RARE: '139,92,246',
  EPIC: '168,85,247',
  LEGENDARY: '217,249,91',
}

/** Steps: 0 card rises, 1 series, 2 power, 3 rarity, 4 flipped and settled. */
const FLIPPED = 4

interface CardStageProps {
  card: OpenedCard
  index: number
  total: number
  onNext: () => void
  onSkipAll: () => void
  /** Amount paid for this card if it has been sold. */
  soldAmount: string | null
  onSold: (receipt: BuybackReceipt) => void
}

export function CardStage({ card, index, total, onNext, onSkipAll, soldAmount, onSold }: CardStageProps) {
  const theme = RARITY[card.rarity]
  const aura = AURA[card.rarity]
  const fast = card.rarity === 'COMMON'
  const big = card.rarity === 'EPIC' || card.rarity === 'LEGENDARY'
  const [step, setStep] = useState(0)

  // The cards are already rolled by the server; these timers only pace the reveal.
  useEffect(() => {
    if (step >= FLIPPED) return
    const hold = step === 0 ? 650 : step === 3 ? (fast ? 450 : 800) : fast ? 380 : 560
    const id = setTimeout(() => setStep((s) => s + 1), hold)
    return () => clearTimeout(id)
  }, [step, fast])

  const textKey = step >= 3 ? 'rarity' : String(step)
  const line =
    step === 1
      ? { label: 'Series', value: 'Canton Pack', color: '#F8FAFC' }
      : step === 2
        ? { label: 'Power', value: String(card.powerScore), color: '#F8FAFC' }
        : { label: 'Rarity', value: theme.label, color: theme.color }

  return (
    <div
      className="absolute inset-0 flex flex-col items-center"
      onClick={() => step < FLIPPED && setStep(FLIPPED)}
    >
      {/* rarity-tinted atmosphere */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(70% 55% at 50% 62%, rgba(${aura},0.55) 0%, rgba(${aura},0.12) 45%, transparent 75%)` }}
        initial={{ opacity: 0 }}
        animate={{ opacity: step >= 3 ? 1 : 0.35 }}
        transition={{ duration: 0.6 }}
      />
      {big && step >= 3 && <Rays color={aura} secondary="124,58,237" strength={0.55} />}

      {/* staged text */}
      <div className="relative z-10 mt-[8dvh] flex h-24 flex-col items-center justify-start text-center" aria-live="polite">
        <AnimatePresence mode="wait">
          {step >= 1 && (
            <motion.div
              key={textKey}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
            >
              <p className="text-xs font-semibold uppercase" style={{ color: '#94A3B8', letterSpacing: '0.2em' }}>
                {line.label}
              </p>
              <p
                className="display mt-1 text-5xl font-bold"
                style={{ color: line.color, textShadow: step >= 3 ? `0 0 28px rgba(${aura},0.8)` : undefined }}
              >
                {line.value}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
        {big && step === 3 && <Lightning color={aura} />}
      </div>

      {/* the card */}
      <div className="relative z-10 mt-4" style={{ perspective: 1000 }}>
        <motion.div
          className="aspect-[5/8] w-[min(52vw,220px,22dvh)]"
          initial={{ y: 220, opacity: 0, scale: 0.9 }}
          animate={{ y: 0, opacity: 1, scale: step >= FLIPPED && big ? [1, 1.08, 1] : 1 }}
          transition={{ type: 'spring', stiffness: 160, damping: 20 }}
        >
          <motion.div
            className="card-flipper relative h-full w-full"
            animate={{ rotateY: step >= FLIPPED ? 180 : 0 }}
            transition={{ type: 'spring', stiffness: 150, damping: 18 }}
          >
            <div className="card-side absolute inset-0">
              <CardBack />
            </div>
            <div className="card-side absolute inset-0" style={{ transform: 'rotateY(180deg)' }}>
              <CardFront name={card.name} rarity={card.rarity} powerScore={card.powerScore} imageUrl={card.imageUrl} shine={step >= FLIPPED} />
            </div>
          </motion.div>
        </motion.div>
      </div>

      {/* controls */}
      <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-6 pb-8">
        {step >= FLIPPED && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex w-full max-w-xs flex-col items-center gap-3">
            <p className="display text-lg font-semibold" style={{ color: '#F8FAFC' }}>{card.name}</p>
            <ul className="flex flex-wrap justify-center gap-1.5 text-xs" aria-label="Card stats">
              <li className="rounded-full px-2.5 py-1 font-semibold" style={{ color: theme.color, border: `1px solid ${theme.border}` }}>
                {theme.label}
              </li>
              <li className="mono rounded-full px-2.5 py-1 tabular-nums" style={{ background: 'rgba(255,255,255,0.08)', color: '#F8FAFC' }}>
                Power {card.powerScore}
              </li>
              <li className="rounded-full px-2.5 py-1" style={{ background: 'rgba(255,255,255,0.08)', color: '#CBD5E1' }}>
                {card.canSell ? `Buyback ${trimDecimal(card.buybackCc)} $CC` : 'Keep or craft'}
              </li>
            </ul>
            <div className="flex gap-1.5" aria-label={`Card ${index + 1} of ${total}`}>
              {Array.from({ length: total }, (_, i) => (
                <span
                  key={i}
                  className="h-1.5 w-5 rounded-full"
                  style={{ background: i <= index ? 'var(--accent)' : 'rgba(255,255,255,0.18)' }}
                />
              ))}
            </div>
            {card.canSell && soldAmount === null ? (
              <div onClick={(e) => e.stopPropagation()} className="w-full">
                <SellButton
                  size="lg"
                  card={card}
                  soldAmount={soldAmount}
                  onSold={onSold}
                  onKeep={onNext}
                />
              </div>
            ) : (
              <>
                {soldAmount !== null && (
                  <SellButton size="lg" card={card} soldAmount={soldAmount} onSold={onSold} />
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onNext()
                  }}
                  className="min-h-[48px] w-full rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)]"
                  style={{ background: 'var(--accent)' }}
                >
                  {index + 1 < total ? 'Next card' : 'See all cards'}
                </button>
              </>
            )}
          </motion.div>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onSkipAll()
          }}
          className="min-h-[44px] px-4 text-sm font-medium"
          style={{ color: '#94A3B8' }}
        >
          Skip
        </button>
      </div>
    </div>
  )
}

/** Quick jagged bolt that flickers above the rarity text for Epic and Legendary pulls. */
function Lightning({ color }: { color: string }) {
  return (
    <motion.svg
      aria-hidden="true"
      className="pointer-events-none absolute -top-16 left-1/2 h-24 w-16 -translate-x-1/2"
      viewBox="0 0 60 100"
      fill="none"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 0.2, 1, 0.4, 0] }}
      transition={{ duration: 0.7 }}
      style={{ filter: `drop-shadow(0 0 8px rgb(${color}))` }}
    >
      <path d="M34 0 L18 38 L32 38 L14 100 L46 44 L32 44 L44 0 Z" fill={`rgb(${color})`} />
    </motion.svg>
  )
}
