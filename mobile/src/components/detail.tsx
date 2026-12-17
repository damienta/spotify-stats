// The parts artist, album and song pages share, laid out like the web app on a phone (P1):
// a big cover, your rank in each range, stat tiles, minutes by month, highlights and lists.
// Mirrors web/src/components/DetailParts.tsx.

import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Artwork } from '@/components/artwork'
import { Card, Section } from '@/components/card'
import { MinutesChart } from '@/components/minutes-chart'
import { Problem, Skeleton } from '@/components/states'
import { type Find, findFor } from '@/lib/pictures'
import { ApiError } from '@/lib/api'
import { ago, count, listened } from '@/lib/format'
import { openUrl } from '@/lib/open'
import { months } from '@/lib/periods'
import { useSettings } from '@/lib/settings'
import type { Period, RankWindow, TopRow } from '@/lib/types'
import { colors, space } from '@/theme'

export const RANGES: { key: RankWindow; label: string }[] = [
  { key: '4_weeks', label: '4 weeks' },
  { key: '6_months', label: '6 months' },
  { key: '12_months', label: '12 months' },
  { key: 'all_time', label: 'All time' },
]

export const pct = (share: number) => `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`

export const longDate = (iso: string) =>
  new Date(iso.replace(' ', 'T')).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

const back = () => (router.canGoBack() ? router.back() : router.replace('/'))

/**
 * The page around a query: Back, pull to refresh, and the loading, error and "no page" states.
 * `kind` words the 404: "There's no page for X yet. Pages are made for your top 50 songs...".
 */
export function DetailScreen<T>({
  query,
  name,
  kind,
  children,
}: {
  query: { data?: T; error: unknown; isError: boolean; refetch: () => unknown }
  name: string
  kind: 'artists' | 'albums' | 'songs'
  children: (data: T) => ReactNode
}) {
  const insets = useSafeAreaInsets()
  const client = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    await client.refetchQueries({ queryKey: ['stat'], type: 'active' })
    setRefreshing(false)
  }
  const notTop = query.error instanceof ApiError && query.error.status === 404
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.muted} />
      }
    >
      <Pressable onPress={back} accessibilityRole="button" hitSlop={10} style={styles.back}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
        <Text style={styles.backLabel}>Back</Text>
      </Pressable>
      {notTop ? (
        <Card>
          <Text style={styles.small}>
            There’s no page for {name} yet. Pages are made for your top 50 {kind} in each range,
            and rebuilt every hour.
          </Text>
        </Card>
      ) : query.isError ? (
        <Problem error={query.error} onRetry={() => query.refetch()} />
      ) : !query.data ? (
        <View style={styles.stack}>
          <View style={styles.center}>
            <Skeleton height={180} width={180} />
          </View>
          <Skeleton height={64} />
          <Skeleton height={180} />
        </View>
      ) : (
        children(query.data)
      )}
    </ScrollView>
  )
}

/** A link under the title: the artist on a song or album page, or the album on a song page. */
export interface HeroLink {
  label: string
  onPress: () => void
}

