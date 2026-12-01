import { Crown, Flame, Gem, Shield, type LucideIcon } from 'lucide-react'
import type { Rarity } from '@/lib/api'

export const SERIES_NAME = 'CANTON VAULT SERIES 01'

export interface RarityTheme {
  label: string
  /** Slab grade printed next to the rarity name. */
  grade: string
  /** Accent for labels and numbers on dark surfaces. */
  color: string
  /** Card frame colour. */
  border: string
  /** Optional thin inner rim (Epic and Legendary). */
  rim: string | null
  face: string
  glow: string
  Icon: LucideIcon
}

const FACE = (accent: string) => `radial-gradient(120% 80% at 50% 0%, ${accent} 0%, #0d0b14 55%, #07070A 100%)`

export const RARITY: Record<Rarity, RarityTheme> = {
  COMMON: {
    label: 'Common',
    grade: '8',
    color: '#CBD5E1',
    border: '#64748B',
    rim: null,
    face: FACE('#1d2030'),
    glow: '0 6px 18px rgba(0,0,0,0.45)',
    Icon: Shield,
  },
  RARE: {
    label: 'Rare',
    grade: '9',
    color: '#A78BFA',
    border: '#8B5CF6',
    rim: null,
    face: FACE('#3b1d78'),
    glow: '0 0 22px rgba(139,92,246,0.50), 0 8px 24px rgba(0,0,0,0.45)',
    Icon: Gem,
  },
  EPIC: {
    label: 'Epic',
    grade: '9.5',
    color: '#C084FC',
    border: '#A855F7',
    rim: '#D9F95B',
    face: FACE('#561a86'),
    glow: '0 0 26px rgba(168,85,247,0.55), 0 0 10px rgba(217,249,91,0.25), 0 10px 28px rgba(0,0,0,0.45)',
    Icon: Flame,
  },
  LEGENDARY: {
    label: 'Legendary',
    grade: '10',
    color: '#D9F95B',
    border: '#D9F95B',
    rim: '#EAFF9A',
    face: FACE('#4c1d95'),
    glow: '0 0 28px rgba(217,249,91,0.55), 0 0 64px rgba(124,58,237,0.55), 0 12px 34px rgba(0,0,0,0.5)',
    Icon: Crown,
  },
}
