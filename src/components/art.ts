import type { Rarity } from '@/lib/api'

/**
 * Artwork slots. Drop generated images into `public/art/` with these exact
 * names; until a file exists the UI draws its built-in fallback instead.
 */
export const ART = {
  pack: '/art/pack.png',
  card: {
    COMMON: '/art/card_common.png',
    RARE: '/art/card_rare.png',
    EPIC: '/art/card_epic.png',
    LEGENDARY: '/art/card_legendary.png',
  } satisfies Record<Rarity, string>,
} as const

/** Canton Pack palette. */
export const PALETTE = {
  obsidian: '#07070A',
  violet: '#3B1866',
  silver: '#C5CCD8',
  chartreuse: '#D9F95B',
} as const
