import { useState } from 'react'
import { Check, Copy, Wallet } from 'lucide-react'
import type { DepositInfo } from '@/lib/api'
import { formatCc } from '@/lib/format'

export function BuyPacks({ info }: { info: DepositInfo | null }) {
  const [copied, setCopied] = useState<'memo' | 'address' | null>(null)

  const copy = async (kind: 'memo' | 'address', value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(kind)
      setTimeout(() => setCopied(null), 1500)
    } catch {
      /* clipboard unavailable; the value stays visible to copy by hand */
    }
  }

  if (!info) return null

  return (
    <section className="glass-card rounded-3xl p-5">
      <h2 className="display flex items-center gap-2 text-xl font-bold">
        <Wallet size={18} /> Add $CC to your play balance
      </h2>
      <p className="mt-1 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
        Send $CC to the treasury Party ID with your reference code in the transfer description. The full amount lands in your play
        balance, with nothing rounded away, and you spend it on any pack (Bronze 30, Silver 100 or Gold 300 $CC) or on crafting.
        Play balance cannot be withdrawn. A transfer without your code is held for an admin to match by hand.
      </p>

      <div className="mt-4 space-y-2">
        <Field
          label="Treasury Party ID"
          value={info.treasuryAddress}
          emptyText="Not configured yet"
          copied={copied === 'address'}
          onCopy={() => info.treasuryAddress && void copy('address', info.treasuryAddress)}
        />
        <Field
          label="Description / memo (your reference code)"
          value={info.depositMemo}
          copied={copied === 'memo'}
          onCopy={() => void copy('memo', info.depositMemo)}
        />
      </div>

      <h3 className="mt-5 text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
        Recent deposits
      </h3>
      {info.recent.length === 0 ? (
        <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>No deposits yet.</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {info.recent.map((d) => (
            <li key={d.txHash} className="glass-inner flex items-center justify-between rounded-xl px-3 py-2 text-sm">
              <span className="mono truncate text-xs" style={{ color: 'var(--muted)' }}>
                {d.txHash.slice(0, 10)}...
              </span>
              <span className="tabular-nums font-medium">
                {formatCc(d.amountCc)} $CC
                <span style={{ color: 'var(--success)' }}> credited</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

interface FieldProps {
  label: string
  value: string | null
  emptyText?: string
  copied: boolean
  onCopy: () => void
}

function Field({ label, value, emptyText, copied, onCopy }: FieldProps) {
  return (
    <div className="glass-inner flex items-center gap-2 rounded-2xl p-3">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>{label}</p>
        <p className="mono mt-0.5 break-all text-sm" style={{ color: value ? 'var(--ink)' : 'var(--subtle)' }}>
          {value ?? emptyText}
        </p>
      </div>
      {value && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={`Copy ${label}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
          style={{ background: 'var(--surface-muted)' }}
        >
          {copied ? <Check size={16} style={{ color: 'var(--success)' }} /> : <Copy size={16} />}
        </button>
      )}
    </div>
  )
}
