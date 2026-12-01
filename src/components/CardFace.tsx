import type { CSSProperties } from 'react'
import type { Rarity } from '@/lib/api'
import { cardNumber } from '@/lib/artResolve'
import { PALETTE } from './art'
import { CardArt } from './CardArt'
import { RARITY, SERIES_NAME } from './rarity'

interface CardFrontProps {
  name: string
  rarity: Rarity
  powerScore: number
  copies?: number
  /** This card's own artwork file. Falls back to the rarity image, then a drawn card. */
  imageUrl?: string
  /** Plays the legendary shine sweep once (used when a card is revealed). */
  shine?: boolean
}

/** Text that scales with the slab width, so the label stays readable on small tiles. */
const fs = (cqw: number, min: number, max: number): CSSProperties => ({ fontSize: `clamp(${min}px, ${cqw}cqw, ${max}px)` })

/** Translucent acrylic case with a metallic edge and a rarity-coloured halo. */
function slabFrame(border: string, glow: string): CSSProperties {
  return {
    borderRadius: '5.5cqw',
    padding: '3.4cqw',
    gap: '2.4cqw',
    background:
      'linear-gradient(145deg, rgba(255,255,255,0.30) 0%, rgba(255,255,255,0.07) 30%, rgba(255,255,255,0.03) 58%, rgba(255,255,255,0.18) 100%), #0b0b11',
    border: '1px solid rgba(255,255,255,0.42)',
    boxShadow: `0 0 0 1.5px ${border}, ${glow}, inset 0 1px 0 rgba(255,255,255,0.55), inset 0 0 0 1px rgba(255,255,255,0.14)`,
  }
}

export function CardFront({ name, rarity, powerScore, copies, imageUrl, shine }: CardFrontProps) {
  const theme = RARITY[rarity]
  const number = cardNumber(imageUrl)
  const legendary = rarity === 'LEGENDARY'

  return (
    <div className="h-full w-full" style={{ containerType: 'inline-size' }}>
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden${legendary ? ` legendary-shine${shine ? ' shine-on' : ''}` : ''}`}
        style={slabFrame(theme.border, theme.glow)}
      >
        <header
          className="shrink-0"
          style={{
            borderRadius: '2.6cqw',
            padding: '2cqw 2.6cqw',
            background: 'linear-gradient(180deg, #1b1b26, #0c0c12)',
            border: '1px solid rgba(203,213,225,0.28)',
          }}
        >
          <div className="flex items-baseline justify-between gap-1">
            <span className="truncate font-semibold uppercase" style={{ ...fs(3.7, 4.5, 10), color: PALETTE.silver, letterSpacing: '0.07em' }}>
              {SERIES_NAME}
            </span>
            <span className="mono shrink-0 font-semibold" style={{ ...fs(4.2, 5, 11), color: PALETTE.chartreuse }}>
              #{number ?? '--'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1" style={{ marginTop: '1.4cqw' }}>
            <span
              className="whitespace-nowrap rounded-full font-bold uppercase"
              style={{
                ...fs(4.1, 5, 10),
                color: theme.color,
                background: 'rgba(255,255,255,0.07)',
                border: `1px solid ${theme.border}`,
                padding: '0.6cqw 2.2cqw',
                letterSpacing: '0.06em',
              }}
            >
              {theme.label} {theme.grade}
            </span>
            <span className="flex items-baseline" style={{ gap: '1.2cqw' }}>
              <span className="font-semibold uppercase" style={{ ...fs(3.3, 4, 9), color: PALETTE.silver, letterSpacing: '0.08em' }}>
                Power
              </span>
              <span className="display font-bold leading-none tabular-nums" style={{ ...fs(6, 7, 16), color: theme.color }}>
                {powerScore}
              </span>
            </span>
          </div>
        </header>

        <div
          className="relative min-h-0 flex-1 overflow-hidden"
          style={{
            borderRadius: '3cqw',
            background: theme.face,
            border: `1px solid ${theme.border}`,
            boxShadow: theme.rim ? `inset 0 0 0 1px ${theme.rim}99` : undefined,
          }}
        >
          <CardArt
            imageUrl={imageUrl}
            rarity={rarity}
            name={name}
            overlay={
              <span
                className="display absolute font-bold"
                style={{
                  ...fs(11, 10, 22),
                  left: '3cqw',
                  bottom: '2cqw',
                  color: theme.color,
                  letterSpacing: '-0.05em',
                  textShadow: '0 1px 8px rgba(7,7,10,0.9)',
                }}
              >
                CC
              </span>
            }
          />
          {copies && copies > 1 ? (
            <span
              className="mono absolute rounded-full font-medium"
              style={{ ...fs(4, 5, 10), right: '2.4cqw', top: '2.4cqw', padding: '0.6cqw 2cqw', background: 'rgba(7,7,10,0.68)', color: '#f4f5f8' }}
            >
              x{copies}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center justify-center text-center" style={{ height: '14cqw' }}>
          <p className="display line-clamp-2 text-pretty font-semibold leading-tight" style={{ ...fs(7.2, 8, 15), color: '#f4f5f8' }}>
            {name}
          </p>
        </div>

        <span className="slab-sheen" aria-hidden />
        {legendary && <span className="slab-holo" aria-hidden />}
      </div>
    </div>
  )
}

export function CardBack() {
  return (
    <div className="h-full w-full" style={{ containerType: 'inline-size' }}>
      <div className="relative flex h-full w-full overflow-hidden" style={slabFrame('#94A3B8', '0 8px 22px rgba(7,7,10,0.4)')}>
        <div
          className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden"
          style={{
            borderRadius: '3cqw',
            background: `radial-gradient(110% 80% at 50% 0%, ${PALETTE.violet} 0%, #0d0b14 55%, ${PALETTE.obsidian} 100%)`,
            border: `1px solid ${PALETTE.silver}66`,
          }}
        >
          <div className="absolute inset-x-0 top-0" style={{ height: '1.6cqw', background: `linear-gradient(90deg, ${PALETTE.silver}, ${PALETTE.chartreuse}, ${PALETTE.silver})` }} />
          <div
            className="flex items-center justify-center rounded-full"
            style={{ width: '40cqw', height: '40cqw', border: `1.5px solid ${PALETTE.silver}`, boxShadow: `0 0 22px ${PALETTE.violet}` }}
          >
            <span className="display font-bold" style={{ ...fs(17, 16, 44), color: PALETTE.chartreuse, letterSpacing: '-0.06em', textShadow: `0 0 14px ${PALETTE.chartreuse}88` }}>
              CC
            </span>
          </div>
          <span className="mono font-medium" style={{ ...fs(4.6, 7, 11), marginTop: '3cqw', color: PALETTE.silver, letterSpacing: '0.08em' }}>
            $CPACK
          </span>
        </div>
        <span className="slab-sheen" aria-hidden />
      </div>
    </div>
  )
}
