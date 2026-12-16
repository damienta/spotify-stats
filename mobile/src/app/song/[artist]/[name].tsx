import { useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'

import {
  DetailScreen,
  Hero,
  Highlights,
  History,
  Tiles,
  detailStyles,
  longDate,
  pct,
} from '@/components/detail'
import { findFor } from '@/lib/pictures'
import { count, timeTile } from '@/lib/format'
import { openAlbum, openArtist } from '@/lib/open'
import { useTrack } from '@/lib/queries'
import { useSettings } from '@/lib/settings'
import type { TrackPage } from '@/lib/types'

// One of your top songs, like the web app's (web/src/screens/Track.tsx): how much you play it,
// since when, and your records with it.

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st. */
const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
}

const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`

function Page({ page }: { page: TrackPage }) {
  const unit = useSettings().time
  const links = [{ label: page.artist_name, onPress: () => openArtist(page.artist_name) }]
  if (page.album_name) {
    const album = page.album_name
    links.push({ label: album, onPress: () => openAlbum(album, page.artist_name) })
  }
  return (
    <View style={detailStyles.page}>
      <Hero
        kind="Song"
        name={page.name}
        image={page.image}
        find={findFor('track', page, page.name)}
        links={links}
        ranks={page.ranks}
        url={page.url}
      />
      <Tiles
        tiles={[
          timeTile(page.minutes, unit),
          { label: 'Streams', value: count(page.streams) },
          {
            label: `Of your ${page.artist_name}`,
            value: pct(Math.min(1, page.minutes / (page.artist_minutes || 1))),
          },
        ]}
      />
      <History page={page} />
      <Highlights
        facts={[
          {
            label: `By ${page.artist_name}`,
            value: `Your ${page.artist_rank === 1 ? 'favourite' : `${ordinal(page.artist_rank)} favourite`}`,
            hint: 'of their songs you play',
            onPress: () => openArtist(page.artist_name),
          },
          page.most_in_a_day > 0 && {
            label: 'Most in one day',
            value: plural(page.most_in_a_day, 'play', 'plays'),
            hint: page.most_in_a_day_on ? `on ${longDate(page.most_in_a_day_on)}` : undefined,
          },
          page.longest_streak > 0 && {
            label: 'Days in a row',
            value: plural(page.longest_streak, 'day', 'days'),
            hint: 'your longest run of playing it',
          },
          {
            label: 'Skipped',
            value: pct(page.skip_rate),
            hint: 'of plays, before 30 seconds',
          },
        ]}
      />
    </View>
  )
}

export default function Song() {
  const { name, artist } = useLocalSearchParams<{ name: string; artist: string }>()
  const page = useTrack(name, artist)
  return (
    <DetailScreen query={page} name={name} kind="songs">
      {(data) => <Page page={data} />}
    </DetailScreen>
  )
}
