import { useScrollToTop } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Artwork } from '@/components/artwork'
import { Card, Section } from '@/components/card'
import { ListeningClock } from '@/components/listening-clock'
import { MinutesChart } from '@/components/minutes-chart'
import { Segmented } from '@/components/segmented'
import { Problem, Skeleton } from '@/components/states'
import { type Find, findFor } from '@/lib/pictures'
import { count, listened, listenedOther, minutes, percent } from '@/lib/format'
import { openArtist, openTrack, openUrl, useSongPages } from '@/lib/open'
import { fillPeriod, GRAIN_STAT, type PeriodName } from '@/lib/periods'
import { useStat } from '@/lib/queries'
import { useSettings } from '@/lib/settings'
import type {
  ClockCell,
  Discovery,
  Period,
  Repeat,
  Skips,
  Streaks,
  TopRow,
  Totals,
} from '@/lib/types'
import { colors, space } from '@/theme'

// The web app's Stats screen (web/src/screens/Stats.tsx) on a phone, in the same order.

const PERIODS: { value: PeriodName; label: string; long: string }[] = [
  { value: 'today', label: 'Day', long: 'today' },
  { value: 'this_week', label: 'Week', long: 'this week' },
  { value: 'this_month', label: 'Month', long: 'this month' },
  { value: 'this_year', label: 'Year', long: 'this year' },
]


function BigNumber({ period }: { period: PeriodName }) {
  const totals = useStat<Totals>('totals', period)
  const unit = useSettings().time
  const long = PERIODS.find((p) => p.value === period)!.long
  if (totals.isError) return <Problem error={totals.error} onRetry={() => totals.refetch()} />
  const m = totals.data ? totals.data.hours * 60 : 0
  const other = listenedOther(m, unit)
  return (
    <View style={styles.big}>
      <Text style={styles.small}>Listening time {long}</Text>
      {totals.data ? (
        <>
          {/* "12,345 minutes" is too wide for a phone at full size, so long values step down. */}
          <Text
            style={[styles.bigValue, listened(m, unit).length > 11 && styles.bigValueLong]}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            {listened(m, unit)}
          </Text>
          {other && <Text style={styles.bigOther}>({other})</Text>}
        </>
      ) : (
        <Skeleton height={56} width={220} />
      )}
    </View>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <Card style={styles.tile}>
      <Text style={styles.small}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
    </Card>
  )
}

function Tiles({ period }: { period: PeriodName }) {
  const totals = useStat<Totals>('totals', period)
  const skips = useStat<Skips>('skips', period)
  const t = totals.data
  return (
    <View style={styles.grid}>
      <Tile label="Streams" value={t ? count(t.streams) : '–'} />
      <Tile label="Artists" value={t ? count(t.artists) : '–'} />
      <Tile label="Tracks" value={t ? count(t.tracks) : '–'} />
      <Tile label="Skip rate" value={skips.data ? percent(skips.data.skip_rate) : '–'} />
    </View>
  )
}

function Chart({ period }: { period: PeriodName }) {
  const data = useStat<Period[]>(GRAIN_STAT[period], period)
  const title =
    period === 'today'
      ? 'Minutes by hour'
      : period === 'this_year'
        ? 'Minutes by month'
        : 'Minutes by day'
  return (
    <Section title={title}>
      <Card>
        {data.isError ? (
          <Problem error={data.error} onRetry={() => data.refetch()} />
        ) : data.data ? (
          <MinutesChart points={fillPeriod(period, data.data)} height={150} />
        ) : (
          <Skeleton height={166} />
        )}
      </Card>
    </Section>
  )
}

function Favourite({ label, row, round }: { label: string; row?: TopRow; round?: boolean }) {
  const hasPage = useSongPages()
  // The artist opens their page; the song its page if it's one of your top songs.
  const onPress = !row
    ? undefined
    : round
      ? () => openArtist(row.name)
      : hasPage(row.name, row.artist_name)
        ? () => openTrack(row.name, row.artist_name!)
        : openUrl(row.url)
  return (
    <Card style={styles.flush}>
      <Pressable onPress={onPress} disabled={!onPress} style={styles.favourite}>
        {row && (
          <Artwork
            src={row.image}
            name={row.name}
            find={findFor(round ? 'artist' : 'track', row, row.name)}
            size={56}
            round={round}
          />
        )}
        <View style={styles.flex}>
          <Text style={styles.small}>{label}</Text>
          <Text style={styles.favouriteName} numberOfLines={1}>
            {row?.name ?? '–'}
          </Text>
          {row && (
            <Text style={styles.faint} numberOfLines={1}>
              {minutes(row.hours * 60)}
              {row.artist_name && ` · ${row.artist_name}`}
            </Text>
          )}
        </View>
      </Pressable>
    </Card>
  )
}

function Favourites({ period }: { period: PeriodName }) {
  const artists = useStat<TopRow[]>('top_artists', period)
  const tracks = useStat<TopRow[]>('top_tracks', period)
  return (
    <View style={styles.stack}>
      <Favourite label="Top artist" row={artists.data?.[0]} round />
      <Favourite label="Top track" row={tracks.data?.[0]} />
    </View>
  )
}

function Clock({ period }: { period: PeriodName }) {
  const clock = useStat<ClockCell[]>('listening_clock', period)
  return (
    <Section title="When you listen">
      <Card>
        {clock.isError ? (
          <Problem error={clock.error} onRetry={() => clock.refetch()} />
        ) : clock.data ? (
          // A new period starts with nothing picked.
          <ListeningClock key={period} cells={clock.data} />
        ) : (
          <Skeleton height={300} />
        )}
      </Card>
    </Section>
  )
}

