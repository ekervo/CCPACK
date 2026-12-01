import { useState } from 'react'
import { Hammer, Layers, Loader2, RefreshCw, ShieldCheck, Store, Trophy, Wallet } from 'lucide-react'
import { AdminPanel } from '@/components/AdminPanel'
import { BuyPacks } from '@/components/BuyPacks'
import { DepositGuide } from '@/components/DepositGuide'
import { ChaseCards } from '@/components/ChaseCards'
import { Craft } from '@/components/Craft'
import { DevTools } from '@/components/DevTools'
import { Inventory } from '@/components/Inventory'
import { LatestHits } from '@/components/LatestHits'
import { Leaderboard } from '@/components/Leaderboard'
import { PackOpener } from '@/components/PackOpener'
import { PlayerStats } from '@/components/PlayerStats'
import { PoolOdds } from '@/components/PoolOdds'
import { TopBar, type NavTab } from '@/components/TopBar'
import { TopCollectors } from '@/components/TopCollectors'
import { VaultCard } from '@/components/VaultCard'
import { useDepositInfo } from '@/hooks/useDepositInfo'
import { usePlayer } from '@/hooks/usePlayer'

type Tab = 'store' | 'vault' | 'craft' | 'ranks' | 'wallet' | 'admin'

const TABS: NavTab<Tab>[] = [
  { id: 'store', label: 'Store', Icon: Store },
  { id: 'vault', label: 'Vault', Icon: Layers },
  { id: 'craft', label: 'Craft', Icon: Hammer },
  { id: 'ranks', label: 'Ranks', Icon: Trophy },
  { id: 'wallet', label: 'Wallet', Icon: Wallet },
]

const ADMIN_TAB: NavTab<Tab> = { id: 'admin', label: 'Admin', Icon: ShieldCheck }

/** The Admin tab is not shown to players; open the app with ?view=admin to reveal it. */
const ADMIN_VISIBLE = new URLSearchParams(window.location.search).get('view') === 'admin'

