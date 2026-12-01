import postgres from 'postgres'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')

export const sql = postgres(url, { max: 10, onnotice: () => {} })

export type Rarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY'

export interface CatalogCard {
  id: string
  name: string
  rarity: Rarity
  drop_weight: number
  power_score: number
  image_url: string
  /** Exact decimal string; present when the query selects it. */
  buyback_cc?: string
}
