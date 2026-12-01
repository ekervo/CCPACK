import { useState } from 'react'
import { Loader2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiRequestError, type VaultInfo } from '@/lib/api'
import { cmpDecimal, isAmount, isPartyId, subDecimal, trimDecimal } from '@/lib/format'
import { Modal } from './Modal'

interface WithdrawDialogProps {
  vault: VaultInfo
  hasPending: boolean
  onClose: () => void
  onDone: () => Promise<void>
}

export function WithdrawDialog({ vault, hasPending, onClose, onDone }: WithdrawDialogProps) {
  const [amount, setAmount] = useState('')
  const [party, setParty] = useState(vault.suggestedPartyId ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const partyOk = isPartyId(party.trim())
  const valid = isAmount(amount)
  const belowMin = valid && cmpDecimal(amount, vault.minWithdrawCc) < 0
  const overBalance = valid && cmpDecimal(amount, vault.balanceCc) > 0
  const problem = party && !partyOk
    ? 'Enter the full Party ID: a name, then ::1220 and 64 hex characters. Shortened IDs with ... do not work.'
    : hasPending
      ? 'You already have a withdrawal waiting to be paid.'
      : amount && !valid
        ? 'Enter an amount like 12.5'
        : belowMin
          ? `The minimum is ${trimDecimal(vault.minWithdrawCc)} $CC.`
          : overBalance
            ? 'That is more than your vault balance.'
            : null
  const canSubmit = partyOk && valid && !problem && !busy

  const submit = async () => {
    if (!canSubmit || busy) return
    setBusy(true)
    setError(null)
    try {
      await api.withdraw(amount, party.trim())
      toast.success('Withdrawal requested. An admin sends it manually, then it shows as Paid.')
      await onDone()
      onClose()
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not request the withdrawal.')
      setBusy(false)
    }
  }

  return (
    <Modal title="Withdraw $CC" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="withdraw-party" className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
            Destination Canton Party ID
          </label>
          <textarea
            id="withdraw-party"
            rows={3}
            spellCheck={false}
            autoComplete="off"
            value={party}
            onChange={(e) => setParty(e.target.value.replace(/\s+/g, ''))}
            placeholder="name::1220..."
            className="mono glass-inner mt-1.5 block w-full resize-none break-all rounded-2xl bg-transparent px-3 py-2.5 text-xs outline-none"
            style={{ color: 'var(--ink)' }}
          />
          <p className="mt-2 flex gap-2 rounded-2xl px-3 py-2 text-xs text-pretty" style={{ background: 'rgba(251,191,36,0.10)', color: '#FCD34D' }}>
            <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            Use a personal Canton wallet Party ID (such as Loop Wallet) with auto-accept enabled. Do not enter an exchange address that
            requires a memo or the treasury address.
          </p>
        </div>

        <div>
          <label htmlFor="withdraw-amount" className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
            Amount ($CC)
          </label>
          <div className="glass-inner mt-1.5 flex items-center gap-2 rounded-full px-4">
            <input
              id="withdraw-amount"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value.trim())}
              placeholder={`Min ${trimDecimal(vault.minWithdrawCc)}`}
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
          <p className="mt-2 flex justify-between text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            <span>Vault balance {trimDecimal(vault.balanceCc)} $CC</span>
            <span>
              After: {valid && !overBalance ? `${trimDecimal(subDecimal(vault.balanceCc, amount))} $CC` : '-'}
            </span>
          </p>
        </div>

        <ul className="space-y-1 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          <li>Minimum withdrawal: {trimDecimal(vault.minWithdrawCc)} $CC. One request at a time.</li>
          <li>The amount leaves your vault balance now. If the request is rejected it is refunded in full.</li>
          <li>Payouts are sent by hand from the treasury wallet, so they are not instant. Double-check the Party ID: a payout to a wrong address cannot be recalled.</li>
        </ul>

        <p className="min-h-[18px] text-xs" aria-live="polite" style={{ color: 'var(--danger)' }}>
          {error ?? (amount ? problem : null)}
        </p>

        <button
          type="submit"
          disabled={!canSubmit}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)] disabled:cursor-not-allowed disabled:opacity-45"
          style={{ background: 'var(--accent)' }}
        >
          {busy ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Requesting...
            </>
          ) : (
            `Request withdrawal${valid && !problem ? ` of ${trimDecimal(amount)} $CC` : ''}`
          )}
        </button>
      </form>
    </Modal>
  )
}
