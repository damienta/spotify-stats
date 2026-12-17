import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Card, Section } from '@/components/card'
import {
  DetailScreen,
  Hero,
  Highlights,
  History,
  RANGES,
  Tiles,
  detailStyles,
  pct,
} from '@/components/detail'
import { Segmented } from '@/components/segmented'
import { findFor } from '@/lib/pictures'
import { count, listened, timeTile } from '@/lib/format'
import { openArtist, songPress } from '@/lib/open'
import { useAlbum } from '@/lib/queries'
import { useSettings } from '@/lib/settings'
import type { AlbumPage, RankWindow } from '@/lib/types'
import { colors } from '@/theme'

// One of your top albums, like the web app's (web/src/screens/Album.tsx): its songs in order
// with your plays, and since when.

type Order = 'album' | 'plays'

const ORDERS: { value: Order; label: string }[] = [
  { value: 'album', label: 'Album order' },
  { value: 'plays', label: 'Most played' },
]

const RANGE_OPTIONS = RANGES.map((r) => ({ value: r.key, label: r.label.replace(' months', ' mo') }))

interface Song {
  key: string
  // Its place on the record ("2.4" on a second disc), kept when sorted by plays.
  number: string
  name: string
  hours: number
  url?: string | null
  page?: boolean
}

/** The songs to list: the tracklist for a range, or your top songs until it's been fetched. */
function songsFor(page: AlbumPage, range: RankWindow): Song[] {
  if (!page.tracklist?.length) {
    return page.top_tracks.map((t, i) => ({
      key: t.name,
      number: String(i + 1),
      name: t.name,
      hours: t.hours,
      url: t.url,
      page: t.page,
    }))
  }
  const discs = new Set(page.tracklist.map((t) => t.disc)).size
  return page.tracklist.map((t) => ({
    key: `${t.disc}.${t.number}-${t.name}`,
    number: discs > 1 ? `${t.disc}.${t.number}` : String(t.number),
    name: t.name,
    hours: range === 'all_time' ? t.hours : (t.hours_by_range?.[range] ?? 0),
    url: t.url,
    page: t.page,
  }))
}

/**
 * The album's songs in the record's order: number, name, your time. Sort by plays, or pick a
 * range to see what you play from it lately. Your most-played is green; unplayed is dimmed.
 */
function Songs({ page }: { page: AlbumPage }) {
  const unit = useSettings().time
  const [range, setRange] = useState<RankWindow>('all_time')
  const [order, setOrder] = useState<Order>('album')
  const inOrder = Boolean(page.tracklist?.length)
  const hasRanges = Boolean(page.tracklist?.some((t) => t.hours_by_range))
  const listed = songsFor(page, range)
  const songs = order === 'plays' && inOrder ? [...listed].sort((a, b) => b.hours - a.hours) : listed
  const most = Math.max(0, ...songs.map((s) => s.hours))
  const rangeLabel = RANGES.find((r) => r.key === range)?.label.toLowerCase()
  return (
    <Section title={inOrder ? 'Tracklist' : 'Your top songs on it'}>
      {inOrder && <Segmented options={ORDERS} value={order} onChange={setOrder} />}
      {hasRanges && <Segmented options={RANGE_OPTIONS} value={range} onChange={setRange} />}
      <Card style={detailStyles.list}>
        {most === 0 && (
          <Text style={[detailStyles.small, styles.none]}>
            You haven’t played it in the last {rangeLabel}.
          </Text>
        )}
        {songs.map((s) => {
          const played = s.hours > 0
          const press = songPress(s, page.artist_name)
          return (
            <Pressable
              key={s.key}
              onPress={press}
              disabled={!press}
              style={({ pressed }) => [styles.song, pressed && detailStyles.pressed]}
            >
              <Text style={styles.number}>{s.number}</Text>
              <Text
                style={[styles.songName, !played && detailStyles.faint]}
                numberOfLines={1}
              >
                {s.name}
              </Text>
              <Text style={[styles.time, played && s.hours === most && styles.most]}>
                {played ? listened(s.hours * 60, unit) : '–'}
              </Text>
            </Pressable>
          )
        })}
      </Card>
    </Section>
  )
}

function Page({ page }: { page: AlbumPage }) {
  const unit = useSettings().time
  const songs = songsFor(page, 'all_time')
  const favourite = [...songs].sort((a, b) => b.hours - a.hours)[0]
  const lately = page.tracklist?.some((t) => t.hours_by_range)
    ? [...songsFor(page, '4_weeks')].sort((a, b) => b.hours - a.hours)[0]
    : undefined
  // Read once, when the page opens, so the average stays put while you look at it.
  const [now] = useState(() => Date.now())
  const days = Math.max(
    1,
    (now - new Date(page.first_played.replace(' ', 'T')).getTime()) / 86_400_000,
  )
  const ofArtist = page.artist_minutes ? page.minutes / page.artist_minutes : null
  return (
    <View style={detailStyles.page}>
      <Hero
        kind="Album"
        name={page.name}
        image={page.image}
        find={findFor('album', page, page.name)}
        links={[{ label: page.artist_name, onPress: () => openArtist(page.artist_name) }]}
        ranks={page.ranks}
        url={page.url}
      />
      <Tiles
        tiles={[
          timeTile(page.minutes, unit),
          { label: 'Streams', value: count(page.streams) },
          {
            label: 'Of all your listening',
            value: `${(page.share * 100).toFixed(page.share < 0.01 ? 2 : 1)}%`,
          },
        ]}
      />
      <Songs page={page} />
      <History page={page} />
      <Highlights
        facts={[
          favourite &&
            favourite.hours > 0 && {
              label: 'Favourite song',
              value: favourite.name,
              hint: `${listened(favourite.hours * 60, unit)}, ${pct((favourite.hours * 60) / page.minutes)} of your time on it`,
              onPress: songPress(favourite, page.artist_name),
            },
          lately !== undefined &&
            lately.hours > 0 && {
              label: 'Most played lately',
              value: lately.name,
              hint: `${listened(lately.hours * 60, unit)} in the last 4 weeks`,
              onPress: songPress(lately, page.artist_name),
            },
          ofArtist != null && {
            label: `Of your ${page.artist_name} listening`,
            value: pct(Math.min(1, ofArtist)),
          },
          {
            label: 'Since you found it',
            value: `${listened(page.minutes / days, unit)} a day`,
            hint: 'on average',
          },
        ]}
      />
    </View>
  )
}

export default function Album() {
  const { name, artist } = useLocalSearchParams<{ name: string; artist: string }>()
  const page = useAlbum(name, artist)
  return (
    <DetailScreen query={page} name={name} kind="albums">
      {(data) => <Page page={data} />}
    </DetailScreen>
  )
}

const styles = StyleSheet.create({
  none: { paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8 },
  song: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 9,
    borderRadius: 10,
  },
  number: {
    width: 26,
    textAlign: 'right',
    color: colors.faint,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  songName: { flex: 1, minWidth: 0, color: colors.text, fontSize: 14, fontWeight: '600' },
  time: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  most: { color: colors.accent, fontWeight: '700' },
})
