// The same queries as the web app (web/src/lib/queries.ts), so caching and refresh behave alike.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api, type StatDocument } from './api'
import type { Compare, Friend, FriendSummary, LeaderRow, Me, NowPlaying, Recent } from './types'

// A 4xx won't fix itself on retry (not built yet, reconnect needed); anything else might.
const retry = (failures: number, error: unknown) =>
  !(error instanceof ApiError && error.status < 500) && failures < 2

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/me'), retry, staleTime: Infinity })
}

/** One stat document's data, e.g. useStat('top_artists', '4_weeks'). */
export function useStat<T>(name: string, window?: string) {
  const query = window ? `?window=${window}` : ''
  return useQuery({
    queryKey: ['stat', name, window],
    queryFn: () => api<StatDocument<T>>(`/me/stats/${name}${query}`),
    retry,
    // Stats change at most hourly, so a 5-minute-old copy is fine.
    staleTime: 5 * 60_000,
    select: (doc) => doc.data,
  })
}

export function useNowPlaying() {
  return useQuery({
    queryKey: ['now-playing'],
    queryFn: () => api<NowPlaying>('/me/now-playing'),
    retry,
    refetchInterval: 10_000,
  })
}

export function useRecent(limit = 10) {
  return useQuery({
    queryKey: ['recent', limit],
    queryFn: () => api<Recent>(`/me/recent?limit=${limit}`),
    retry,
    refetchInterval: 60_000,
  })
}

// Friends. Every friends query shares the 'friends' key, so adding or removing someone
// refetches them all.

export function useFriends() {
  return useQuery({
    queryKey: ['friends', 'list'],
    queryFn: () => api<{ friends: Friend[] }>('/friends').then((r) => r.friends),
    retry,
  })
}

export function useLeaderboard() {
  return useQuery({
    queryKey: ['friends', 'leaderboard'],
    queryFn: () =>
      api<{ leaderboard: LeaderRow[] }>('/friends/leaderboard').then((r) => r.leaderboard),
    retry,
    staleTime: 5 * 60_000,
  })
}

export function useInvite() {
  return useQuery({
    queryKey: ['friends', 'invite'],
    queryFn: () => api<{ invite: string }>('/friends/invite').then((r) => r.invite),
    retry,
    staleTime: Infinity,
  })
}

export function useFriendSummary(userId: string) {
  return useQuery({
    queryKey: ['friends', 'summary', userId],
    queryFn: () => api<FriendSummary>(`/friends/${encodeURIComponent(userId)}/summary`),
    retry,
    staleTime: 5 * 60_000,
  })
}

export function useCompare(userId: string) {
  return useQuery({
    queryKey: ['friends', 'compare', userId],
    queryFn: () => api<Compare>(`/friends/${encodeURIComponent(userId)}/compare`),
    retry,
    staleTime: 5 * 60_000,
  })
}

export function useRemoveFriend() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) =>
      api<void>(`/friends/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['friends'] }),
  })
}

export function useResetInvite() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ invite: string }>('/friends/invite/reset', { method: 'POST' }),
    onSuccess: (r) => client.setQueryData(['friends', 'invite'], r.invite),
  })
}

export function useSetSharing() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (share: boolean) =>
      api<Me>('/me', { method: 'PATCH', body: { share_with_friends: share } }),
    onSuccess: (me) => {
      client.setQueryData(['me'], me)
      // You drop off (or back onto) friends' boards; your own board shows you either way.
      client.invalidateQueries({ queryKey: ['friends', 'leaderboard'] })
    },
  })
}