function StreakCards() {
  const streaks = useStat<Streaks>('streaks')
  const s = streaks.data
  return (
    <View style={styles.grid}>
      <Card style={styles.tile}>
        <Ionicons name="flame" size={20} color={colors.accent} />
        <Text style={[styles.small, styles.gapTop]}>Current streak</Text>
        <Text style={styles.tileValue}>{s ? `${count(s.current.days)} days` : '–'}</Text>
      </Card>
      <Card style={styles.tile}>
        <Ionicons name="trophy" size={20} color={colors.accent} />
        <Text style={[styles.small, styles.gapTop]}>Longest streak</Text>
        <Text style={styles.tileValue}>{s ? `${count(s.longest.days)} days` : '–'}</Text>
        {s?.longest.start && (
          <Text style={styles.tiny}>
            {s.longest.start} to {s.longest.end}
          </Text>
        )}
      </Card>
    </View>
  )
}

function ListRow({
  title,
  subtitle,
  right,
  image,
  find,
  round,
  onPress,
  accent,
}: {
  title: string
  subtitle: string
  right: string
  image?: string | null
  find?: Find
  round?: boolean
  onPress?: () => void
  accent?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}
    >
      <Artwork src={image} name={title} find={find} size={44} round={round} />
      <View style={styles.flex}>
        <Text style={styles.strong} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.small} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Text style={accent ? styles.accentRight : styles.faint}>{right}</Text>
    </Pressable>
  )
}

function Lists({ period }: { period: PeriodName }) {
  const repeat = useStat<Repeat[]>('on_repeat', period)
  const discoveries = useStat<Discovery[]>('discoveries', period)
  const hasPage = useSongPages()
  return (
    <>
      <Section title="On repeat">
        <Card style={styles.list}>
          {repeat.data?.length ? (
            repeat.data
              .slice(0, 5)
              .map((r) => (
                <ListRow
                  key={`${r.track_name}-${r.day}`}
                  title={r.track_name}
                  subtitle={`${r.artist_name} · ${r.day}`}
                  right={`${r.streams}×`}
                  image={r.image}
                  find={findFor('track', r, r.track_name)}
                  onPress={
                    hasPage(r.track_name, r.artist_name)
                      ? () => openTrack(r.track_name, r.artist_name)
                      : openUrl(r.url)
                  }
                  accent
                />
              ))
          ) : (
            <Text style={styles.empty}>{repeat.isPending ? 'Loading…' : 'No repeats yet.'}</Text>
          )}
        </Card>
      </Section>
      <Section title="New to you">
        <Card style={styles.list}>
          {discoveries.data?.length ? (
            discoveries.data
              .slice(0, 5)
              .map((d) => (
                <ListRow
                  key={d.artist_name}
                  title={d.artist_name}
                  subtitle={`First heard ${d.first_played}`}
                  right={minutes(d.minutes)}
                  image={d.image}
                  find={findFor('artist', d, d.artist_name)}
                  onPress={openUrl(d.url)}
                  round
                />
              ))
          ) : (
            <Text style={styles.empty}>
              {discoveries.isPending ? 'Loading…' : 'No new artists in this time.'}
            </Text>
          )}
        </Card>
      </Section>
    </>
  )
}

/** Day, week, month or year: the big number, tiles, chart, favourites, clock and streaks. */
export default function Stats() {
  // Tapping this tab again while you're on it scrolls back to the top.
  const scroller = useRef<ScrollViewInstance>(null)
  useScrollToTop(scroller)
  const insets = useSafeAreaInsets()
  const client = useQueryClient()
  const [period, setPeriod] = useState<PeriodName>('this_week')
  const [refreshing, setRefreshing] = useState(false)
  // Pull down to fetch the latest build now, instead of the web app's refresh button.
  const refresh = async () => {
    setRefreshing(true)
    await client.refetchQueries({ queryKey: ['stat'], type: 'active' }).catch(() => undefined)
    setRefreshing(false)
  }
  return (
    <ScrollView
      ref={scroller}
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />
      }
    >
      <Text style={styles.title} accessibilityRole="header">
        Your stats
      </Text>
      <Segmented options={PERIODS} value={period} onChange={setPeriod} />
      <BigNumber period={period} />
      <Tiles period={period} />
      <Chart period={period} />
      <Favourites period={period} />
      <Clock period={period} />
      <StreakCards />
      <Lists period={period} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: 20, paddingBottom: 40 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800' },
  big: { alignItems: 'center', paddingVertical: 8, gap: 2 },
  bigValue: {
    color: colors.accent,
    fontSize: 52,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  bigValueLong: { fontSize: 40 },
  bigOther: { color: colors.muted, fontSize: 17, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  tile: { flexBasis: '47%', flexGrow: 1 },
  tileValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  gapTop: { marginTop: 8 },
  tiny: { color: colors.faint, fontSize: 11 },
  stack: { gap: space.gap },
  flush: { padding: 0 },
  favourite: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  favouriteName: { color: colors.text, fontSize: 17, fontWeight: '700' },
  flex: { flex: 1, minWidth: 0 },
  small: { color: colors.muted, fontSize: 12 },
  faint: { color: colors.faint, fontSize: 12, fontVariant: ['tabular-nums'] },
  strong: { color: colors.text, fontSize: 14, fontWeight: '700' },
  list: { padding: 6 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 12 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.05)' },
  accentRight: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  empty: { color: colors.muted, fontSize: 14, textAlign: 'center', paddingVertical: 20 },
})
