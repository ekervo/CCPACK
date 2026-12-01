import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  api,
  ApiRequestError,
  type BuybackReceipt,
  type CatalogInfo,
  type OpenPackResult,
  type PackTierInfo,
  type PackType,
  type Profile,
} from '@/lib/api'
import { cmpDecimal, trimDecimal } from '@/lib/format'
import { FlipCard } from './FlipCard'
import { PACK_THEME } from './PackArt'
import { PackTierCard, type TierCopy } from './PackTierCard'
import { PackOpening } from './opening/PackOpening'
import { RARITY } from './rarity'
import { SellButton } from './SellButton'

interface PackOpenerProps {
  profile: Profile
  catalog: CatalogInfo | null
  onChanged: () => Promise<void>
  onGoWallet: () => void
}

const RARITY_ORDER = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const
const cc = (v: string) => `${trimDecimal(v)} $CC`

/** Everything the showcase panel prints for one tier, built from the catalog row so nothing is hard-coded. */
function buildTier(t: PackTierInfo, profile: Profile): TierCopy {
  const paid = Number(t.priceCc) > 0
  const sells = Number(t.topBuybackCc) > 0
  const poolOpen = profile.buyback.open
  return {
    type: t.tier,
    imageUrl: t.imageUrl,
    badge: paid ? 'Paid' : 'Earned',
    title: t.name,
    price: paid ? cc(t.priceCc) : 'Free',
    priceNote: paid ? 'per pack' : `win ${profile.freePackThreshold} matches`,
    blurb: t.description,
    stats: [
      { label: 'Price per pack', value: paid ? cc(t.priceCc) : 'Free' },
      { label: 'Cards per pack', value: String(t.cards) },
      { label: 'Min. buyback', value: sells ? cc(t.minBuybackCc) : 'None' },
      { label: 'Top buyback', value: sells ? cc(t.topBuybackCc) : 'None' },
    ],
    bullets: [
      `${t.cards} cards per pack`,
      t.minRarity ? `At least 1 ${RARITY[t.minRarity].label} or better (sells for ${cc(t.buyback[t.minRarity])}+)` : 'Standard odds on every card',
      `Epic ${t.odds.EPIC}% and Legendary ${t.odds.LEGENDARY}% per card`,
      sells
        ? `Legendary jackpot: ${cc(t.topBuybackCc)}, ${trimDecimal(String(Math.round((Number(t.topBuybackCc) / Number(t.priceCc)) * 100) / 100))}x the price`
        : 'Fuel for crafting Common cards upward',
    ],
    buybackNote: !sells
      ? 'Free Pack cards cannot be bought back, because they add nothing to the buyback pool. Keep them or craft them up.'
      : poolOpen
        ? `Instant buyback is open: every card sells for a fixed price, from ${cc(t.minBuybackCc)} up to ${cc(t.topBuybackCc)}, paid from a deposit-funded pool. The price is locked in when you pull.`
        : 'The buyback pool is paused right now. You can still keep every card in your vault.',
    buybackTone: !sells ? 'none' : poolOpen ? 'open' : 'paused',
  }
}

