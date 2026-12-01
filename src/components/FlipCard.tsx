import { motion } from 'framer-motion'
import type { OpenedCard } from '@/lib/api'
import { CardBack, CardFront } from './CardFace'
import { RARITY } from './rarity'

interface FlipCardProps {
  card: OpenedCard
  flipped: boolean
  index: number
  onFlip: () => void
}

export function FlipCard({ card, flipped, index, onFlip }: FlipCardProps) {
  const theme = RARITY[card.rarity]
  return (
    <motion.div
      className="card-scene aspect-[5/8] w-full"
      initial={{ opacity: 0, y: 28, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 26, delay: index * 0.08 }}
    >
      <button
        type="button"
        onClick={onFlip}
        disabled={flipped}
        aria-label={flipped ? `${card.name}, ${theme.label}` : `Reveal card ${index + 1}`}
        className="block h-full w-full rounded-2xl"
        style={{ cursor: flipped ? 'default' : 'pointer' }}
      >
        <motion.div
          className="card-flipper relative h-full w-full"
          animate={{ rotateY: flipped ? 180 : 0, scale: flipped && card.rarity !== 'COMMON' ? [1, 1.08, 1] : 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          whileTap={flipped ? undefined : { scale: 0.97 }}
        >
          <div className="card-side absolute inset-0">
            <CardBack />
          </div>
          <div className="card-side absolute inset-0" style={{ transform: 'rotateY(180deg)' }}>
            <CardFront name={card.name} rarity={card.rarity} powerScore={card.powerScore} imageUrl={card.imageUrl} shine={flipped} />
          </div>
        </motion.div>
      </button>
    </motion.div>
  )
}
