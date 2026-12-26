import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api, type StatDocument } from './api'
import type {
  AlbumPage,
  TrackPage,
  ArtistPage,
  Battle,
  BattleLength,
  Battles,
  Compare,
  Friend,
  FriendSummary,
  CodePreview,
  Requests,
  LeaderRow,
  Me,
  NowPlaying,
  Recent,
  Side,
} from './types'

// A 4xx won't fix itself on retry (not built yet, reconnect needed); anything else might.
const retry = (failures: number, error: unknown) =>
  !(error instanceof ApiError && error.status < 500) && failures < 2

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/me'), retry, staleTime: Infinity })
}

function statQuery<T>(name: string, window?: string) {
  const query = window ? `?window=${window}` : ''
  return {
    queryKey: ['stat', name, window],
    queryFn: () => api<StatDocument<T>>(`/me/stats/${name}${query}`),
    retry,
    // Stats change at most hourly, so a 5-minute-old copy is fine.
    staleTime: 5 * 60_000,
  }
}

/** One stat document's data, e.g. useStat('top_artists', '4_weeks'). */
export function useStat<T>(name: string, window?: string) {
  return useQuery({ ...statQuery<T>(name, window), select: (doc) => doc.data })
}

/** One of your top artists' pages; a 404 means they aren't in your top artists. */
export function useArtist(name: string) {
  return useQuery({
    queryKey: ['stat', 'artist', name.toLowerCase()],
    queryFn: () => api<StatDocument<ArtistPage>>(`/me/artist?name=${encodeURIComponent(name)}`),
    retry,
    staleTime: 5 * 60_000,
    select: (doc) => doc.data,
  })
}

/** One of your top albums' pages; a 404 means it isn't in your top albums. */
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

/** One of your top songs' pages; a 404 means it isn't in your top songs. */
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

/** When a stat document was built; shares the cached request with useStat. */
export function useStatBuiltAt(name: string, window?: string) {
  return useQuery({ ...statQuery<unknown>(name, window), select: (doc) => doc.generated_at })
}

/** Fetch every stat again, ignoring the 5-minute cache. */
export function useRefreshStats() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: ['stat'] })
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

// A friend's stats are as fresh as their hourly build, like your own.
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

function useFriendsChanged() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: ['friends'] })
}

export function useRemoveFriend() {
  const changed = useFriendsChanged()
  return useMutation({
    mutationFn: (userId: string) =>
      api<void>(`/friends/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
    onSuccess: changed,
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
      client.invalidateQueries({ queryKey: ['friends'] })
    },
  })
}
