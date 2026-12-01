import { motion } from 'framer-motion'

interface RaysProps {
  /** "r,g,b" of the main ray colour. */
  color?: string
  /** "r,g,b" of the secondary ray colour. */
  secondary?: string
  strength?: number
}

const MASK = 'radial-gradient(circle, #000 0%, rgba(0,0,0,0.65) 16%, transparent 46%)'

/** Slowly rotating burst of light rays centred in the viewport. */
export function Rays({ color = '217,249,91', secondary = '124,58,237', strength = 1 }: RaysProps) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 h-[150vmax] w-[150vmax]"
      style={{
        x: '-50%',
        y: '-50%',
        background: `repeating-conic-gradient(from 0deg, rgba(${color},0.55) 0deg 1.6deg, transparent 1.6deg 9deg, rgba(${secondary},0.5) 9deg 10.6deg, transparent 10.6deg 22deg)`,
        WebkitMaskImage: MASK,
        maskImage: MASK,
      }}
      initial={{ opacity: 0, rotate: 0, scale: 0.6 }}
      animate={{ opacity: strength, rotate: 70, scale: 1 }}
      transition={{ opacity: { duration: 0.9 }, scale: { duration: 1.2 }, rotate: { duration: 9, ease: 'linear' } }}
    />
  )
}
