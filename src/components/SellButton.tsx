import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { api, ApiRequestError, type BuybackReceipt } from '@/lib/api'
import { trimDecimal } from '@/lib/format'

interface SellableCard {
  instanceId: string
  name: string
  buybackCc: string
  canSell: boolean
  /** The server's yes/no on whether the buyback pool can pay this price now. */
  payable: boolean
}

interface SellButtonProps {
  card: SellableCard
  /** Amount already paid for this card, if it was sold. */
  soldAmount: string | null
  onSold: (receipt: BuybackReceipt) => void
  size?: 'sm' | 'lg'
  /** lg only: renders a Keep button next to Sell. */
  onKeep?: () => void
}

const PAUSED_TEXT = 'Buyback pool paused. Keep it to your vault for now.'

/**
 * Sell-for-$CC control. Always shows the exact amount, asks for one
 * confirmation (selling is final), and treats a paused or underfunded pool as
 * a calm message, not an error. The server makes the final call on every sale.
 */
export function SellButton({ card, soldAmount, onSold, size = 'sm', onKeep }: SellButtonProps) {
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy'>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const large = size === 'lg'
  const amount = trimDecimal(card.buybackCc)

  if (soldAmount !== null) {
    return (
      <p className="text-center text-sm font-semibold" style={{ color: 'var(--success)' }}>
        Sold for {trimDecimal(soldAmount)} $CC
      </p>
    )
  }
  if (!card.canSell) return null

  const affordable = card.payable

  const sell = async () => {
    setStep('busy')
    setMessage(null)
    try {
      const { receipt } = await api.sellCard(card.instanceId)
      onSold(receipt)
    } catch (err) {
      setMessage(err instanceof ApiRequestError ? err.message : 'Could not sell this card.')
      setStep('idle')
    }
  }

  const base = `min-h-[44px] rounded-full text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${large ? 'w-full px-4 text-sm' : 'w-full px-2'}`
  const primary = { background: 'var(--accent)', color: 'var(--on-accent)' }
  const ghost = { background: 'var(--surface-muted)', color: 'var(--ink)' }

  return (
    <div className={large ? 'w-full' : 'mt-1.5 w-full'}>
      {step === 'confirm' || step === 'busy' ? (
        <>
          <p className="mb-2 text-center text-xs text-pretty" style={{ color: 'var(--ink-2)' }}>
            {large ? `Sell ${card.name} for ${amount} $CC? Instant buyback is final.` : `Sell for ${amount} $CC?`}
          </p>
          <div className="flex flex-col gap-1.5">
            <button type="button" disabled={step === 'busy'} onClick={() => setStep('idle')} className={base} style={ghost}>
              Cancel
            </button>
            <button type="button" disabled={step === 'busy'} onClick={() => void sell()} className={base} style={primary}>
              {step === 'busy' ? <Loader2 size={14} className="mx-auto animate-spin" /> : 'Confirm sale'}
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            disabled={!affordable}
            onClick={() => {
              setMessage(null)
              setStep('confirm')
            }}
            className={base}
            style={primary}
          >
            {affordable ? (large ? `Instant Buyback for ${amount} $CC` : `Sell for ${amount} $CC`) : 'Buyback paused'}
          </button>
          {large && onKeep && (
            <button type="button" onClick={onKeep} className={base} style={ghost}>
              Keep to Vault
            </button>
          )}
        </div>
      )}
      <p className="mt-1 min-h-[16px] text-center text-[11px] text-pretty" aria-live="polite" style={{ color: 'var(--muted)' }}>
        {message ?? (!affordable && step === 'idle' ? PAUSED_TEXT : '')}
      </p>
    </div>
  )
}
