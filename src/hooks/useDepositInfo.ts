import { useCallback, useEffect, useState } from 'react'
import { api, type DepositInfo } from '@/lib/api'

const POLL_MS = 6000

/**
 * Loads deposit details and keeps polling while mounted: the server-side
 * worker credits deposits on its own schedule, so balances and the deposit
 * history are re-read from the server rather than guessed.
 */
export function useDepositInfo(refreshPlayer: () => Promise<void>) {
  const [info, setInfo] = useState<DepositInfo | null>(null)

  const load = useCallback(
    () =>
      api
        .depositInfo()
        .then(setInfo)
        .catch(() => undefined),
    [],
  )

  useEffect(() => {
    void load()
    const id = setInterval(() => {
      void load()
      void refreshPlayer()
    }, POLL_MS)
    return () => clearInterval(id)
  }, [load, refreshPlayer])

  return { info, reload: load }
}
