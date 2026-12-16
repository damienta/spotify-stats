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
import { Problem, Skeleton } from '@/components/states'
import { type GigRow, gigRows, sameCity, shortLabel, ticketState } from '@/lib/gigs'
import { openArtist, openUrl } from '@/lib/open'
import { useStat } from '@/lib/queries'
import { ANYWHERE, useSettings } from '@/lib/settings'
import type { Touring } from '@/lib/types'
import { colors, space } from '@/theme'

// The web app's Gigs tab (web/src/screens/Gigs.tsx) on a phone: every UK date for your top
// artists, soonest first, by month. Your home city first; change it in Settings.

type Where = 'city' | 'all'

function Chip({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  )
}

function Row({ row, now }: { row: GigRow; now: number }) {
  const { gig } = row
  const day = new Date(`${gig.date}T12:00:00`)
  const tickets = ticketState(gig, now)
  return (
    <View style={styles.row}>
      <View style={styles.date}>
        <Text style={styles.weekday}>
          {day.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()}
        </Text>
        <Text style={styles.dayNumber}>{day.getDate()}</Text>
      </View>
      <Pressable
        onPress={() => openArtist(row.artist)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.artist, pressed && styles.dim]}
      >
        <Artwork src={row.image} name={row.artist} size={44} round />
        <View style={styles.flex}>
          <Text style={styles.strong} numberOfLines={1}>
            {row.artist}
          </Text>
          <Text style={styles.small} numberOfLines={1}>
            {[gig.venue, gig.city].filter(Boolean).join(', ')}
          </Text>
          <Text style={styles.faint}>Your #{row.rank} artist</Text>
        </View>
      </Pressable>
      <View style={styles.ticketColumn}>
        <Pressable
          onPress={openUrl(gig.url)}
          accessibilityRole="link"
          accessibilityLabel={`${tickets.label} for ${row.artist} on Ticketmaster`}
          style={({ pressed }) => [
            styles.ticket,
            tickets.buyable && styles.ticketOn,
            pressed && styles.dim,
          ]}
        >
          <Ionicons
            name={tickets.buyable ? 'ticket-outline' : 'time-outline'}
            size={14}
            color={tickets.buyable ? '#000' : colors.text}
          />
          <Text style={[styles.ticketText, tickets.buyable && styles.ticketTextOn]} numberOfLines={1}>
            {tickets.buyable ? 'Tickets' : shortLabel(tickets.label)}
          </Text>
        </Pressable>
        {tickets.note && <Text style={styles.note}>{tickets.note.replace(/,.*/, '')}</Text>}
      </View>
    </View>
  )
}

export default function Gigs() {
  // Tapping this tab again while you're on it scrolls back to the top.
  const scroller = useRef<ScrollViewInstance>(null)
  useScrollToTop(scroller)
  const insets = useSafeAreaInsets()
  const client = useQueryClient()
  const touring = useStat<Touring[]>('concerts')
  const { city } = useSettings()
  const hasCity = city !== ANYWHERE
  const [where, setWhere] = useState<Where>('city')
  const [onSale, setOnSale] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  // Read when the tab opens, so ticket states don't change while you scroll.
  const [now] = useState(() => Date.now())
  const inCity = hasCity && where === 'city'

  const rows = gigRows(touring.data ?? []).filter(
    (r) => (!inCity || sameCity(r.gig, city)) && (!onSale || ticketState(r.gig, now).buyable),
  )
  const months = new Map<string, GigRow[]>()
  for (const row of rows) {
    const month = new Date(`${row.gig.date}T12:00:00`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    })
    months.set(month, [...(months.get(month) ?? []), row])
  }

  const refresh = async () => {
    setRefreshing(true)
    await client.refetchQueries({ queryKey: ['stat'], type: 'active' })
    setRefreshing(false)
  }

  return (
    <ScrollView
      ref={scroller}
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.muted} />
      }
    >
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Your gigs
        </Text>
        <Text style={styles.small}>
          UK dates for your top artists, from Ticketmaster. Checked every day.
        </Text>
      </View>

      <View style={styles.chips}>
        {hasCity && <Chip on={inCity} onPress={() => setWhere('city')} label={city} />}
        <Chip on={!inCity} onPress={() => setWhere('all')} label="All UK" />
        <Chip on={onSale} onPress={() => setOnSale(!onSale)} label="On sale now" />
      </View>

      {touring.isError ? (
        <Problem error={touring.error} onRetry={() => touring.refetch()} />
      ) : !touring.data ? (
        <View style={styles.list}>
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} height={76} />
          ))}
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.small}>
            {inCity
              ? `None of your top artists have ${city} dates${onSale ? ' on sale' : ' announced'}. Try All UK, or change your home city in Settings.`
              : `None of your top artists have UK dates${onSale ? ' on sale' : ' announced'} right now. We check every day.`}
          </Text>
        </View>
      ) : (
        [...months].map(([month, list]) => (
          <View key={month} style={styles.list}>
            <Text style={styles.month} accessibilityRole="header">
              {month}
            </Text>
            {list.map((row) => (
              <Row key={row.gig.url + row.gig.date + row.artist} row={row} now={now} />
            ))}
          </View>
        ))
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: 20, paddingBottom: 48 },
  header: { gap: 4 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  chipTextOn: { color: '#000' },
  list: { gap: 8 },
  month: { color: colors.faint, fontSize: 13, fontWeight: '700', paddingHorizontal: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  date: { width: 36, alignItems: 'center' },
  weekday: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  dayNumber: { color: colors.text, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  artist: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  strong: { color: colors.text, fontSize: 15, fontWeight: '700' },
  small: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  faint: { color: colors.faint, fontSize: 12 },
  ticketColumn: { alignItems: 'flex-end', gap: 3, maxWidth: 140 },
  ticket: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ticketOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  ticketText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  ticketTextOn: { color: '#000' },
  note: { color: colors.faint, fontSize: 10, textAlign: 'right' },
  empty: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dim: { opacity: 0.7 },
})
