import { Coins, Gift, Swords, Wallet } from 'lucide-react'
import type { Profile } from '@/lib/api'
import { trimDecimal } from '@/lib/format'

interface PlayerStatsProps {
  profile: Profile
  totalPower: number
}

export function PlayerStats({ profile, totalPower }: PlayerStatsProps) {
  const pct = Math.min(100, (profile.freePackProgress / profile.freePackThreshold) * 100)
  return (
    <section className="glass-card rounded-3xl p-5">
      <p className="text-[11px] font-semibold uppercase" style={{ color: 'var(--subtle)', letterSpacing: '0.08em' }}>
        Collection power
      </p>
      <p className="display mt-1 text-5xl font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
        {totalPower.toLocaleString()}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Stat icon={<Wallet size={16} />} label="Play balance" value={trimDecimal(profile.playBalanceCc)} />
        <Stat icon={<Gift size={16} />} label="Free packs" value={profile.freePacksAvailable} />
        <Stat icon={<Coins size={16} />} label="Vault" value={trimDecimal(profile.ccBalance)} />
      </div>

      <div className="glass-inner mt-2 rounded-2xl p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink-2)' }}>
            <Swords size={14} /> Next free pack
          </span>
          <span className="mono tabular-nums" style={{ color: 'var(--muted)' }}>
            {profile.freePackProgress}/{profile.freePackThreshold} wins
          </span>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full"
          style={{ background: 'var(--border)' }}
          role="progressbar"
          aria-valuenow={profile.freePackProgress}
          aria-valuemax={profile.freePackThreshold}
          aria-label="Free pack progress"
        >
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'linear-gradient(90deg, var(--violet-deep), var(--violet), var(--silver))' }} />
        </div>
      </div>
      <p className="mt-3 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
        Play balance buys packs and cannot be withdrawn. $CC from selling cards lands in your vault, where you can withdraw it or move it into your play balance (Wallet tab).
      </p>
    </section>
  )
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | string }) {
  return (
    <div className="glass-inner rounded-2xl p-3">
      <p className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--muted)' }}>
        {icon} {label}
      </p>
      <p className="display mt-1 text-2xl font-bold tabular-nums" style={{ color: 'var(--accent)' }}>{value}</p>
    </div>
  )
}
