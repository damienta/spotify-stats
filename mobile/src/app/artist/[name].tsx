import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Artwork } from '@/components/artwork'
import { Card, Section } from '@/components/card'
import { DetailScreen, Hero, History, TrackList, Tiles, detailStyles } from '@/components/detail'
import { findFor } from '@/lib/pictures'
import { count, gigDate, listened, timeTile } from '@/lib/format'
import { shortLabel, ticketState } from '@/lib/gigs'
import { openAlbum, openUrl, songPress } from '@/lib/open'
import { useArtist, useStat } from '@/lib/queries'
import { useSettings } from '@/lib/settings'
import type { AlbumRow, ArtistPage, Touring } from '@/lib/types'
import { colors, space } from '@/theme'

// One of your top artists, like the web app's (web/src/screens/Artist.tsx): how much you play
// them, since when, which songs and albums, and their UK dates.

/** Their albums you play most, as covers two to a row. With a page they open it. */
function Albums({ artist, albums }: { artist: string; albums: AlbumRow[] }) {
  const unit = useSettings().time
  return (
    <Section title="Your top albums by them">
      <View style={styles.albums}>
        {albums.map((a) => (
          <Pressable
            key={a.name}
            onPress={a.page ? () => openAlbum(a.name, artist) : openUrl(a.url)}
            disabled={!a.page && !a.url}
            style={({ pressed }) => [styles.album, pressed && styles.dim]}
          >
            <Artwork src={a.image} name={a.name} find={findFor('album', a, a.name)} size={156} />
            <Text style={detailStyles.strong} numberOfLines={1}>
              {a.name}
            </Text>
            <Text style={detailStyles.small}>{listened(a.hours * 60, unit)}</Text>
          </Pressable>
        ))}
      </View>
    </Section>
  )
}

/** Their UK dates from Ticketmaster, when they're touring. */
function Gigs({ name }: { name: string }) {
  const touring = useStat<Touring[]>('concerts')
  // Read when the page opens, so ticket states don't change while you look.
  const [now] = useState(() => Date.now())
  const tour = touring.data?.find((t) => t.artist.toLowerCase() === name.toLowerCase())
  if (!tour?.events.length) return null
  return (
    <Section title="Playing the UK">
      <Card style={detailStyles.list}>
        {tour.events.map((gig) => {
          const tickets = ticketState(gig, now)
          const onSale = tickets.buyable
          return (
            <View key={gig.url + gig.date} style={detailStyles.row}>
              <View style={detailStyles.flex}>
                <Text style={detailStyles.strong} numberOfLines={1}>
                  {gigDate(gig.date)}
                </Text>
                <Text style={detailStyles.small} numberOfLines={1}>
                  {[gig.venue, gig.city].filter(Boolean).join(', ')}
                </Text>
              </View>
              <Pressable
                onPress={openUrl(gig.url)}
                accessibilityRole="link"
                style={[styles.ticket, onSale && styles.ticketOn]}
              >
                <Text style={[styles.ticketText, onSale && styles.ticketTextOn]}>
                  {onSale ? 'Tickets' : shortLabel(tickets.label)}
                </Text>
              </Pressable>
            </View>
          )
        })}
      </Card>
    </Section>
  )
}

function Page({ page }: { page: ArtistPage }) {
  const unit = useSettings().time
  const time = timeTile(page.minutes, unit)
  return (
    <View style={detailStyles.page}>
      <Hero
        kind="Artist"
        name={page.name}
        image={page.image}
        find={findFor('artist', page, page.name)}
        round
        ranks={page.ranks}
        url={page.url}
      />
      <Tiles
        tiles={[
          time,
          { label: 'Streams', value: count(page.streams) },
          { label: 'Tracks played', value: count(page.tracks) },
          {
            label: 'Of all your listening',
            value: page.share >= 0.001 ? `${(page.share * 100).toFixed(1)}%` : '<0.1%',
          },
        ]}
      />
      <History page={page} />
      <TrackList
        title="Your top tracks by them"
        tracks={page.top_tracks}
        onPress={(t) => songPress(t, page.name)}
      />
      {page.top_albums?.length ? <Albums artist={page.name} albums={page.top_albums} /> : null}
      <Gigs name={page.name} />
    </View>
  )
}

export default function Artist() {
  const { name } = useLocalSearchParams<{ name: string }>()
  const page = useArtist(name)
  return (
    <DetailScreen query={page} name={name} kind="artists">
      {(data) => <Page page={data} />}
    </DetailScreen>
  )
}

const styles = StyleSheet.create({
  albums: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  album: { flexBasis: '45%', flexGrow: 1, gap: 4, alignItems: 'flex-start' },
  dim: { opacity: 0.7 },
  ticket: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ticketOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  ticketText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  ticketTextOn: { color: '#000' },
})
