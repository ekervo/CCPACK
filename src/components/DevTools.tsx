import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'

interface DevToolsProps {
  onChanged: () => Promise<void>
  onDeposit: () => Promise<unknown>
  /** false when deposits come from the live Canton feed, where simulating makes no sense. */
  canSimulateDeposit: boolean
}

/** Test helpers that stand in for the match feed and the Canton $CC transfer feed. Dev builds only. */
export function DevTools({ onChanged, onDeposit, canSimulateDeposit }: DevToolsProps) {
  const [busy, setBusy] = useState(false)
  const [amount, setAmount] = useState('25')
  const [lastTx, setLastTx] = useState<string | null>(null)

  const run = async (fn: () => Promise<unknown>, okMessage: string) => {
    setBusy(true)
    try {
      await fn()
      await onChanged()
      toast.success(okMessage)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  const deposit = async (txHash?: string) => {
    setBusy(true)
    try {
      const res = await api.devDeposit(amount, txHash)
      setLastTx(res.txHash)
      await Promise.all([onChanged(), onDeposit()])
      const w = res.worker
      if (w.credited > 0) toast.success(`Deposit confirmed: +${w.creditedCc} $CC to the play balance`)
      else if (w.duplicates > 0) toast.info('Duplicate tx_hash ignored. No credits added.')
      else if (w.unmatched > 0) toast.warning('Deposit had no matching memo and was parked for review.')
      else toast.error('Deposit was rejected as invalid.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  const btn = 'glass-inner min-h-[44px] flex-1 rounded-full px-3 text-xs font-semibold disabled:opacity-50'

  return (
    <section className="glass-inner rounded-2xl p-4">
      <p className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
        Canton Pack test tools (simulated $CC feed)
      </p>

      {canSimulateDeposit ? (
        <>
      <div className="mt-3 flex items-center gap-2">
        <label className="flex min-h-[44px] flex-1 items-center gap-2 rounded-full bg-white/[0.06] px-4 text-xs font-medium">
          <span style={{ color: 'var(--muted)' }}>$CC</span>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            aria-label="Deposit amount in $CC"
            className="mono w-full bg-transparent text-sm tabular-nums outline-none"
          />
        </label>
        <button type="button" disabled={busy} onClick={() => void deposit()} className={btn}>
          Simulate deposit
        </button>
      </div>
      <button
        type="button"
        disabled={busy || !lastTx}
        onClick={() => void deposit(lastTx ?? undefined)}
        className={`${btn} mt-2 w-full`}
      >
        Replay last deposit (duplicate test)
      </button>
        </>
      ) : (
        <p className="mt-3 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          Live Canton feed is on. Deposits are read from real $CC transfers to the treasury Party ID.
        </p>
      )}

      <div className="mt-2 flex gap-2">
        <button type="button" disabled={busy} onClick={() => void run(() => api.devMatchComplete(), 'Match win recorded')} className={btn}>
          Simulate match win
        </button>
        <button type="button" disabled={busy} onClick={() => void run(() => api.devGrantPlay('300'), '300 $CC added to the play balance')} className={btn}>
          Add 300 $CC (play)
        </button>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void run(() => api.devFundBuyback('10'), '10 $CC added to the buyback pool')}
        className={`${btn} mt-2 w-full`}
      >
        Fund buyback pool +10 $CC
      </button>
    </section>
  )
}
