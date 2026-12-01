import { useState } from 'react'
import { Loader2, Pause, Play } from 'lucide-react'
import { toast } from 'sonner'
import { adminApi, ApiRequestError, type AdminBuyback as BuybackData } from '@/lib/api'
import { isAmount, trimDecimal } from '@/lib/format'

const TOKEN_KEY = 'cpack.admin'
const PRESETS = ['50', '200', '500']

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="glass-inner rounded-2xl px-3.5 py-3">
      <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>{label}</dt>
      <dd className="display mt-0.5 text-lg font-bold tabular-nums">{value}</dd>
      {note && <p className="mt-0.5 text-[11px]" style={{ color: 'var(--subtle)' }}>{note}</p>}
    </div>
  )
}

/** Admin only: the buyback pool balance, treasury figures and a form to fund the pool. Players never see these numbers. */
export function AdminBuyback() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '')
  const [data, setData] = useState<BuybackData | null>(null)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (action: () => Promise<BuybackData>, done?: string) => {
    setBusy(true)
    setError(null)
    try {
      sessionStorage.setItem(TOKEN_KEY, token)
      setData(await action())
      if (done) toast.success(done)
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Request failed.')
    } finally {
      setBusy(false)
    }
  }

  const fund = () => {
    if (!isAmount(amount)) return setError('Enter an amount like 200 or 12.5')
    void run(() => adminApi.updateBuyback(token, { top_up_cc: amount }), `Added ${trimDecimal(amount)} $CC to the buyback pool.`).then(() => setAmount(''))
  }

  const pool = data?.pool
  const t = data?.treasury

  return (
    <section className="glass-card rounded-3xl p-5">
      <h2 className="display text-xl font-bold">Buyback pool</h2>
      <p className="mt-1 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
        The balance below is only visible here. Players just see whether a card can be sold or "Buyback paused".
      </p>

      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => adminApi.buyback(token)) }}>
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Admin token"
          aria-label="Admin token"
          autoComplete="off"
          className="mono glass-inner min-h-[44px] min-w-0 flex-1 rounded-full px-4 text-xs outline-none"
        />
        <button type="submit" disabled={busy || !token} className="min-h-[44px] rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)] disabled:opacity-45" style={{ background: 'var(--accent)' }}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : 'Load'}
        </button>
      </form>
      <p className="mt-2 min-h-[16px] text-xs" aria-live="polite" style={{ color: 'var(--danger)' }}>{error}</p>

      {pool && t && data && (
        <div className="mt-2 space-y-4">
          <div className="glass-inner rounded-2xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>Pool balance</p>
                <p className="display mt-1 text-4xl font-bold tabular-nums" style={{ color: 'var(--accent)' }}>{trimDecimal(pool.balanceCc)} <span className="text-xl">$CC</span></p>
                <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  Reserve {trimDecimal(pool.reserveFloorCc)} $CC, available to pay {trimDecimal(pool.headroomCc)} $CC
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => adminApi.updateBuyback(token, { paused: !pool.paused }), pool.paused ? 'Buyback resumed.' : 'Buyback paused.')}
                className="flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-45"
                style={{ background: 'var(--surface-muted)', color: pool.paused ? 'var(--accent)' : 'var(--ink)' }}
              >
                {pool.paused ? <><Play size={14} /> Resume</> : <><Pause size={14} /> Pause</>}
              </button>
            </div>
            <p className="mt-2 text-xs font-semibold" style={{ color: pool.open ? 'var(--success)' : '#fbbf24' }}>
              Players currently see: {pool.open ? 'buyback open' : 'Buyback paused'}
            </p>
          </div>

          <form className="glass-inner rounded-2xl p-4" onSubmit={(e) => { e.preventDefault(); fund() }}>
            <label htmlFor="fund-amount" className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
              Fund buyback pool ($CC)
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button key={p} type="button" onClick={() => setAmount(p)} className="min-h-[44px] rounded-full px-4 text-sm font-semibold"
                  style={amount === p ? { background: 'var(--accent)', color: 'var(--on-accent)' } : { background: 'var(--surface-muted)', color: 'var(--ink)' }}>
                  +{p}
                </button>
              ))}
              <input
                id="fund-amount"
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                onChange={(e) => setAmount(e.target.value.trim())}
                placeholder="Custom amount"
                className="min-h-[44px] min-w-[8rem] flex-1 rounded-full bg-transparent px-4 text-sm outline-none"
                style={{ border: '1px solid var(--border)' }}
              />
              <button type="submit" disabled={busy || !amount} className="min-h-[44px] rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)] disabled:opacity-45" style={{ background: 'var(--accent)' }}>
                Fund pool
              </button>
            </div>
            <p className="mt-2 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
              Adds to the pool balance in one locked transaction. Deposits and vault conversions also add {data.economics.fundingPct}% on their own.
            </p>
          </form>

          <dl className="grid gap-2 sm:grid-cols-2">
            <Stat label="Funded in total" value={`${trimDecimal(pool.fundedTotalCc)} $CC`} />
            <Stat label="Paid out in buybacks" value={`${trimDecimal(pool.paidTotalCc)} $CC`} />
            <Stat label="Total deposits" value={`${trimDecimal(t.totalDepositsCc)} $CC`} note={`${t.depositCount} transfers`} />
            <Stat label="Pending withdrawals" value={`${trimDecimal(t.pendingWithdrawalsCc)} $CC`} note={`${t.pendingWithdrawalCount} waiting for payout`} />
            <Stat label="Withdrawals paid" value={`${trimDecimal(t.paidWithdrawalsCc)} $CC`} />
            <Stat label="Vault balances owed" value={`${trimDecimal(t.vaultLiabilityCc)} $CC`} note="what players could withdraw" />
            <Stat label="Play balances" value={`${trimDecimal(t.playBalancesCc)} $CC`} note="prepaid, not withdrawable" />
          </dl>

          <div>
            <h3 className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
              Payout per pack vs the {data.economics.fundingPct}% pool share
            </h3>
            <p className="mt-1 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
              Expected = average buyback if a player sells all 5 cards. Target 55-58% of the price, always under the pool share. Max = five
              Legendaries, which the pool covers over time and by pausing when low.
            </p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs tabular-nums">
                <thead style={{ color: 'var(--muted)' }}>
                  <tr>
                    <th className="py-1.5 pr-2 font-medium">Pack</th>
                    <th className="px-2 font-medium">Expected</th>
                    <th className="px-2 font-medium">% of price</th>
                    <th className="px-2 font-medium">Pool share</th>
                    <th className="px-2 font-medium">Of pool</th>
                    <th className="px-2 font-medium">Jackpot</th>
                    <th className="pl-2 text-right font-medium">Max pack</th>
                  </tr>
                </thead>
                <tbody>
                  {data.economics.tiers.map((e) => (
                    <tr key={e.tier} className="border-t" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-2 pr-2 font-medium" style={{ color: 'var(--ink)' }}>{e.name}</td>
                      <td className="px-2">{e.expectedPayoutCc} $CC</td>
                      <td className="px-2 font-semibold" style={{ color: e.inTarget ? 'var(--success)' : '#fbbf24' }}>{e.expectedPctOfPrice}%</td>
                      <td className="px-2">{e.fundingCc} $CC</td>
                      <td className="px-2 font-semibold" style={{ color: e.safe ? 'var(--success)' : 'var(--danger)' }}>{Math.round(e.ratio * 100)}%</td>
                      <td className="px-2">{e.jackpotMultiple}x</td>
                      <td className="pl-2 text-right">{trimDecimal(String(e.maxPayoutCc))} $CC</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