/** Cover, kind, name, links, your ranks and Open in Spotify, centred like the web on a phone. */
export function Hero({
  kind,
  name,
  image,
  find,
  round,
  links = [],
  ranks,
  url,
}: {
  kind: 'Artist' | 'Album' | 'Song'
  name: string
  image?: string | null
  find?: Find
  round?: boolean
  links?: HeroLink[]
  ranks: Record<RankWindow, number | null>
  url?: string | null
}) {
  return (
    <View style={styles.hero}>
      <Artwork src={image} name={name} find={find} size={180} round={round} />
      <Text style={styles.kicker}>{kind.toUpperCase()}</Text>
      <Text style={styles.title} accessibilityRole="header">
        {name}
      </Text>
      {links.length > 0 && (
        <View style={styles.links}>
          {links.map((l, i) => (
            <View key={l.label} style={styles.linkRow}>
              {i > 0 && <Text style={styles.sub}> · </Text>}
              <Pressable onPress={l.onPress} accessibilityRole="link" hitSlop={6}>
                <Text style={[styles.sub, styles.underline]}>{l.label}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      <Ranks ranks={ranks} />
      {url && (
        <Pressable
          onPress={openUrl(url)}
          accessibilityRole="link"
          style={({ pressed }) => [styles.spotify, pressed && styles.spotifyPressed]}
        >
          <Ionicons name="open-outline" size={16} color="#000" />
          <Text style={styles.spotifyText}>Open in Spotify</Text>
        </Pressable>
      )}
    </View>
  )
}

/**
 * Your rank in each range as four tiles. The best is filled green; on a tie, the most recent
 * range, since that says how much you play it now.
 */
export function Ranks({ ranks }: { ranks: Record<RankWindow, number | null> }) {
  const ranked = RANGES.map((r) => ranks[r.key]).filter((n): n is number => n != null)
  if (!ranked.length) return null
  const best = RANGES.find((r) => ranks[r.key] === Math.min(...ranked))?.key
  return (
    <View style={styles.ranks}>
      {RANGES.map((r) => {
        const rank = ranks[r.key]
        const top = r.key === best
        return (
          <View
            key={r.key}
            style={[styles.rank, top && styles.rankTop]}
            accessible
            accessibilityLabel={
              rank == null ? `Not in your top 100 over ${r.label}` : `Number ${rank} over ${r.label}`
            }
          >
            <Text style={[styles.rankValue, top && styles.onAccent, rank == null && styles.faint]}>
              {rank == null ? '–' : `#${rank}`}
            </Text>
            <Text style={[styles.rankLabel, top && styles.onAccent]}>{r.label}</Text>
          </View>
        )
      })}
    </View>
  )
}

/** Stat tiles, two to a row. */
export function Tiles({ tiles }: { tiles: { label: string; value: string }[] }) {
  return (
    <View style={styles.tiles}>
      {tiles.map((t) => (
        <Card key={t.label} style={styles.tile}>
          <Text style={styles.small} numberOfLines={1}>
            {t.label}
          </Text>
          <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
            {t.value}
          </Text>
        </Card>
      ))}
    </View>
  )
}

/** First and last played, and a bar for every month since. */
export function History({
  page,
}: {
  page: { first_played: string; first_track?: string; last_played: string; minutes_by_month: Period[] }
}) {
  const unit = useSettings().time
  const points = months(page.minutes_by_month)
  const busiest = points.find((p) => p.highlight)
  return (
    <Section title="Minutes by month">
      <Card style={styles.stack}>
        <Text style={styles.small}>
          First played on <Text style={styles.white}>{longDate(page.first_played)}</Text>
          {page.first_track ? (
            <>
              {' '}
              with <Text style={styles.white}>{page.first_track}</Text>
            </>
          ) : null}
          . Last played {ago(page.last_played.replace(' ', 'T'))} ago.
        </Text>
        <MinutesChart points={points} height={140} />
        {busiest && (
          <Text style={styles.faintSmall}>
            Busiest month: {busiest.label}, {listened(busiest.minutes, unit)}
          </Text>
        )}
      </Card>
    </Section>
  )
}

/** A card of facts, one per line: the label on the left, the fact on the right. */
export function Highlights({
  facts,
}: {
  facts: ({ label: string; value: string; hint?: string; onPress?: () => void } | false)[]
}) {
  const shown = facts.filter((f) => f !== false)
  if (!shown.length) return null
  return (
    <Section title="Highlights">
      <Card style={styles.facts}>
        {shown.map((f, i) => (
          <Pressable
            key={f.label}
            onPress={f.onPress}
            disabled={!f.onPress}
            style={[styles.fact, i > 0 && styles.divider]}
          >
            <Text style={[styles.small, styles.factLabel]}>{f.label}</Text>
            <View style={styles.factRight}>
              <Text style={styles.strong} numberOfLines={2}>
                {f.value}
              </Text>
              {f.hint && <Text style={styles.faintSmall}>{f.hint}</Text>}
            </View>
          </Pressable>
        ))}
      </Card>
    </Section>
  )
}

/** Numbered songs with cover, minutes and streams; each opens its page or Spotify. */
export function TrackList({
  title,
  tracks,
  onPress,
}: {
  title: string
  tracks: TopRow[]
  onPress: (t: TopRow) => (() => void) | undefined
}) {
  const unit = useSettings().time
  return (
    <Section title={title}>
      <Card style={styles.list}>
        {tracks.map((t, i) => {
          const press = onPress(t)
          return (
            <Pressable
              key={t.name}
              onPress={press}
              disabled={!press}
              accessibilityRole={press ? 'button' : undefined}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <Text style={styles.number}>{i + 1}</Text>
              <Artwork src={t.image} name={t.name} find={findFor('track', t, t.name)} size={44} />
              <Text style={[styles.strong, styles.flex]} numberOfLines={1}>
                {t.name}
              </Text>
              <View style={styles.right}>
                <Text style={styles.strongSmall}>{listened(t.hours * 60, unit)}</Text>
                <Text style={styles.faintSmall}>{count(t.streams)} streams</Text>
              </View>
            </Pressable>
          )
        })}
      </Card>
    </Section>
  )
}

export const detailStyles = StyleSheet.create({
  page: { gap: space.section },
  stack: { gap: space.gap },
  list: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 12 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.05)' },
  number: {
    width: 24,
    textAlign: 'right',
    color: colors.faint,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  flex: { flex: 1, minWidth: 0 },
  right: { alignItems: 'flex-end' },
  strong: { color: colors.text, fontSize: 14, fontWeight: '700' },
  strongSmall: { color: colors.text, fontSize: 12, fontWeight: '700' },
  small: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  faintSmall: { color: colors.faint, fontSize: 12 },
  white: { color: colors.text, fontWeight: '700' },
  faint: { color: colors.faint },
})

const styles = StyleSheet.create({
  ...detailStyles,
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: space.section, paddingBottom: 48 },
  center: { alignItems: 'center' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  hero: { alignItems: 'center', gap: 8 },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginTop: 8 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800', textAlign: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  linkRow: { flexDirection: 'row' },
  sub: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  underline: { textDecorationLine: 'underline' },
  ranks: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginTop: 6 },
  rank: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rankTop: { backgroundColor: colors.accent, borderColor: colors.accent },
  rankValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rankLabel: { color: colors.muted, fontSize: 11 },
  onAccent: { color: '#000', fontWeight: '700' },
  spotify: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 6,
  },
  spotifyPressed: { backgroundColor: colors.accentBright },
  spotifyText: { color: '#000', fontSize: 14, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  tile: { flexBasis: '45%', flexGrow: 1 },
  tileValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  facts: { paddingVertical: 4 },
  fact: { flexDirection: 'row', alignItems: 'baseline', gap: 16, paddingVertical: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  factLabel: { flexShrink: 1 },
  factRight: { flex: 1, alignItems: 'flex-end' },
})
