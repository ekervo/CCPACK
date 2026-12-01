import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { AdminBuyback } from './AdminBuyback'
import { AdminDeposits } from './AdminDeposits'
import { AdminWithdrawals } from './AdminWithdrawals'

type Section = 'buyback' | 'withdrawals' | 'deposits'

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'buyback', label: 'Buyback pool' },
  { id: 'withdrawals', label: 'Withdrawals' },
  { id: 'deposits', label: 'Unmatched deposits' },
]

/** Admin area (?view=admin): payouts to confirm and deposits to assign. */
export function AdminPanel() {
  const [section, setSection] = useState<Section>('buyback')

  return (
    <div className="space-y-3">
      <nav className="glass-inner grid grid-cols-3 gap-1 rounded-full p-1" role="tablist" aria-label="Admin sections">
        {SECTIONS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={section === id}
            onClick={() => setSection(id)}
            className="min-h-[44px] rounded-full text-sm font-semibold"
            style={section === id ? { background: 'var(--accent)', color: 'var(--on-accent)' } : { color: 'var(--ink-2)' }}
          >
            {label}
          </button>
        ))}
      </nav>

      {section === 'buyback' ? (
        <AdminBuyback />
      ) : section === 'deposits' ? (
        <AdminDeposits />
      ) : (
        <section className="glass-card rounded-3xl p-5">
          <h2 className="display flex items-center gap-2 text-xl font-bold">
            <ShieldCheck size={18} /> Withdrawals
          </h2>
          <AdminWithdrawals />
        </section>
      )}
    </div>
  )
}
