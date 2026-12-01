import { useState } from 'react'
import { Check, Copy, Loader2, Send } from 'lucide-react'
import { adminApi, ApiRequestError, type Withdrawal } from '@/lib/api'
import { formatUtc, trimDecimal } from '@/lib/format'

const TOKEN_KEY = 'cpack.admin'
type Status = Withdrawal['status']

export function AdminWithdrawals() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '')
  const [status, setStatus] = useState<Status>('PENDING')
  const [rows, setRows] = useState<Withdrawal[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async (next: Status = status) => {
    setBusy(true)
    setError(null)
    try {
      sessionStorage.setItem(TOKEN_KEY, token)
      setRows((await adminApi.withdrawals(token, next)).withdrawals)
    } catch (err) {
      setRows(null)
      setError(err instanceof ApiRequestError ? err.message : 'Could not load withdrawals.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="text-sm text-pretty" style={{ color: 'var(--muted)' }}>
        Send each payout by hand from the treasury wallet, then mark it paid here. Rejecting returns the full amount to the player.
      </p>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void load()
        }}
      >
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Admin token"
          aria-label="Admin token"
          autoComplete="off"
          className="mono glass-inner min-h-[44px] min-w-0 flex-1 rounded-full px-4 text-xs outline-none"
        />
        <button
          type="submit"
          disabled={busy || !token}
          className="min-h-[44px] rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)] disabled:opacity-45"
          style={{ background: 'var(--accent)' }}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : 'Load'}
        </button>
      </form>

      <div className="glass-inner mt-3 grid grid-cols-3 gap-1 rounded-full p-1" role="tablist" aria-label="Status filter">
        {(['PENDING', 'PAID', 'REJECTED'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => {
              setStatus(s)
              if (token) void load(s)
            }}
            className="min-h-[44px] rounded-full text-xs font-semibold"
            style={status === s ? { background: 'var(--accent)', color: 'var(--on-accent)' } : { color: 'var(--ink-2)' }}
          >
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <p className="mt-2 min-h-[16px] text-xs" aria-live="polite" style={{ color: 'var(--danger)' }}>{error}</p>
      {rows && rows.length === 0 && <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>Nothing here.</p>}
      <ul className="mt-2 space-y-2">
        {rows?.map((w) => (
          <WithdrawalRow key={w.id} w={w} token={token} onDone={() => load()} />
        ))}
      </ul>
    </div>
  )
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>{label}</p>
        <p className="mono break-all text-xs">{value}</p>
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
        style={{ background: 'var(--surface-muted)' }}
      >
        {copied ? <Check size={15} style={{ color: 'var(--success)' }} /> : <Copy size={15} />}
      </button>
    </div>
  )
}

function WithdrawalRow({ w, token, onDone }: { w: Withdrawal; token: string; onDone: () => Promise<void> }) {
  const [txHash, setTxHash] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const act = async (run: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await run()
      await onDone()
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Action failed.')
      setBusy(false)
    }
  }

  return (
    <li className="glass-inner space-y-2.5 rounded-2xl p-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="display text-lg font-bold tabular-nums" style={{ color: 'var(--accent)' }}>{trimDecimal(w.amountCc)} $CC</span>
        <span className="text-xs" style={{ color: 'var(--muted)' }}>{w.player} - {formatUtc(w.createdAt)}</span>
      </div>
      <CopyField label="Destination Party ID" value={w.destinationPartyId} />
      <CopyField label="Amount ($CC)" value={trimDecimal(w.amountCc)} />

      {w.status === 'PENDING' ? (
        <>
          <input
            value={txHash}
            onChange={(e) => setTxHash(e.target.value)}
            placeholder="Payout tx hash (optional)"
            aria-label="Payout transaction hash"
            className="mono glass-inner min-h-[44px] w-full rounded-full px-4 text-xs outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(() => adminApi.markPaid(token, w.id, txHash, ''))}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[color:var(--on-accent)] disabled:opacity-45"
              style={{ background: 'var(--accent)' }}
            >
              <Send size={14} /> Mark paid
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(() => adminApi.rejectWithdrawal(token, w.id, 'Rejected by admin'))}
              className="min-h-[44px] flex-1 rounded-full px-4 text-xs font-semibold disabled:opacity-45"
              style={{ background: 'var(--surface-muted)', color: 'var(--danger)' }}
            >
              Reject and refund
            </button>
          </div>
        </>
      ) : (
        <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          {w.status === 'PAID' ? 'Paid' : 'Rejected and refunded'}
          {w.processedAt ? ` ${formatUtc(w.processedAt)}` : ''}
          {w.txHash ? ` - tx ${w.txHash}` : ''}
          {w.adminNote ? ` - ${w.adminNote}` : ''}
        </p>
      )}
      <p className="min-h-[14px] text-xs" aria-live="polite" style={{ color: 'var(--danger)' }}>{error}</p>
    </li>
  )
}
