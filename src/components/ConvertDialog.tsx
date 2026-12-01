import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiRequestError, type Profile, type VaultInfo } from '@/lib/api'
import { addDecimal, cmpDecimal, isAmount, subDecimal, trimDecimal } from '@/lib/format'
import { Modal } from './Modal'

interface ConvertDialogProps {
  vault: VaultInfo
  profile: Profile
  onClose: () => void
  onDone: () => Promise<void>
}

/** Moves vault $CC into the play balance. One way: play balance cannot be withdrawn. */
export function ConvertDialog({ vault, profile, onClose, onDone }: ConvertDialogProps) {
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const valid = isAmount(amount) && cmpDecimal(amount, '0') > 0
  const over = valid && cmpDecimal(amount, vault.balanceCc) > 0
  const problem = amount && !valid ? 'Enter an amount like 12.5' : over ? 'That is more than your vault balance.' : null
  const canSubmit = valid && !over && !busy

  const submit = async () => {
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      const res = await api.convertToPlay(amount)
      toast.success(`Moved ${trimDecimal(res.convertedCc)} $CC into your play balance.`)
      await onDone()
      onClose()
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not convert.')
      setBusy(false)
    }
  }

  return (
    <Modal title="Convert to play balance" onClose={onClose}>
      <p className="text-sm text-pretty" style={{ color: 'var(--muted)' }}>
        Move vault $CC into your play balance to open packs and craft. This is one way: play balance cannot be withdrawn.
      </p>

      <label htmlFor="convert-amount" className="mt-4 block text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
        Amount ($CC)
      </label>
      <div className="glass-inner mt-1.5 flex items-center gap-2 rounded-full px-4">
        <input
          id="convert-amount"
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          value={amount}
          onChange={(e) => setAmount(e.target.value.trim())}
          placeholder="0"
          className="min-h-[48px] min-w-0 flex-1 bg-transparent text-lg font-semibold tabular-nums outline-none"
        />
        <button
          type="button"
          onClick={() => setAmount(trimDecimal(vault.balanceCc))}
          className="min-h-[36px] rounded-full px-3 text-xs font-semibold"
          style={{ background: 'var(--surface-muted)', color: 'var(--accent)' }}
        >
          Max
        </button>
      </div>

      <dl className="glass-inner mt-4 space-y-1.5 rounded-2xl px-4 py-3 text-sm tabular-nums">
        <div className="flex justify-between">
          <dt style={{ color: 'var(--muted)' }}>Vault after</dt>
          <dd className="font-semibold">{valid && !over ? `${trimDecimal(subDecimal(vault.balanceCc, amount))} $CC` : '-'}</dd>
        </div>
        <div className="flex justify-between">
          <dt style={{ color: 'var(--muted)' }}>Play balance after</dt>
          <dd className="font-semibold">{valid && !over ? `${trimDecimal(addDecimal(profile.playBalanceCc, amount))} $CC` : '-'}</dd>
        </div>
      </dl>

      <p className="mt-2 min-h-[18px] text-xs" aria-live="polite" style={{ color: 'var(--danger)' }}>
        {error ?? problem}
      </p>

      <button
        type="button"
        onClick={() => void submit()}
        disabled={!canSubmit}
        className="mt-1 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)] disabled:cursor-not-allowed disabled:opacity-45"
        style={{ background: 'var(--accent)' }}
      >
        {busy ? (
          <>
            <Loader2 size={16} className="animate-spin" /> Converting...
          </>
        ) : (
          `Move${valid && !over ? ` ${trimDecimal(amount)} $CC` : ''} to play balance`
        )}
      </button>
    </Modal>
  )
}
