import { motion } from 'framer-motion'
import type { PackType } from '@/lib/api'
import { PackArt } from '../PackArt'
import { Rays } from './Rays'

/** Seconds into the burst when the pack breaks apart. */
const BREAK_AT = 1.15

/** Deterministic glass shards flying out from the centre (no randomness in render). */
const SHARDS = Array.from({ length: 18 }, (_, i) => {
  const angle = ((i * 360) / 18 + (i % 3) * 9) * (Math.PI / 180)
  const dist = 130 + ((i * 37) % 150)
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    size: 16 + ((i * 13) % 30),
    spin: (i % 2 === 0 ? 1 : -1) * (160 + ((i * 29) % 200)),
    // three triangle shapes for a faceted glass look
    shape: [
      'polygon(50% 0%, 100% 100%, 0% 100%)',
      'polygon(0% 10%, 100% 0%, 60% 100%)',
      'polygon(20% 0%, 100% 70%, 0% 100%)',
    ][i % 3],
  }
})

/** Pack spins edge-on, shatters into glass, and a white-hot card appears just before the flash. */
export function Burst({ packType }: { packType: PackType }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ perspective: 900 }}>
      <Rays />

      <motion.div
        initial={{ scale: 0.85, rotateY: 0, opacity: 1 }}
        animate={{ scale: 1.25, rotateY: 540, opacity: [1, 1, 0] }}
        transition={{
          scale: { duration: BREAK_AT, ease: 'easeIn' },
          rotateY: { duration: BREAK_AT, ease: 'easeIn' },
          opacity: { duration: BREAK_AT + 0.05, times: [0, 0.95, 1] },
        }}
        style={{ transformStyle: 'preserve-3d' }}
      >
        <PackArt packType={packType} />
      </motion.div>

      {SHARDS.map((s, i) => (
        <motion.div
          key={i}
          aria-hidden="true"
          className="absolute"
          style={{
            width: s.size,
            height: s.size * 1.4,
            clipPath: s.shape,
            background: 'linear-gradient(135deg, rgba(255,255,255,0.95), rgba(217,249,91,0.75) 45%, rgba(124,58,237,0.7))',
            filter: 'drop-shadow(0 0 6px rgba(217,249,91,0.7))',
          }}
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.3, rotate: 0 }}
          animate={{ x: s.x, y: s.y, opacity: [0, 1, 1, 0], scale: 1.1, rotate: s.spin }}
          transition={{ delay: BREAK_AT, duration: 1.0, ease: 'easeOut', opacity: { delay: BREAK_AT, duration: 1.0, times: [0, 0.1, 0.7, 1] } }}
        />
      ))}

      {/* white-hot card silhouette, the "CC" card about to be revealed */}
      <motion.div
        aria-hidden="true"
        className="absolute flex aspect-[5/8] w-32 items-center justify-center rounded-2xl"
        style={{
          background: 'linear-gradient(160deg, #ffffff, #f2ffc4)',
          boxShadow: '0 0 40px 12px rgba(217,249,91,0.75), 0 0 110px 40px rgba(124,58,237,0.5)',
          rotate: -8,
        }}
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: BREAK_AT + 0.1, duration: 0.5, ease: 'easeOut' }}
      >
        <span className="display text-4xl font-bold" style={{ color: '#07070A', letterSpacing: '-0.04em' }}>
          CC
        </span>
      </motion.div>
    </div>
  )
}
