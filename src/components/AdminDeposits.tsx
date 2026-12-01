import { useState } from 'react'
import { Loader2, ShieldCheck } from 'lucide-react'
import { adminApi, ApiRequestError, type UnmatchedDeposit } from '@/lib/api'
import { formatCc, formatUtc } from '@/lib/format'

const TOKEN_KEY = 'cpack.admin'
type Status = UnmatchedDeposit['status']

export function AdminDeposits() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '')
  const [status, setStatus] = useState<Status>('PENDING')
  const [rows, setRows] = useState<UnmatchedDeposit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async (nextStatus: Status = status) => {
    setBusy(true)
    setError(null)
    try {
      sessionStorage.setItem(TOKEN_KEY, token)
      setRows((await adminApi.list(token, nextStatus)).deposits)
    } catch (err) {
      setRows(null)
      setError(err instanceof ApiRequestError ? err.message : 'Could not load deposits.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="glass-card rounded-3xl p-5">
      <h2 className="display flex items-center gap-2 text-xl font-bold">
        <ShieldCheck size={18} /> Unmatched deposits
      </h2>
      <p className="mt-1 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
        $CC transfers that carried no valid memo and came from an unlinked wallet. Assign each one to a player or reject it.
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
        {(['PENDING', 'RESOLVED', 'REJECTED'] as const).map((s) => (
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

      {rows && rows.length === 0 && (
        <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>Nothing here.</p>
      )}
      <ul className="mt-2 space-y-2">
        {rows?.map((d) => (
          <DepositRow key={d.txHash} deposit={d} token={token} onDone={() => load()} />
        ))}
      </ul>
    </section>
  )
}

function DepositRow({ deposit: d, token, onDone }: { deposit: UnmatchedDeposit; token: string; onDone: () => Promise<void> }) {
  const [ref, setRef] = useState('')
  const [link, setLink] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const act = async (fn: () => Promise<string>) => {
    setBusy(true)
    setMsg(null)
    try {
      setMsg(await fn())
      await onDone()
    } catch (err) {
      setMsg(err instanceof ApiRequestError ? err.message : 'Failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="glass-inner rounded-2xl p-3 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <span className="display text-lg font-bold tabular-nums">{formatCc(d.amountCc)} $CC</span>
        <span className="text-xs" style={{ color: 'var(--muted)' }}>{formatUtc(d.createdAt)}</span>
      </div>
      <dl className="mono mt-1 space-y-0.5 text-[11px]" style={{ color: 'var(--ink-2)' }}>
        <div className="break-all"><dt className="inline" style={{ color: 'var(--muted)' }}>from </dt><dd className="inline">{d.senderAddress ?? 'unknown'}</dd></div>
        <div className="break-all"><dt className="inline" style={{ color: 'var(--muted)' }}>memo </dt><dd className="inline">{d.memo ?? 'none'}</dd></div>
        <div className="break-all"><dt className="inline" style={{ color: 'var(--muted)' }}>tx </dt><dd className="inline">{d.txHash}</dd></div>
      </dl>

      {d.status === 'PENDING' ? (
        <div className="mt-3 space-y-2">
          <input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder="Player memo code or user id"
            aria-label="Player memo code or user id"
            className="mono min-h-[44px] w-full rounded-full bg-white/[0.06] px-4 text-xs outline-none"
          />
          {d.senderAddress && (
            <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--ink-2)' }}>
              <input type="checkbox" checked={link} onChange={(e) => setLink(e.target.checked)} className="h-4 w-4" />
              Also link this wallet to the player
            </label>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || ref.trim().length === 0}
              onClick={() =>
                void act(async () => {
                  const r = await adminApi.assign(token, d.txHash, ref, link && d.senderAddress !== null)
                  return `Credited ${r.creditedCc} $CC to the play balance${r.walletLinked ? ' and linked the wallet' : ''}.`
                })
              }
              className="min-h-[44px] flex-1 rounded-full px-4 text-xs font-semibold text-[color:var(--on-accent)] disabled:opacity-45"
              style={{ background: 'var(--accent)' }}
            >
              Assign and credit
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await adminApi.reject(token, d.txHash, 'Rejected by admin')
                  return 'Rejected.'
                })
              }
              className="min-h-[44px] rounded-full px-4 text-xs font-semibold disabled:opacity-45"
              style={{ background: 'var(--surface-muted)', color: 'var(--danger)' }}
            >
              Reject
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>
          {d.status === 'RESOLVED' ? `Credited to ${d.resolvedUserId ?? 'a player'}` : `Rejected${d.note ? `: ${d.note}` : ''}`}
        </p>
      )}
      <p className="mt-1 min-h-[16px] text-xs" aria-live="polite" style={{ color: 'var(--muted)' }}>{msg}</p>
    </li>
  )
}
