import { useCallback, useState, useSyncExternalStore } from 'react'
import { pickArt } from './artResolve'

/**
 * The set of artwork files that exist under public/cards and public/art, read once
 * from /art-manifest.json. If the manifest cannot be read the set is empty, so every
 * image slot shows its built-in fallback and no file is ever requested blindly.
 */
let files: ReadonlySet<string> | null = null
let started = false
const listeners = new Set<() => void>()

const publish = (next: ReadonlySet<string>) => {
  files = next
  listeners.forEach((l) => l())
}

function start() {
  if (started) return
  started = true
  fetch('/art-manifest.json', { cache: 'no-store' })
    .then((r) => (r.ok ? (r.json() as Promise<unknown>) : []))
    .then((list) => publish(new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [])))
    .catch(() => publish(new Set()))
}

const subscribe = (listener: () => void) => {
  start()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useArtFiles = (): ReadonlySet<string> | null => useSyncExternalStore(subscribe, () => files)

/** Resolves the best existing image for a slot and reports load failures so the next candidate (or the fallback) takes over. */
export function useArtSrc(candidates: readonly (string | null | undefined)[]) {
  const available = useArtFiles()
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const src = pickArt(candidates, available, failed)
  const onError = useCallback(() => {
    if (src) setFailed((prev) => new Set(prev).add(src))
  }, [src])
  return { src, onError }
}
