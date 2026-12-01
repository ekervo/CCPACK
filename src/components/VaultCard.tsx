import { useEffect, useState } from 'react'
import { ArrowDownToLine, Repeat2 } from 'lucide-react'
import { api, type Profile, type VaultInfo, type Withdrawal } from '@/lib/api'
import { cmpDecimal, formatUtc, trimDecimal } from '@/lib/format'
import { ConvertDialog } from './ConvertDialog'
import { WithdrawDialog } from './WithdrawDialog'

const POLL_MS = 15000

const STATUS: Record<Withdrawal['status'], { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: '#fbbf24' },
  PAID: { label: 'Paid', color: 'var(--success)' },
  REJECTED: { label: 'Rejected, refunded', color: 'var(--danger)' },
}

interface VaultCardProps {
  profile: Profile
  onChanged: () => Promise<void>
}

/** The player's in-app $CC balance with withdrawal requests and conversion into pack credits. */
export function VaultCard({ profile, onChanged }: VaultCardProps) {
  const [vault, setVault] = useState<VaultInfo | null>(null)
  const [dialog, setDialog] = useState<'withdraw' | 'convert' | null>(null)

  // Re-read when the balance changes (a sale, a refund) and on a timer, so a payout shows up as Paid.
  useEffect(() => {
    let alive = true
    const load = () =>
      api
        .vault()
        .then((v) => {
          if (alive) setVault(v)
        })
        .catch(() => undefined)
    void load()
    const id = setInterval(() => void load(), POLL_MS)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [profile.ccBalance])

  const reload = async () => {
    setVault(await api.vault().catch(() => vault))
    await onChanged()
  }

  const pending = vault?.history.find((w) => w.status === 'PENDING') ?? null
  const canConvert = vault !== null && cmpDecimal(vault.balanceCc, '0') > 0
  const canWithdraw = vault !== null && !pending && cmpDecimal(vault.balanceCc, vault.minWithdrawCc) >= 0

  const hint = !vault
    ? null
    : pending
      ? 'One withdrawal at a time. Your request is waiting for a payout.'
      : cmpDecimal(vault.balanceCc, vault.minWithdrawCc) < 0
        ? `Withdrawals start at ${trimDecimal(vault.minWithdrawCc)} $CC.`
        : null

  return (
    <section className="glass-card rounded-3xl p-5" aria-labelledby="vault-title">
      <h2 id="vault-title" className="sr-only">$CC balances</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="glass-inner rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>Play balance</p>
          <p className="display mt-1 text-3xl font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
            {trimDecimal(profile.playBalanceCc)} <span className="text-lg">$CC</span>
          </p>
          <p className="mt-1.5 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
            Deposits land here. Spend it on packs and crafting. It cannot be withdrawn.
          </p>
        </div>
        <div className="glass-inner rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>Vault balance</p>
          <p className="display mt-1 text-3xl font-bold tabular-nums">
            {trimDecimal(profile.ccBalance)} <span className="text-lg">$CC</span>
          </p>
          <p className="mt-1.5 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
            Earned from instant buybacks. Withdraw it to your own Canton wallet, or move it into your play balance.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!canWithdraw}
          onClick={() => setDialog('withdraw')}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-[color:var(--on-accent)] disabled:cursor-not-allowed disabled:opacity-45"
          style={{ background: 'var(--accent)' }}
        >
          <ArrowDownToLine size={15} /> Withdraw $CC
        </button>
        {canConvert && (
          <button
            type="button"
            onClick={() => setDialog('convert')}
            className="glass-inner flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold"
            style={{ color: 'var(--ink)' }}
          >
            <Repeat2 size={15} /> Convert to play balance
          </button>
        )}
      </div>
      <p className="mt-2 min-h-[16px] text-xs text-pretty" style={{ color: 'var(--muted)' }}>{hint}</p>

      {vault && vault.history.length > 0 && (
        <div className="mt-4">
          <h3 className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
            Withdrawals
          </h3>
          <ul className="mt-2 space-y-2">
            {vault.history.slice(0, 5).map((w) => (
              <li key={w.id} className="glass-inner rounded-2xl px-3.5 py-2.5 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="display text-sm font-bold tabular-nums">{trimDecimal(w.amountCc)} $CC</span>
                  <span className="font-semibold" style={{ color: STATUS[w.status].color }}>{STATUS[w.status].label}</span>
                </div>
                <p className="mt-0.5" style={{ color: 'var(--muted)' }}>{formatUtc(w.createdAt)}</p>
                {w.status === 'PAID' && w.txHash && (
                  <p className="mono mt-1 break-all" style={{ color: 'var(--subtle)' }}>Tx {w.txHash}</p>
                )}
                {w.adminNote && <p className="mt-1 text-pretty" style={{ color: 'var(--muted)' }}>Note: {w.adminNote}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {dialog === 'withdraw' && vault && (
        <WithdrawDialog vault={vault} hasPending={Boolean(pending)} onClose={() => setDialog(null)} onDone={reload} />
      )}
      {dialog === 'convert' && vault && <ConvertDialog vault={vault} profile={profile} onClose={() => setDialog(null)} onDone={reload} />}
    </section>
  )
}
