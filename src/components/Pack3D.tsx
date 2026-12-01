import { useEffect, useRef, type CSSProperties } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, type AnimationPlaybackControls } from 'framer-motion'
import type { PackType } from '@/lib/api'
import { PALETTE } from './art'
import { PACK_THEME, PackArt, ribs, type PackTheme } from './PackArt'

const W = 176
const H = 224
const D = 26
const START_ANGLE = -28
const SPIN_SECONDS = 14

const face: CSSProperties = { position: 'absolute', left: 0, top: 0 }

/**
 * A pack with real thickness that spins slowly in 3D. Drag it to turn it by hand;
 * it resumes spinning from wherever you let go. Reduced-motion users get a still,
 * slightly turned pack.
 */
export function Pack3D({ packType, imageUrl }: { packType: PackType; imageUrl?: string }) {
  const reduce = useReducedMotion()
  const theme = PACK_THEME[packType]
  const angle = useMotionValue(START_ANGLE)
  const spin = useRef<AnimationPlaybackControls | null>(null)
  const drag = useRef<{ x: number; from: number } | null>(null)

  const startSpin = () => {
    spin.current?.stop()
    if (reduce) return
    spin.current = animate(angle, angle.get() + 360, { duration: SPIN_SECONDS, ease: 'linear', repeat: Infinity })
  }

  useEffect(() => {
    startSpin()
    return () => spin.current?.stop()
    // startSpin only reads refs, the motion value and the reduced-motion flag
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce])

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative cursor-grab touch-pan-y select-none active:cursor-grabbing"
        style={{ width: W, height: H, perspective: 1100 }}
        role="img"
        aria-label={`Canton Pack, ${theme.label}, turning in 3D. Drag to rotate.`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          spin.current?.stop()
          drag.current = { x: e.clientX, from: angle.get() }
        }}
        onPointerMove={(e) => {
          if (drag.current) angle.set(drag.current.from + (e.clientX - drag.current.x) * 0.7)
        }}
        onPointerUp={() => {
          drag.current = null
          startSpin()
        }}
        onPointerCancel={() => {
          drag.current = null
          startSpin()
        }}
      >
        <div style={{ width: W, height: H, transform: 'rotateX(-9deg)', transformStyle: 'preserve-3d' }}>
          <motion.div style={{ width: W, height: H, rotateY: angle, transformStyle: 'preserve-3d', position: 'relative' }}>
            {/* front */}
            <div style={{ ...face, width: W, height: H, transform: `translateZ(${D / 2}px)`, backfaceVisibility: 'hidden' }}>
              <PackArt packType={packType} imageUrl={imageUrl} />
            </div>
            {/* back */}
            <div style={{ ...face, width: W, height: H, transform: `rotateY(180deg) translateZ(${D / 2}px)`, backfaceVisibility: 'hidden' }}>
              <PackBack theme={theme} />
            </div>
            {/* sides, top and bottom: ribbed silver edges */}
            <div style={{ ...face, width: D, height: H, left: (W - D) / 2, background: ribs('v', theme), transform: `rotateY(90deg) translateZ(${W / 2}px)` }} />
            <div style={{ ...face, width: D, height: H, left: (W - D) / 2, background: ribs('v', theme), transform: `rotateY(-90deg) translateZ(${W / 2}px)` }} />
            <div style={{ ...face, width: W, height: D, top: (H - D) / 2, background: ribs('h', theme), transform: `rotateX(90deg) translateZ(${H / 2}px)` }} />
            <div style={{ ...face, width: W, height: D, top: (H - D) / 2, background: ribs('h', theme), transform: `rotateX(-90deg) translateZ(${H / 2}px)` }} />
          </motion.div>
        </div>
      </div>

      {/* grounding shadow stays flat while the pack turns above it */}
      <div
        aria-hidden="true"
        className="mt-3 h-4 rounded-[50%]"
        style={{ width: W * 0.8, background: 'radial-gradient(closest-side, rgba(0,0,0,0.55), transparent)', filter: 'blur(3px)' }}
      />
      <p className="mt-1 text-[11px]" style={{ color: 'var(--subtle)' }}>Drag to spin</p>
    </div>
  )
}

function PackBack({ theme }: { theme: PackTheme }) {
  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-2xl"
      style={{
        background: `radial-gradient(120% 70% at 50% 100%, ${PALETTE.violet} 0%, #0d0b14 55%, ${PALETTE.obsidian} 100%)`,
        boxShadow: `0 0 0 2px ${theme.ribLight}, 0 0 0 3px rgba(255,255,255,0.45)`,
      }}
    >
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-60" viewBox="0 0 176 224" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${40 + i * 16} C 44 ${62 + i * 16}, 88 ${22 + i * 16}, 176 ${46 + i * 16}`}
            fill="none"
            stroke={PALETTE.silver}
            strokeOpacity={0.3 - i * 0.02}
            strokeWidth="0.8"
          />
        ))}
      </svg>
      <div className="absolute inset-x-0 top-0 h-3" style={{ background: ribs('h', theme) }} />
      <div className="absolute inset-x-0 bottom-0 h-3" style={{ background: ribs('h', theme) }} />
      <div className="absolute inset-x-0 bottom-[38px] h-1.5" style={{ background: theme.accent, boxShadow: `0 0 12px ${theme.accent}` }} />

      <div className="relative flex h-full flex-col items-center justify-center gap-3 pb-6 text-center">
        <div
          className="flex h-16 w-16 items-center justify-center rounded-full"
          style={{ border: `1.5px solid ${PALETTE.silver}`, boxShadow: `0 0 22px ${PALETTE.violet}` }}
        >
          <span className="display text-3xl font-bold" style={{ color: theme.accent, letterSpacing: '-0.06em' }}>CC</span>
        </div>
        <p className="mono text-sm font-medium" style={{ color: theme.accent, textShadow: `0 0 10px ${theme.accent}88` }}>$CPACK</p>
        <span
          className="rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase"
          style={{ letterSpacing: '0.12em', color: PALETTE.silver, border: `1px solid ${PALETTE.silver}88` }}
        >
          {theme.label} · Canton Network
        </span>
      </div>
    </div>
  )
}
