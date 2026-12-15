// Opening artist, album and song pages, like the web app's useOpenArtist / useOpenAlbum /
// useOpenTrack. Rows without a page open in Spotify instead.

import { router } from 'expo-router'
import { Linking } from 'react-native'

import { useStat } from './queries'
import type { TopRow } from './types'

/** Pages exist for each range's top 50 songs and albums (stats_jobs), so a row ranked within
 *  that always has one. Every top artist has a page. */
export const PAGES_FROM_EACH = 50

export const openArtist = (name: string) =>
  router.push({ pathname: '/artist/[name]', params: { name } })

export const openAlbum = (name: string, artist: string) =>
  router.push({ pathname: '/album/[artist]/[name]', params: { artist, name } })

export const openTrack = (name: string, artist: string) =>
  router.push({ pathname: '/song/[artist]/[name]', params: { artist, name } })

/** An onPress for a Spotify link, or undefined (so the row is disabled) without one. */
export const openUrl = (url?: string | null) => (url ? () => Linking.openURL(url) : undefined)

/** A song's onPress: its page when it has one, otherwise Spotify. */
export const songPress = (
  row: { name: string; url?: string | null; page?: boolean },
  artist?: string | null,
) => (row.page && artist ? () => openTrack(row.name, artist) : openUrl(row.url))

const songKey = (name: string, artist: string) => `${artist.toLowerCase()}\u0000${name.toLowerCase()}`

/**
 * Which songs have a page: the top 50 of each range. For lists that don't know (recently
 * played, today's top), so a song opens its page when there is one and Spotify otherwise.
 */
export function useSongPages(): (name: string, artist?: string | null) => boolean {
  const ranges = [
    useStat<TopRow[]>('top_tracks', '4_weeks').data,
    useStat<TopRow[]>('top_tracks', '6_months').data,
    useStat<TopRow[]>('top_tracks', '12_months').data,
    useStat<TopRow[]>('top_tracks', 'all_time').data,
  ]
  const keys = new Set<string>()
  for (const rows of ranges) {
    for (const row of rows?.slice(0, PAGES_FROM_EACH) ?? []) {
      if (row.artist_name) keys.add(songKey(row.name, row.artist_name))
    }
  }
  return (name, artist) => Boolean(artist && keys.has(songKey(name, artist)))
}
