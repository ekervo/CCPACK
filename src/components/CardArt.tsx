import type { ReactNode } from 'react'
import type { Rarity } from '@/lib/api'
import { cardCode } from '@/lib/artResolve'
import { useArtSrc } from '@/lib/artManifest'
import { ART, PALETTE } from './art'
import { RARITY } from './rarity'

interface CardArtProps {
  /** This card's own artwork path, e.g. /cards/card_rare_guardian_06.png. */
  imageUrl?: string
  rarity: Rarity
  name: string
  /** Print the card name inside the fallback (use where the name is not shown nearby). */
  showName?: boolean
  /** Drawn on top of the real image only (never on the fallback). */
  overlay?: ReactNode
  className?: string
}

/**
 * Card artwork that can never look broken: the card's own file, then the shared
 * rarity image, then a drawn Canton fallback. Only files listed in the art manifest
 * are requested, so a missing file produces no failed request and no broken icon.
 */
export function CardArt({ imageUrl, rarity, name, showName = false, overlay, className = 'absolute inset-0 h-full w-full' }: CardArtProps) {
  const { src, onError } = useArtSrc([imageUrl, ART.card[rarity]])

  if (!src) return <CardArtFallback imageUrl={imageUrl} rarity={rarity} name={name} showName={showName} className={className} />
  return (
    <>
      <img key={src} src={src} alt="" draggable={false} onError={onError} className={`${className} object-cover`} />
      {overlay}
    </>
  )
}

const WAVES = Array.from({ length: 7 }, (_, i) => ({
  d: `M-10 ${150 + i * 14} C 40 ${120 + i * 14}, 110 ${184 + i * 14}, 210 ${144 + i * 14}`,
  opacity: 0.34 - i * 0.04,
}))

interface FallbackProps {
  imageUrl?: string
  rarity: Rarity
  name: string
  showName: boolean
  className: string
}

/** Obsidian and violet card art with silver wave lines, a chartreuse accent, the CC mark, the card code and rarity. */
export function CardArtFallback({ imageUrl, rarity, name, showName, className }: FallbackProps) {
  const theme = RARITY[rarity]
  const code = cardCode(imageUrl)
  const glow = `cpk-glow-${rarity}`

  return (
    <svg
      className={className}
      viewBox="0 0 200 280"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`${name}, ${theme.label}${code ? `, ${code}` : ''}`}
    >
      <defs>
        <radialGradient id={glow} cx="50%" cy="22%" r="70%">
          <stop offset="0%" stopColor="#261147" />
          <stop offset="55%" stopColor="#120c22" />
          <stop offset="100%" stopColor={PALETTE.obsidian} />
        </radialGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${glow})`} />
      {WAVES.map((w) => (
        <path key={w.d} d={w.d} fill="none" stroke="#CBD5E1" strokeOpacity={w.opacity} strokeWidth="0.8" />
      ))}
      <rect x="0" y="62" width="200" height="2.5" fill={PALETTE.chartreuse} opacity="0.85" />
      <circle cx="100" cy="124" r="44" fill="rgba(7,7,10,0.55)" stroke={theme.color} strokeWidth="1.6" />
      <text
        x="100"
        y="140"
        textAnchor="middle"
        className="display"
        fontSize="46"
        fontWeight="700"
        fill={theme.color}
        letterSpacing="-3"
      >
        CC
      </text>
      {code && (
        <text x="100" y="196" textAnchor="middle" className="mono" fontSize="11" fill="#CBD5E1" letterSpacing="2">
          {code}
        </text>
      )}
      {showName && (
        <text x="100" y="222" textAnchor="middle" className="display" fontSize="14" fontWeight="600" fill="#F8FAFC">
          {name}
        </text>
      )}
      <text x="100" y={showName ? 242 : 226} textAnchor="middle" className="mono" fontSize="9" fill={theme.color} letterSpacing="2.4">
        {theme.label.toUpperCase()}
      </text>
    </svg>
  )
}
