import { useScrollToTop } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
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
import { Card } from '@/components/card'
import { Segmented } from '@/components/segmented'
import { Problem, Skeleton } from '@/components/states'
import { findFor } from '@/lib/pictures'
import { count, listened, listenedOther, minutes } from '@/lib/format'
import { PAGES_FROM_EACH, openAlbum, openArtist, openTrack, openUrl } from '@/lib/open'
import { useStat } from '@/lib/queries'
import type { TopRow } from '@/lib/types'
import { useSettings } from '@/lib/settings'
import { useRefresh } from '@/lib/refresh'
import { colors, space } from '@/theme'

// Layout T1: the web app's Top screen (web/src/screens/Top.tsx) on a phone.
// No genres: Spotify stopped returning them to apps like this one.
type Kind = 'tracks' | 'artists' | 'albums'
type Range = '4_weeks' | '6_months' | '12_months' | 'all_time'

const KINDS: { value: Kind; label: string }[] = [
  { value: 'tracks', label: 'Tracks' },
  { value: 'artists', label: 'Artists' },
  { value: 'albums', label: 'Albums' },
]

const RANGES: { value: Range; label: string }[] = [
  { value: '4_weeks', label: '4 weeks' },
  { value: '6_months', label: '6 months' },
  { value: '12_months', label: '12 months' },
  { value: 'all_time', label: 'All time' },
]

// The list grows in steps, as on the web: top 10, then 50, then 100.
const STEPS = [10, 50, 100]

/** Artists open their page; songs and albums in each range's top 50 too; the rest, Spotify. */
const PICTURE_KIND = { tracks: 'track', artists: 'artist', albums: 'album' } as const

function press(row: TopRow, rank: number, kind: Kind) {
  if (kind === 'artists') return () => openArtist(row.name)
  const artist = row.artist_name
  if (artist && rank <= PAGES_FROM_EACH) {
    return kind === 'albums' ? () => openAlbum(row.name, artist) : () => openTrack(row.name, artist)
  }
  return openUrl(row.url)
}

function Leader({ row, kind }: { row: TopRow; kind: Kind }) {
  const unit = useSettings().time
  const other = listenedOther(row.hours * 60, unit)
  return (
    <Card style={styles.flush}>
      <Pressable onPress={press(row, 1, kind)} style={styles.leader}>
        <Artwork
          src={row.image}
          name={row.name}
          find={findFor(PICTURE_KIND[kind], row, row.name)}
          size={96}
          round={kind === 'artists'}
        />
        <View style={styles.flex}>
          <Text style={styles.rank1}>#1</Text>
          <Text style={styles.leaderName} numberOfLines={2}>
            {row.name}
          </Text>
          {row.artist_name && (
            <Text style={styles.small} numberOfLines={1}>
              {row.artist_name}
            </Text>
          )}
          <Text style={styles.leaderTime}>
            {listened(row.hours * 60, unit)}
            {other && <Text style={styles.small}> ({other})</Text>}
          </Text>
          <Text style={styles.small}>{count(row.streams)} streams</Text>
        </View>
      </Pressable>
    </Card>
  )
}

function Row({ row, rank, kind }: { row: TopRow; rank: number; kind: Kind }) {
  return (
    <Pressable
      onPress={press(row, rank, kind)}
      disabled={!press(row, rank, kind)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.rank}>{rank}</Text>
      <Artwork
        src={row.image}
        name={row.name}
        find={findFor(PICTURE_KIND[kind], row, row.name)}
        size={44}
        round={kind === 'artists'}
      />
      <View style={styles.flex}>
        <Text style={styles.strong} numberOfLines={1}>
          {row.name}
        </Text>
        {row.artist_name && (
          <Text style={styles.small} numberOfLines={1}>
            {row.artist_name}
          </Text>
        )}
      </View>
      <View style={styles.right}>
        {/* Rows always say minutes, like the web, so they line up and compare. */}
        <Text style={styles.rowTime}>{minutes(row.hours * 60)}</Text>
        <Text style={styles.faint}>{count(row.streams)} streams</Text>
      </View>
    </Pressable>
  )
}

function TopList({ kind, range }: { kind: Kind; range: Range }) {
  const top = useStat<TopRow[]>(`top_${kind}`, range)
  const [step, setStep] = useState(0)
  if (top.isError) return <Problem error={top.error} onRetry={() => top.refetch()} />
  if (!top.data) {
    return (
      <View style={styles.list}>
        <Skeleton height={128} />
        <Skeleton height={420} />
      </View>
    )
  }
  if (!top.data.length) return <Text style={styles.empty}>Nothing played in this time yet.</Text>
  const [first, ...rest] = top.data
  const limit = STEPS[step]
  // The next step, until everything is on screen.
  const next = top.data.length > limit ? STEPS[step + 1] : undefined
  return (
    <View style={styles.list}>
      <Leader row={first} kind={kind} />
      {rest.length > 0 && (
        <Card style={styles.rows}>
          {rest.slice(0, limit - 1).map((row, i) => (
            <Row key={`${row.name}-${row.artist_name}`} row={row} rank={i + 2} kind={kind} />
          ))}
          {top.data.length > STEPS[0] && (
            <Pressable
              onPress={() => setStep(next ? step + 1 : 0)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.more, pressed && styles.pressed]}
            >
              <Text style={styles.moreLabel}>
                {next ? `Show top ${Math.min(next, top.data.length)}` : 'Show top 10'}
              </Text>
              <Ionicons name={next ? 'chevron-down' : 'chevron-up'} size={16} color={colors.text} />
            </Pressable>
          )}
        </Card>
      )}
    </View>
  )
}

/** Your top tracks, artists and albums for each range: layout T1, like the web app. */
export default function Top() {
  // Tapping this tab again while you're on it scrolls back to the top.
  const scroller = useRef<ScrollViewInstance>(null)
  useScrollToTop(scroller)
  const { refreshing, refresh } = useRefresh()
  const insets = useSafeAreaInsets()
  const [kind, setKind] = useState<Kind>('tracks')
  const [range, setRange] = useState<Range>('4_weeks')
  return (
    <ScrollView
      ref={scroller}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />
      }
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
    >
      <Text style={styles.title} accessibilityRole="header">
        Your top
      </Text>
      <Segmented options={KINDS} value={kind} onChange={setKind} />
      <Segmented options={RANGES} value={range} onChange={setRange} />
      {/* A new list starts short again. */}
      <TopList key={`${kind}-${range}`} kind={kind} range={range} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: space.gap, paddingBottom: 40 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800', marginBottom: 4 },
  list: { gap: space.gap, marginTop: 4 },
  flush: { padding: 0 },
  leader: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  rank1: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  leaderName: { color: colors.text, fontSize: 22, fontWeight: '800', lineHeight: 27 },
  leaderTime: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  rows: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 12 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.05)' },
  rank: {
    width: 26,
    textAlign: 'right',
    color: colors.faint,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  flex: { flex: 1, minWidth: 0 },
  right: { alignItems: 'flex-end' },
  strong: { color: colors.text, fontSize: 14, fontWeight: '700' },
  small: { color: colors.muted, fontSize: 12 },
  faint: { color: colors.faint, fontSize: 11, fontVariant: ['tabular-nums'] },
  rowTime: { color: colors.text, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  empty: { color: colors.muted, fontSize: 14, textAlign: 'center', paddingVertical: 24 },
  more: {
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    marginVertical: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  moreLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },
})
