import { Coins, Wallet, type LucideIcon } from 'lucide-react'
import type { Profile } from '@/lib/api'
import { trimDecimal } from '@/lib/format'
import { BrandMark } from './BrandMark'

export interface NavTab<T extends string> {
  id: T
  label: string
  Icon: LucideIcon
}

interface TopBarProps<T extends string> {
  tabs: NavTab<T>[]
  tab: T
  onTab: (id: T) => void
  /** Null while the player is still loading: the bar shows branding and navigation only. */
  profile: Profile | null
  walletTab: T
}


export function TopBar<T extends string>({ tabs, tab, onTab, profile, walletTab }: TopBarProps<T>) {
  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{ background: 'rgba(7,7,10,0.82)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderColor: 'var(--border)' }}
    >
      <div className="mx-auto grid max-w-6xl grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 px-4 py-2.5 md:grid-cols-[1fr_auto_1fr]">
        {/* brand */}
        <div className="col-start-1 row-start-1 flex items-center gap-2.5">
          <BrandMark className="h-10 w-8 shrink-0 drop-shadow-[0_2px_10px_rgba(217,174,69,0.35)]" />
          <div className="leading-tight">
            <p className="display text-lg font-bold">Canton Pack</p>
            <p className="mono text-[11px] font-medium" style={{ color: 'var(--accent)' }}>$CPACK</p>
          </div>
        </div>

        {/* status readouts */}
        {profile && (
          <div className="col-start-2 row-start-1 flex flex-wrap items-center justify-end gap-2 md:col-start-3 md:flex-nowrap">
            <button type="button" onClick={() => onTab(walletTab)} aria-label="Open your wallet" className="rounded-full">
              <Readout icon={<Wallet size={13} />} label="Play" value={trimDecimal(profile.playBalanceCc)} accent />
            </button>
            <button type="button" onClick={() => onTab(walletTab)} aria-label="Open your vault" className="rounded-full">
              <Readout icon={<Coins size={13} />} label="Vault" value={trimDecimal(profile.ccBalance)} />
            </button>
          </div>
        )}

        {/* navigation */}
        <nav
          className="col-span-2 row-start-2 -mx-1 flex gap-1 overflow-x-auto px-1 md:col-span-1 md:col-start-2 md:row-start-1 md:mx-0 md:px-0"
          role="tablist"
          aria-label="Sections"
        >
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => onTab(id)}
              className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors"
              style={tab === id ? { background: 'var(--accent)', color: 'var(--on-accent)' } : { color: 'var(--ink-2)' }}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </nav>
      </div>
    </header>
  )
}

function Readout({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <span
      className="glass-inner flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-xs"
      style={{ color: 'var(--muted)' }}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
      <span className="display text-sm font-bold tabular-nums" style={{ color: accent ? 'var(--accent)' : 'var(--ink)' }}>
        {value}
      </span>
    </span>
  )
}
