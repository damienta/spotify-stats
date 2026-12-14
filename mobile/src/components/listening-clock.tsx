import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { listened, listenedOther } from '@/lib/format'
import { type TimeUnit, useSettings } from '@/lib/settings'
import type { ClockCell } from '@/lib/types'
import { colors } from '@/theme'

// The web app's listening clock (web/src/components/ListeningClock.tsx), for fingers: tap an
// hour to see its minutes instead of hovering.

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const PARTS = [
  { name: 'Night', from: 0, to: 6 },
  { name: 'Morning', from: 6, to: 12 },
  { name: 'Afternoon', from: 12, to: 18 },
  { name: 'Evening', from: 18, to: 24 },
]

const hour = (h: number) => `${String(h).padStart(2, '0')}:00`
const pct = (part: number, whole: number) => `${Math.round((100 * part) / Math.max(1, whole))}%`
const time = (m: number, unit: TimeUnit) => {
  const other = listenedOther(m, unit)
  return other ? `${listened(m, unit)} (${other})` : listened(m, unit)
}
const sum = (cells: ClockCell[]) => cells.reduce((s, c) => s + c.minutes, 0)
/** Square root so quiet hours still show next to busy ones. */
const shade = (m: number, max: number) => (m ? 0.15 + 0.85 * Math.sqrt(m / max) : 0.05)

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.hint} numberOfLines={1}>
        {hint}
      </Text>
    </View>
  )
}

/** When you listen: weekdays down, hours across, brighter green for more minutes. */
export function ListeningClock({ cells }: { cells: ClockCell[] }) {
  const unit = useSettings().time
  const [picked, setPicked] = useState<ClockCell | null>(null)
  const at = (weekday: number, h: number) =>
    cells.find((c) => c.weekday === weekday && c.hour === h) ?? { weekday, hour: h, minutes: 0 }
  const total = sum(cells)
  const max = Math.max(1, ...cells.map((c) => c.minutes))
  const peak = [...cells].filter((c) => c.minutes).sort((a, b) => b.minutes - a.minutes)[0]
  if (!peak) return <Text style={styles.hint}>No listening in this period yet.</Text>

  const byDay = DAYS.map((_, d) => sum(cells.filter((c) => c.weekday === d)))
  const topDay = byDay.indexOf(Math.max(...byDay))
  const parts = PARTS.map((p) => ({
    ...p,
    minutes: sum(cells.filter((c) => c.hour >= p.from && c.hour < p.to)),
  }))
  const topPart = parts.reduce((a, b) => (b.minutes > a.minutes ? b : a))
  const shown = picked ?? peak

  return (
    <View style={styles.wrap}>
      <View style={styles.tiles}>
        <Tile
          label="Busiest hour"
          value={`${DAYS[peak.weekday].slice(0, 3)} ${hour(peak.hour)}`}
          hint={listened(peak.minutes, unit)}
        />
        <Tile
          label="Biggest day"
          value={DAYS[topDay]}
          hint={`${pct(byDay[topDay], total)} of your listening`}
        />
        <Tile
          label="Mostly"
          value={topPart.name}
          hint={`${pct(topPart.minutes, total)} of your listening`}
        />
        <Tile
          label="Total"
          value={listened(total, unit)}
          hint={listenedOther(total, unit) ?? ' '}
        />
      </View>

      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`When you listen: most on ${DAYS[peak.weekday]}s around ${hour(peak.hour)}; ${DAYS[topDay]} is your biggest day.`}
        style={styles.grid}
      >
        {DAYS.map((day, weekday) => (
          <View key={day} style={styles.gridRow}>
            <Text style={[styles.day, shown.weekday === weekday && styles.dayOn]}>
              {day.slice(0, 3)}
            </Text>
            {Array.from({ length: 24 }, (_, h) => {
              const cell = at(weekday, h)
              const on = picked?.weekday === weekday && picked.hour === h
              return (
                <Pressable
                  key={h}
                  onPress={() => setPicked(on ? null : cell)}
                  hitSlop={2}
                  style={[styles.cell, { opacity: shade(cell.minutes, max) }, on && styles.cellOn]}
                />
              )
            })}
          </View>
        ))}
        <View style={styles.hours}>
          {[0, 6, 12, 18, 23].map((h) => (
            <Text key={h} style={styles.hint}>
              {String(h).padStart(2, '0')}
            </Text>
          ))}
        </View>
      </View>

      <View style={styles.detail}>
        <Text style={styles.hint}>
          {picked ? '' : 'Busiest · '}
          {DAYS[shown.weekday]} {hour(shown.hour)}–{hour((shown.hour + 1) % 24)}
        </Text>
        <Text style={styles.detailValue}>{time(shown.minutes, unit)}</Text>
      </View>

      <View style={styles.bar}>
        {parts.map((p, i) => (
          <View
            key={p.name}
            style={[styles.barPart, { flex: Math.max(p.minutes, 1), opacity: 0.35 + 0.2 * i }]}
          />
        ))}
      </View>
      <View style={styles.legend}>
        {parts.map((p, i) => (
          <View key={p.name} style={styles.legendItem}>
            <View style={[styles.dot, { opacity: 0.35 + 0.2 * i }]} />
            <Text style={styles.hint}>{p.name}</Text>
            <Text style={styles.legendPct}>{pct(p.minutes, total)}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tileLabel: { color: colors.faint, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  tileValue: { color: colors.text, fontSize: 15, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 12 },
  grid: { gap: 3 },
  gridRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  day: { width: 30, color: colors.faint, fontSize: 11 },
  dayOn: { color: colors.text, fontWeight: '700' },
  cell: { flex: 1, aspectRatio: 1, borderRadius: 2, backgroundColor: colors.accent },
  cellOn: { opacity: 1, borderWidth: 1.5, borderColor: colors.text, transform: [{ scale: 1.3 }] },
  hours: { flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 32 },
  detail: { alignItems: 'center', gap: 2 },
  detailValue: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  bar: { flexDirection: 'row', height: 8, gap: 2, borderRadius: 4, overflow: 'hidden' },
  barPart: { backgroundColor: colors.accent },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  legendPct: { color: colors.text, fontSize: 12, fontWeight: '700' },
})
