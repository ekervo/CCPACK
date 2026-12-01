import { useCallback, useEffect, useState } from 'react'
import { api, ApiRequestError, clearToken, getToken, setToken, type CatalogInfo, type Inventory, type Profile } from '@/lib/api'

interface PlayerData {
  profile: Profile
  inventory: Inventory
  catalog: CatalogInfo
}

interface PlayerState {
  profile: Profile | null
  inventory: Inventory | null
  catalog: CatalogInfo | null
  loading: boolean
  error: string | null
}

async function startSession(): Promise<Profile> {
  const created = await api.createSession()
  setToken(created.token)
  return created.profile
}

/** Resolves the current session (creating one when needed) and loads all player data. */
async function loadPlayer(): Promise<PlayerData> {
  let profile: Profile
  if (getToken()) {
    try {
      profile = await api.me()
    } catch (err) {
      if (!(err instanceof ApiRequestError) || err.status !== 401) throw err
      clearToken()
      profile = await startSession()
    }
  } else {
    profile = await startSession()
  }
  const [inventory, catalog] = await Promise.all([api.inventory(), api.catalog()])
  return { profile, inventory, catalog }
}

export function usePlayer() {
  const [state, setState] = useState<PlayerState>({
    profile: null,
    inventory: null,
    catalog: null,
    loading: true,
    error: null,
  })

  const applyLoad = useCallback((promise: Promise<PlayerData>) => {
    return promise
      .then((data) => setState({ ...data, loading: false, error: null }))
      .catch((err: unknown) =>
        setState((s) => ({ ...s, loading: false, error: err instanceof Error ? err.message : 'Failed to load player' })),
      )
  }, [])

  useEffect(() => {
    void applyLoad(loadPlayer())
  }, [applyLoad])

  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }))
    return applyLoad(loadPlayer())
  }, [applyLoad])

  /** Re-read balances and inventory from the server (the source of truth). */
  const refresh = useCallback(async () => {
    try {
      const [profile, inventory] = await Promise.all([api.me(), api.inventory()])
      setState((s) => ({ ...s, profile, inventory }))
    } catch {
      /* keep the last known state; the next action surfaces any real error */
    }
  }, [])

  return { ...state, reload, refresh }
}