export default function App() {
  const { profile, inventory, catalog, loading, error, reload, refresh } = usePlayer()
  const deposits = useDepositInfo(refresh)
  const [tab, setTab] = useState<Tab>('store')

  return (
    <div className="relative min-h-dvh overflow-x-clip" style={{ background: 'var(--bg)' }}>
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {/* violet ambient glow, fading into obsidian */}
        <div
          className="absolute inset-x-0 top-0 h-[560px]"
          style={{ background: 'radial-gradient(120% 90% at 50% -10%, var(--hero) 0%, rgba(59,24,102,0.35) 40%, transparent 74%)' }}
        />
        <div className="wave-pattern absolute inset-x-0 top-0 h-[440px]" />
        <div
          style={{
            position: 'absolute', top: '32%', right: '-8%', width: 340, height: 340, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(124,58,237,0.20) 0%, transparent 70%)', filter: 'blur(60px)',
          }}
        />
        <div
          style={{
            position: 'absolute', bottom: '6%', left: '-6%', width: 260, height: 260, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(217,249,91,0.07) 0%, transparent 70%)', filter: 'blur(60px)',
          }}
        />
      </div>

      <TopBar tabs={ADMIN_VISIBLE ? [...TABS, ADMIN_TAB] : TABS} tab={tab} onTab={setTab} profile={profile} walletTab="wallet" />

      <div className="relative z-10 mx-auto max-w-6xl px-4 pb-12 pt-6">
        {loading && !profile ? (
          <div className="glass-card mx-auto flex max-w-md items-center justify-center gap-2 rounded-3xl p-10 text-sm" style={{ color: 'var(--muted)' }}>
            <Loader2 size={16} className="animate-spin" /> Loading your vault...
          </div>
        ) : error && !profile ? (
          <div className="glass-card mx-auto max-w-md rounded-3xl p-6 text-center">
            <p className="text-sm" style={{ color: 'var(--danger)' }}>{error}</p>
            <button
              type="button"
              onClick={() => void reload()}
              className="mx-auto mt-4 flex min-h-[44px] items-center gap-2 rounded-full px-5 text-sm font-semibold text-[color:var(--on-accent)]"
              style={{ background: 'var(--accent)' }}
            >
              <RefreshCw size={14} /> Try again
            </button>
          </div>
        ) : profile && inventory ? (
          <main className="space-y-6">
            {/* Stays mounted so a pack reveal in progress survives a tab switch. */}
            <div className={tab === 'store' ? 'space-y-6' : 'hidden'}>
              <section className="pt-2 text-center">
                <p className="text-xs font-semibold uppercase" style={{ color: 'var(--accent)', letterSpacing: '0.16em' }}>
                  Canton Network
                </p>
                <h1 className="display mt-2 text-balance text-3xl font-bold md:text-5xl">
                  Rip packs. Keep the rares. Sell back for $CC.
                </h1>
                <p className="mx-auto mt-3 max-w-2xl text-pretty text-base" style={{ color: 'var(--ink-2)' }}>
                  Open Canton Pack cards, build your vault, craft up, and climb the weekly board. Eligible pulls can be sold
                  back instantly at a fixed $CC price.
                </p>
                <p
                  className="mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold"
                  style={{ background: 'var(--surface-muted)', color: 'var(--ink-2)' }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: profile.buyback.open ? 'var(--success)' : '#fbbf24' }}
                    aria-hidden="true"
                  />
                  Instant buyback: {profile.buyback.open ? 'open' : 'paused'}
                </p>
              </section>

              <PackOpener
                profile={profile}
                catalog={catalog}
                onChanged={refresh}
                onGoWallet={() => setTab('wallet')}
              />
              <ChaseCards catalog={catalog} />
              <div className="grid items-stretch gap-4 md:grid-cols-2">
                <LatestHits />
                <TopCollectors totalPower={inventory.totalPower} onOpenRanks={() => setTab('ranks')} />
              </div>
              <PoolOdds catalog={catalog} />
            </div>

            {tab === 'vault' && (
              <div className="grid items-start gap-4 md:grid-cols-[320px_minmax(0,1fr)]">
                <div className="md:sticky md:top-32">
                  <PlayerStats profile={profile} totalPower={inventory.totalPower} />
                </div>
                <Inventory inventory={inventory} onChanged={refresh} />
              </div>
            )}

            {tab === 'craft' && (
              <div className="mx-auto max-w-2xl">
                <Craft inventory={inventory} profile={profile} info={deposits.info} onChanged={refresh} />
              </div>
            )}

            {tab === 'ranks' && (
              <div className="mx-auto max-w-2xl">
                <Leaderboard totalPower={inventory.totalPower} />
              </div>
            )}

            {tab === 'wallet' && (
              <div className="space-y-4">
                <VaultCard profile={profile} onChanged={refresh} />
                <div className="grid items-stretch gap-4 md:grid-cols-2">
                  <BuyPacks info={deposits.info} />
                  <DepositGuide
                    profile={profile}
                    info={deposits.info}
                    onRefresh={async () => {
                      await Promise.all([deposits.reload(), refresh()])
                    }}
                  />
                </div>
              </div>
            )}

            {tab === 'admin' && ADMIN_VISIBLE && (
              <div className="mx-auto max-w-2xl">
                <AdminPanel />
              </div>
            )}

            {import.meta.env.DEV && (
              <div className="mx-auto max-w-xl">
                <DevTools onChanged={refresh} onDeposit={deposits.reload} canSimulateDeposit={deposits.info?.depositSource === 'mock'} />
              </div>
            )}
          </main>
        ) : null}

        <footer className="mt-10 text-center text-xs text-pretty" style={{ color: 'var(--subtle)' }}>
          Canton Pack ($CPACK) — Rip Packs &amp; Collect Rares on Canton
        </footer>
      </div>
    </div>
  )
}