export function PackOpener({ profile, catalog, onChanged, onGoWallet }: PackOpenerProps) {
  const [selected, setSelected] = useState<PackType>('BRONZE')
  const [openingType, setOpeningType] = useState<PackType | null>(null)
  const [result, setResult] = useState<OpenPackResult | null>(null)
  const [flipped, setFlipped] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [cinematic, setCinematic] = useState(false)
  const [sold, setSold] = useState<ReadonlyMap<string, string>>(new Map())

  const allFlipped = result !== null && flipped.size === result.cards.length
  const featured = (catalog?.cards ?? []).filter((c) => c.rarity !== 'COMMON').slice(0, 3)

  /** Why this pack cannot be opened right now (the server re-checks everything). */
  const blockReason = (t: PackTierInfo): string | null => {
    if (Number(t.priceCc) === 0) {
      return profile.freePacksAvailable >= 1 ? null : `Win ${profile.freePackThreshold} matches to earn a free pack.`
    }
    return cmpDecimal(profile.playBalanceCc, t.priceCc) >= 0
      ? null
      : `Your play balance is ${cc(profile.playBalanceCc)}; this pack costs ${cc(t.priceCc)}.`
  }

  const open = async (t: PackTierInfo) => {
    if (openingType || blockReason(t)) return
    setOpeningType(t.tier)
    setError(null)
    try {
      const res = await api.openPack(t.tier)
      setResult(res)
      setSold(new Map())
      setFlipped(new Set())
      setCinematic(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      await onChanged()
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not open the pack.')
      await onChanged()
    } finally {
      setOpeningType(null)
    }
  }

  const handleSold = (receipt: BuybackReceipt) => {
    setSold((prev) => new Map(prev).set(receipt.userCardId, receipt.amountCc))
    void onChanged()
  }

  const finishCinematic = () => {
    setCinematic(false)
    if (result) setFlipped(new Set(result.cards.map((_, i) => i)))
  }

  const flip = (i: number) => setFlipped((prev) => new Set(prev).add(i))
  const revealAll = () => result && setFlipped(new Set(result.cards.map((_, i) => i)))
  const reset = () => {
    setResult(null)
    setFlipped(new Set())
  }

  const best = result?.cards.reduce((a, b) => (RARITY_ORDER.indexOf(b.rarity) > RARITY_ORDER.indexOf(a.rarity) ? b : a))

  if (result) {
    const name = catalog?.tiers.find((t) => t.tier === result.packType)?.name ?? 'Pack'
    return (
      <section className="glass-card relative mx-auto w-full max-w-2xl overflow-hidden rounded-3xl p-5">
        {cinematic && <PackOpening result={result} onFinish={finishCinematic} sold={sold} onSold={handleSold} />}
        <div className="spectral-strip absolute inset-x-0 top-0 h-[3px]" />
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }}>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="display text-xl font-bold">{name}</h2>
            <span className="mono text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
              {flipped.size}/{result.cards.length} revealed
            </span>
          </div>

          {/* Centered rows: 5 cards read as 3 + 2 centered, never a lopsided grid. */}
          <div className="flex flex-wrap justify-center gap-3">
            {result.cards.map((card, i) => (
              <div key={card.instanceId} className="w-[calc((100%-1.5rem)/3)] sm:w-[calc((100%-2.25rem)/4)]">
                <FlipCard card={card} index={i} flipped={flipped.has(i)} onFlip={() => flip(i)} />
                {flipped.has(i) && (
                  <SellButton
                    card={card}
                    soldAmount={sold.get(card.instanceId) ?? null}
                    onSold={handleSold}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="mt-5 min-h-[44px]" aria-live="polite">
            {allFlipped && best ? (
              <p className="text-center text-sm" style={{ color: 'var(--ink-2)' }}>
                Best pull:{' '}
                <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                  <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: RARITY[best.rarity].border }} />
                  {best.name} ({RARITY[best.rarity].label})
                </span>
              </p>
            ) : (
              <p className="text-center text-sm" style={{ color: 'var(--muted)' }}>Tap a card to flip it.</p>
            )}
          </div>

          <div className="mt-3 flex gap-2">
            {!allFlipped && (
              <button type="button" onClick={revealAll} className="glass-inner min-h-[44px] flex-1 rounded-full px-4 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                Reveal all
              </button>
            )}
            {allFlipped && (
              <button
                type="button"
                onClick={reset}
                className="min-h-[44px] flex-1 rounded-full px-4 text-sm font-semibold text-[color:var(--on-accent)]"
                style={{ background: 'var(--accent)' }}
              >
                Back to the store
              </button>
            )}
          </div>
        </motion.div>
      </section>
    )
  }

  const info = catalog?.tiers.find((t) => t.tier === selected) ?? catalog?.tiers[0]
  if (!catalog || !info) {
    return (
      <p className="glass-card rounded-3xl p-6 text-center text-sm" style={{ color: 'var(--muted)' }}>
        Loading packs...
      </p>
    )
  }
  const tier = buildTier(info, profile)
  const paid = Number(info.priceCc) > 0
  const blocked = blockReason(info)

  return (
    <div className="space-y-4">
      {/* tier selector: every pack on sale, the chosen one opens below */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" role="tablist" aria-label="Pack tier">
        {catalog.tiers.map((t) => {
          const copy = buildTier(t, profile)
          const theme = PACK_THEME[t.tier]
          const active = t.tier === info.tier
          return (
            <button
              key={t.tier}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelected(t.tier)
                setError(null)
              }}
              className="glass-card flex min-h-[84px] flex-col items-start justify-between gap-2 rounded-2xl p-4 text-left transition-shadow"
              style={active ? { borderColor: theme.accent, boxShadow: `0 0 0 1px ${theme.accent}, 0 0 28px ${theme.glow.replace(/[\d.]+\)$/, '0.25)')}` } : undefined}
            >
              <span className="flex w-full flex-wrap items-baseline justify-between gap-x-2">
                <span className="display text-base font-bold">{t.name.replace(' Pack', '')}</span>
                <span className="display text-base font-bold tabular-nums" style={{ color: Number(t.priceCc) > 0 ? theme.accent : 'var(--ink)' }}>
                  {copy.price}
                </span>
              </span>
              <span
                className="flex items-center gap-1.5 text-[11px] font-semibold"
                style={{ color: copy.buybackTone === 'open' ? 'var(--success)' : copy.buybackTone === 'paused' ? '#fbbf24' : 'var(--subtle)' }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'currentColor' }} aria-hidden="true" />
                {copy.buybackTone === 'open' ? 'Instant buyback' : copy.buybackTone === 'paused' ? 'Buyback paused' : 'Keep or craft'}
              </span>
            </button>
          )
        })}
      </div>

      <PackTierCard
        tier={tier}
        ownedValue={paid ? cc(profile.playBalanceCc) : String(profile.freePacksAvailable)}
        ownedLabel={paid ? 'Your play balance' : 'Your free packs'}
        featured={featured}
        opening={openingType === info.tier}
        blockedReason={blocked}
        onFix={paid ? { label: 'Add $CC in Wallet', run: onGoWallet } : undefined}
        onRip={() => void open(info)}
      />
      <p className="min-h-[20px] text-center text-xs" aria-live="polite" style={{ color: 'var(--danger)' }}>
        {error}
      </p>
    </div>
  )
}
