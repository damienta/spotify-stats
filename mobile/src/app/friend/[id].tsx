import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle } from 'react-native-svg'

import { Artwork } from '@/components/artwork'
import { Button } from '@/components/button'
import { Card, Section } from '@/components/card'
import { Problem, Skeleton } from '@/components/states'
import { ApiError } from '@/lib/api'
import { openBattles } from '@/lib/battles'
import { count, minutes } from '@/lib/format'
import { openArtist } from '@/lib/open'
import { useCompare, useFriendSummary, useRemoveFriend } from '@/lib/queries'
import type { Compare, PublicRow } from '@/lib/types'
import { colors, space } from '@/theme'

// A friend's page, like the web app's (web/src/screens/Friend.tsx): their summary and how
// your tastes compare.

const back = () => (router.canGoBack() ? router.back() : router.replace('/friends'))

/** Taste match as a ring filled to the percentage. */
function TasteRing({ value }: { value: number | null }) {
  const r = 42
  const circumference = 2 * Math.PI * r
  const filled = value === null ? 0 : (value / 100) * circumference
  return (
    <View style={styles.ring}>
      <Svg viewBox="0 0 100 100" width={104} height={104} style={styles.ringSvg}>
        <Circle cx="50" cy="50" r={r} fill="none" strokeWidth={9} stroke="rgba(255,255,255,0.1)" />
        <Circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth={9}
          strokeLinecap="round"
          stroke={colors.accent}
          strokeDasharray={`${circumference}`}
          strokeDashoffset={circumference - filled}
        />
      </Svg>
      <Text style={styles.ringValue}>{value === null ? '–' : `${value}%`}</Text>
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

/** One of their rows: opens in Spotify, since you have no page for their artists. */
function RowItem({ row, rank }: { row: PublicRow; rank: number }) {
  return (
    <Pressable
      onPress={row.url ? () => Linking.openURL(row.url!) : undefined}
      disabled={!row.url}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.rank}>{rank}</Text>
      <Artwork src={row.image} name={row.name} size={44} round={!row.artist_name} />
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
    </Pressable>
  )
}

function List({ title, rows, empty }: { title: string; rows: PublicRow[]; empty: string }) {
  return (
    <Section title={title}>
      <Card style={styles.list}>
        {rows.length ? (
          rows.map((row, i) => <RowItem key={`${row.name}-${i}`} row={row} rank={i + 1} />)
        ) : (
          <Text style={styles.empty}>{empty}</Text>
        )}
      </Card>
    </Section>
  )
}

function BothLove({ compare }: { compare: Compare }) {
  return (
    <Section title="You both love">
      <Card style={styles.list}>
        {compare.both_love.length ? (
          compare.both_love.map((a) => (
            <Pressable
              key={a.name}
              onPress={() => openArtist(a.name)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <Artwork src={a.image} name={a.name} size={44} round />
              <View style={styles.flex}>
                <Text style={styles.strong} numberOfLines={1}>
                  {a.name}
                </Text>
                <Text style={styles.small}>
                  #{a.your_rank} for you · #{a.their_rank} for {compare.display_name}
                </Text>
              </View>
            </Pressable>
          ))
        ) : (
          <Text style={styles.empty}>No artists in common in the last 12 months yet.</Text>
        )}
      </Card>
    </Section>
  )
}

function RemoveFriend({ userId, name }: { userId: string; name: string }) {
  const [confirming, setConfirming] = useState(false)
  const remove = useRemoveFriend()
  if (!confirming) {
    return (
      <Pressable
        onPress={() => setConfirming(true)}
        accessibilityRole="button"
        style={styles.outline}
      >
        <Ionicons name="person-remove-outline" size={16} color={colors.danger} />
        <Text style={styles.dangerText}>Remove friend</Text>
      </Pressable>
    )
  }
  return (
    <View style={styles.confirm} accessibilityRole="alert">
      <Text style={styles.strong}>Remove {name}?</Text>
      <Text style={styles.small}>
        You’ll stop seeing each other’s stats, and your battles are deleted. They won’t be told, and
        you can add each other again with a friend code.
      </Text>
      {remove.isError && (
        <Text style={styles.dangerText}>That didn’t work. Try again in a minute.</Text>
      )}
      <View style={styles.buttons}>
        <Pressable
          onPress={() => remove.mutate(userId, { onSuccess: back })}
          disabled={remove.isPending}
          accessibilityRole="button"
          style={styles.dangerButton}
        >
          <Text style={styles.dangerButtonText}>{remove.isPending ? 'Removing…' : 'Remove'}</Text>
        </Pressable>
        <Pressable
          onPress={() => setConfirming(false)}
          disabled={remove.isPending}
          accessibilityRole="button"
          style={styles.cancel}
        >
          <Text style={styles.strong}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  )
}

export default function FriendPage() {
  const insets = useSafeAreaInsets()
  const { id } = useLocalSearchParams<{ id: string }>()
  const summary = useFriendSummary(id)
  const compare = useCompare(id)
  const gone = summary.error instanceof ApiError && summary.error.status === 404
  const s = summary.data
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
    >
      <Pressable onPress={back} accessibilityRole="button" hitSlop={10} style={styles.back}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
        <Text style={styles.backLabel}>Friends</Text>
      </Pressable>

      {gone ? (
        <Card>
          <Text style={styles.small}>
            You can’t see this person’s stats. They may have turned sharing off or removed you.
          </Text>
        </Card>
      ) : summary.isError ? (
        <Problem error={summary.error} onRetry={() => summary.refetch()} />
      ) : !s ? (
        <View style={styles.stack}>
          <Skeleton height={140} />
          <Skeleton height={90} />
          <Skeleton height={260} />
        </View>
      ) : (
        <>
          <View style={styles.hero}>
            <Artwork name={s.display_name} size={96} round />
            <Text style={styles.kicker}>FRIEND</Text>
            <Text style={styles.name} numberOfLines={2}>
              {s.display_name}
            </Text>
            <Button label="Battle" icon="flash" onPress={() => openBattles(id)} />
            <View style={styles.match}>
              {compare.data ? (
                <TasteRing value={compare.data.taste_match} />
              ) : (
                <Skeleton height={104} width={104} round />
              )}
              <Text style={styles.small}>Taste match</Text>
            </View>
          </View>

          {!s.ready && (
            <Card>
              <Text style={styles.small}>
                {s.display_name}’s stats are still being built. New accounts start with only
                their last few plays, so check back in a day or two.
              </Text>
            </Card>
          )}
          {compare.data && compare.data.taste_match === null && s.ready && (
            <Text style={styles.small}>Not enough listening on one side yet to compare tastes.</Text>
          )}

          <View style={styles.grid}>
            <Tile label="This week" value={minutes(s.minutes_this_week)} />
            <Tile
              label="Current streak"
              value={`${count(s.streak_days)} ${s.streak_days === 1 ? 'day' : 'days'}`}
            />
          </View>

          {compare.isError ? (
            <Problem error={compare.error} onRetry={() => compare.refetch()} />
          ) : !compare.data ? (
            <Skeleton height={200} />
          ) : (
            <>
              <BothLove compare={compare.data} />
              <List
                title="Theirs, new to you"
                rows={compare.data.new_to_you}
                empty="Nothing new: you've played all their top artists."
              />
            </>
          )}

          <List title="Their top artists, 4 weeks" rows={s.top_artists} empty="Nothing yet." />
          <List title="Their top tracks, 4 weeks" rows={s.top_tracks} empty="Nothing yet." />

          <RemoveFriend userId={id} name={s.display_name} />
        </>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: space.section, paddingBottom: 48 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  stack: { gap: space.gap },
  hero: { alignItems: 'center', gap: 6 },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', marginTop: 8 },
  name: { color: colors.text, fontSize: 34, fontWeight: '800', textAlign: 'center' },
  match: { alignItems: 'center', gap: 4, marginTop: 8 },
  ring: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  ringSvg: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  ringValue: { color: colors.text, fontSize: 24, fontWeight: '800' },
  grid: { flexDirection: 'row', gap: space.gap },
  tile: { flex: 1 },
  tileValue: { color: colors.text, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  list: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 12 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.05)' },
  rank: {
    width: 22,
    textAlign: 'right',
    color: colors.faint,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  flex: { flex: 1, minWidth: 0 },
  strong: { color: colors.text, fontSize: 14, fontWeight: '700' },
  small: { color: colors.muted, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14, padding: 14 },
  outline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  dangerText: { color: colors.danger, fontSize: 14, fontWeight: '700' },
  confirm: {
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.4)',
    backgroundColor: 'rgba(239,68,68,0.1)',
    padding: 16,
  },
  buttons: { flexDirection: 'row', gap: 8 },
  dangerButton: {
    backgroundColor: '#ef4444',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  dangerButtonText: { color: '#fff', fontWeight: '700' },
  cancel: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 },
})
