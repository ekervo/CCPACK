import type { PackType } from '@/lib/api'
import { ART, PALETTE } from './art'
import { useArtSrc } from '@/lib/artManifest'

const METAL_TEXT = {
  letterSpacing: '0.14em',
  background: 'linear-gradient(180deg, #ffffff 0%, #aeb7c6 60%, #e6ebf3 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
} as const

/** Default artwork per pack tier; the catalog's `image_url` overrides it. */
export const PACK_IMAGE: Record<PackType, string> = {
  BRONZE: '/cards/pack_bronze_cpack.png',
  SILVER: '/cards/pack_silver_cpack.png',
  GOLD: '/cards/pack_gold_cpack.png',
  FREE: '/cards/pack_free_cpack.png',
}

export interface PackTheme {
  label: string
  /** Seal strip, ticker and badge colour. */
  accent: string
  /** Light and dark tones of the crimped foil edges. */
  ribLight: string
  ribDark: string
  glow: string
}

/** Metal of each tier: copper, silver, gold, and the lime-and-silver free pack. */
export const PACK_THEME: Record<PackType, PackTheme> = {
  BRONZE: { label: 'Bronze', accent: '#E9A66B', ribLight: '#e0a272', ribDark: '#7a4524', glow: 'rgba(233,166,107,0.55)' },
  SILVER: { label: 'Silver', accent: '#E2E8F0', ribLight: '#d5dbe6', ribDark: '#6f7a8c', glow: 'rgba(203,213,225,0.55)' },
  GOLD: { label: 'Gold', accent: '#F7CD4D', ribLight: '#f6dc8a', ribDark: '#8a6a1c', glow: 'rgba(247,205,77,0.6)' },
  FREE: { label: 'Free', accent: PALETTE.chartreuse, ribLight: '#c5ccd8', ribDark: '#7e8899', glow: 'rgba(217,249,91,0.45)' },
}

export const ribs = (dir: 'v' | 'h', t: PackTheme) =>
  `repeating-linear-gradient(${dir === 'v' ? '180deg' : '90deg'}, ${t.ribLight} 0 3px, ${t.ribDark} 3px 6px)`

/**
 * Sealed Canton Pack. Tries this tier's own file, then the shared `public/art/pack.png`,
 * then a drawn silver foil pouch. Only files that exist are requested.
 */
export function PackArt({ packType, imageUrl }: { packType: PackType; imageUrl?: string }) {
  const theme = PACK_THEME[packType]
  const { src, onError } = useArtSrc([imageUrl ?? PACK_IMAGE[packType], ART.pack])
  return (
    <div
      className="relative flex h-56 w-44 items-center justify-center"
      role="img"
      aria-label={`Canton Pack, ${theme.label} pack, $CPACK`}
      style={{ filter: `drop-shadow(0 0 18px ${theme.glow})` }}
    >
      {src ? (
        <img key={src} src={src} alt="" draggable={false} onError={onError} className="h-full w-full object-contain" />
      ) : (
        <DrawnPack packType={packType} />
      )}
    </div>
  )
}

function DrawnPack({ packType }: { packType: PackType }) {
  const theme = PACK_THEME[packType]
  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-2xl"
      style={{
        background: `radial-gradient(120% 70% at 50% 0%, ${PALETTE.violet} 0%, #0d0b14 55%, ${PALETTE.obsidian} 100%)`,
        boxShadow: `0 0 0 2px ${theme.ribLight}, 0 0 0 3px rgba(255,255,255,0.45), 0 16px 38px rgba(7,7,10,0.5)`,
      }}
    >
      {/* fine silver wave lines */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-60" viewBox="0 0 176 224" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${60 + i * 16} C 44 ${40 + i * 16}, 88 ${84 + i * 16}, 176 ${58 + i * 16}`}
            fill="none"
            stroke={PALETTE.silver}
            strokeOpacity={0.35 - i * 0.025}
            strokeWidth="0.8"
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(115deg, transparent 20%, rgba(255,255,255,0.10) 38%, transparent 52%)' }} />

      {/* ribbed crimp + chartreuse security seal */}
      <div className="absolute inset-x-0 top-0 h-3" style={{ background: ribs('h', theme) }} />
      <div className="absolute inset-x-0 bottom-0 h-3" style={{ background: ribs('h', theme) }} />
      <div
        className="absolute inset-x-0 top-[38px] h-1.5"
        style={{ background: theme.accent, boxShadow: `0 0 12px ${theme.accent}` }}
      />

      <div className="relative flex h-full flex-col items-center justify-center px-3 pt-4 text-center">
        <p className="display text-xl font-bold leading-none" style={METAL_TEXT}>CANTON</p>
        <p className="display mt-1 text-xl font-bold leading-none" style={METAL_TEXT}>PACK</p>
        <p className="mono mt-3 text-sm font-medium" style={{ color: theme.accent, textShadow: `0 0 10px ${theme.accent}88` }}>
          $CPACK
        </p>
        <span
          className="mt-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase"
          style={{
            letterSpacing: '0.12em',
            color: packType === 'FREE' ? theme.accent : PALETTE.obsidian,
            background: packType === 'FREE' ? 'transparent' : theme.accent,
            border: `1px solid ${theme.accent}`,
          }}
        >
          {theme.label}
        </span>
      </div>
    </div>
  )
}
