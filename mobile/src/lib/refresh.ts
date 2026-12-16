// Pull to refresh: fetch everything on the screen again, now, instead of waiting for it to go
// stale. Screens pass `refreshing` and `refresh` to a RefreshControl.

import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

export function useRefresh() {
  const client = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    await client.refetchQueries({ type: 'active' }).catch(() => undefined)
    setRefreshing(false)
  }
  return { refreshing, refresh }
}
