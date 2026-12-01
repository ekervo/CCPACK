import { useState } from 'react'
import { ClipboardCheck, Loader2, RefreshCw, Send, Copy } from 'lucide-react'
import { toast } from 'sonner'
import type { DepositInfo, Profile } from '@/lib/api'
import { trimDecimal } from '@/lib/format'

interface DepositGuideProps {
  profile: Profile
  info: DepositInfo | null
  /** Re-reads the player balances and the deposit history from the server. */
  onRefresh: () => Promise<void>
}

const STEPS = [
  { Icon: Copy, title: 'Copy the Treasury Party ID and your memo', text: 'Both are in the deposit card. The memo is your personal reference code.' },
  { Icon: Send, title: 'Send $CC from your wallet', text: 'Paste your memo into the transfer description so we know the deposit is yours.' },
  { Icon: ClipboardCheck, title: 'Check Recent Deposits', text: 'Confirmed transfers are added to your play balance in full, usually within a few seconds.' },
] as const

/** Companion to the deposit card: the three steps, a manual refresh, and what happens to a transfer sent without a memo. */
export function DepositGuide({ profile, info, onRefresh }: DepositGuideProps) {
  const [busy, setBusy] = useState(false)
  const [checkedAt, setCheckedAt] = useState<string | null>(null)

  const refresh = async () => {
    if (busy) return
    setBusy(true)
    try {
      await onRefresh()
      setCheckedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
      toast.success('Balance and deposits are up to date.')
    } catch {
      toast.error('Could not refresh right now. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  const latest = info?.recent[0] ?? null

  return (
    <section className="glass-card rounded-3xl p-5" aria-labelledby="deposit-guide-title">
      <h2 id="deposit-guide-title" className="display text-xl font-bold">Deposit status and quick guide</h2>

      <ol className="mt-4 space-y-3">
        {STEPS.map(({ Icon, title, text }, i) => (
          <li key={title} className="flex gap-3">
            <span
              className="display flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold"
              style={{ background: 'rgba(217,249,91,0.12)', color: 'var(--accent)' }}
              aria-hidden="true"
            >
              {i + 1}
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Icon size={14} style={{ color: 'var(--muted)' }} aria-hidden="true" /> {title}
              </p>
              <p className="mt-0.5 text-xs text-pretty" style={{ color: 'var(--muted)' }}>{text}</p>
            </div>
          </li>
        ))}
      </ol>

      <dl className="glass-inner mt-5 grid grid-cols-2 gap-3 rounded-2xl p-4">
        <div>
          <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>Play balance now</dt>
          <dd className="display mt-0.5 text-xl font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
            {trimDecimal(profile.playBalanceCc)} $CC
          </dd>
        </div>
        <div>
          <dt className="text-[11px]" style={{ color: 'var(--muted)' }}>Latest deposit</dt>
          <dd className="display mt-0.5 text-xl font-bold tabular-nums">
            {latest ? `${trimDecimal(latest.amountCc)} $CC` : 'None yet'}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={() => void refresh()}
        disabled={busy}
        className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)] disabled:opacity-60"
        style={{ background: 'var(--accent)' }}
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
        Check deposits
      </button>
      <p className="mt-2 min-h-[16px] text-center text-[11px]" aria-live="polite" style={{ color: 'var(--subtle)' }}>
        {checkedAt ? `Last checked ${checkedAt}` : 'The page also re-checks on its own every few seconds.'}
      </p>

      <p className="mt-3 rounded-2xl px-3 py-2.5 text-xs text-pretty" style={{ background: 'rgba(251,191,36,0.10)', color: '#FCD34D' }}>
        Sent without your memo, or with a typo? The transfer is not lost. It is logged for manual matching, and an admin assigns it to
        your account after checking it. This can take a while, so always include the memo.
      </p>
    </section>
  )
}
