// The same queries as the web app (web/src/lib/queries.ts), so caching and refresh behave alike.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api, type StatDocument } from './api'
import type {
  AlbumPage,
  ArtistPage,
  Battle,
  BattleLength,
  Battles,
  CodePreview,
  Compare,
  Friend,
  FriendSummary,
  LeaderRow,
  Me,
  NowPlaying,
  Recent,
  Requests,
  Side,
  TrackPage,
} from './types'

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

// Artist, album and song pages: one per top-50 item of each range. A 404 means it isn't in
// any of them. Keyed under 'stat' so pull-to-refresh refreshes them too.

export function useArtist(name: string) {
  return useQuery({
    queryKey: ['stat', 'artist', name.toLowerCase()],
    queryFn: () => api<StatDocument<ArtistPage>>(`/me/artist?name=${encodeURIComponent(name)}`),
    retry,
    staleTime: 5 * 60_000,
    select: (doc) => doc.data,
  })
}

export function useAlbum(name: string, artist: string) {
  return useQuery({
    queryKey: ['stat', 'album', artist.toLowerCase(), name.toLowerCase()],
    queryFn: () =>
      api<StatDocument<AlbumPage>>(
        `/me/album?name=${encodeURIComponent(name)}&artist=${encodeURIComponent(artist)}`,
      ),
    retry,
    staleTime: 5 * 60_000,
    select: (doc) => doc.data,
  })
}

/** /me/song, not /me/track: tracker blockers drop ".../track?..." requests. */
export function useTrack(name: string, artist: string) {
  return useQuery({
    queryKey: ['stat', 'track', artist.toLowerCase(), name.toLowerCase()],
    queryFn: () =>
      api<StatDocument<TrackPage>>(
        `/me/song?name=${encodeURIComponent(name)}&artist=${encodeURIComponent(artist)}`,
      ),
    retry,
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

function useFriendsChanged() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: ['friends'] })
}

// Friend codes and requests. Codes go in POST bodies, never URLs, so they stay out of request logs.

export function useFriendCode() {
  return useQuery({
    queryKey: ['friends', 'code'],
    queryFn: () => api<{ code: string }>('/friends/code').then((r) => r.code),
    retry,
    staleTime: Infinity,
  })
}

export function useResetCode() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ code: string }>('/friends/code/reset', { method: 'POST' }),
    onSuccess: (r) => client.setQueryData(['friends', 'code'], r.code),
  })
}

export function useCodePreview() {
  return useMutation({
    mutationFn: (code: string) =>
      api<CodePreview>('/friends/code/preview', { method: 'POST', body: { code } }),
  })
}

export function useRequests() {
  return useQuery({
    queryKey: ['friends', 'requests'],
    queryFn: () => api<Requests>('/friends/requests'),
    retry,
    // New requests show up without a reload.
    refetchInterval: 60_000,
  })
}

export function useSendRequest() {
  const changed = useFriendsChanged()
  return useMutation({
    mutationFn: (code: string) =>
      api<{ user_id: string; display_name: string; status: 'sent' | 'friends' }>(
        '/friends/requests',
        { method: 'POST', body: { code } },
      ),
    onSuccess: changed,
  })
}

export function useAcceptRequest() {
  const changed = useFriendsChanged()
  return useMutation({
    mutationFn: (userId: string) =>
      api<{ user_id: string; display_name: string }>(
        `/friends/requests/${encodeURIComponent(userId)}/accept`,
        { method: 'POST' },
      ),
    onSuccess: changed,
  })
}

/** Decline their request, or cancel yours. */
export function useDropRequest() {
  const changed = useFriendsChanged()
  return useMutation({
    mutationFn: (userId: string) =>
      api<void>(`/friends/requests/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
    onSuccess: changed,
  })
}

// Battles. They share the 'friends' key too: removing someone deletes yours with them, and
// turning sharing off hides them.

export function useBattles() {
  return useQuery({
    queryKey: ['friends', 'battles'],
    queryFn: () => api<Battles>('/battles'),
    retry,
  })
}

export function useBattle(id: string) {
  return useQuery({
    queryKey: ['friends', 'battle', id],
    queryFn: () => api<Battle>(`/battles/${encodeURIComponent(id)}`),
    retry,
    // The rounds never change, but your friend may have played since.
    staleTime: 60_000,
    refetchOnWindowFocus: (query) => query.state.data?.outcome === 'waiting',
  })
}

/** Start a battle: with a friend, or with the bot when `friendId` is null. */
export function useStartBattle() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ friendId, rounds }: { friendId: string | null; rounds: BattleLength }) =>
      api<Battle>('/battles', { method: 'POST', body: { friend_id: friendId, rounds } }),
    onSuccess: (battle) => {
      client.setQueryData(['friends', 'battle', battle.id], battle)
      return client.invalidateQueries({ queryKey: ['friends', 'battles'] })
    },
  })
}

/** Send who you thought won each round (null: out of time). Counts once. */
export function useSaveGuesses(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (guesses: (Side | null)[]) =>
      api<Battle>(`/battles/${encodeURIComponent(id)}/guesses`, { method: 'POST', body: { guesses } })
        // Already played, say on your phone: that go counts, so show it.
        .catch((error) => {
          if (error instanceof ApiError && error.status === 409) {
            return api<Battle>(`/battles/${encodeURIComponent(id)}`)
          }
          throw error
        }),
    onSuccess: (battle) => {
      client.setQueryData(['friends', 'battle', id], battle)
      return client.invalidateQueries({ queryKey: ['friends', 'battles'] })
    },
  })
}
