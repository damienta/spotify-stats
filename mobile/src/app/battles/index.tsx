import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button } from '@/components/button'
import { Card, Section } from '@/components/card'
import { BattleError, Fighter } from '@/components/fighter'
import { Segmented } from '@/components/segmented'
import { Problem, Skeleton } from '@/components/states'
import { battleDate, openBattle } from '@/lib/battles'
import { useBattles, useFriends, useMe, useStartBattle } from '@/lib/queries'
import { useRefresh } from '@/lib/refresh'
import type { BattleLength, BattleResult, Battles as BattlesData, Opponent } from '@/lib/types'
import { colors, space } from '@/theme'

// Pick who and how many rounds, start a battle, or look back at old ones. Like the web app's
// (web/src/screens/Battles.tsx).

const JOE: Opponent = { user_id: null, display_name: 'Average Joe', is_bot: true }

const back = () => (router.canGoBack() ? router.back() : router.replace('/friends'))

function recordLine(who: Opponent, records: BattlesData['records'] | undefined) {
  const r = records?.find((x) => x.user_id === who.user_id)
  if (!r) return who.is_bot ? '' : 'No battles yet'
  return `You ${r.won} – ${r.lost} ${who.display_name}${r.drawn ? `, ${r.drawn} drawn` : ''}`
}

function OpponentItem({
  who,
  record,
  picked,
  onPick,
}: {
  who: Opponent
  record: string
  picked: boolean
  onPick: () => void
}) {
  return (
    <Pressable
      onPress={onPick}
      accessibilityRole="button"
      accessibilityState={{ selected: picked }}
      style={[styles.opponent, picked && styles.picked]}
    >
      <Fighter who={who} size={40} />
      <View style={styles.flex}>
        <Text style={styles.strong} numberOfLines={1}>
          {who.display_name}
        </Text>
        <Text style={styles.small}>
          {[who.is_bot && 'Bot · made-up listener', record].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {picked && <Ionicons name="checkmark" size={20} color={colors.accent} />}
    </Pressable>
  )
}

function PastItem({ battle }: { battle: BattleResult }) {
  const { opponent, outcome, you_guessed: mine, they_guessed: theirs, length } = battle
  const score = opponent.is_bot ? `${mine} of ${length}` : `${mine} – ${theirs}`
  const result = {
    your_turn: 'Your turn',
    waiting: 'Waiting',
    won: `Won ${score}`,
    lost: `Lost ${score}`,
    drawn: `Draw ${score}`,
  }[outcome]
  const turn = outcome === 'your_turn'
  return (
    <Pressable
      onPress={() => openBattle(battle.id)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Fighter who={opponent} size={40} />
      <View style={styles.flex}>
        <Text style={styles.strong} numberOfLines={1}>
          {opponent.display_name}
        </Text>
        <Text style={styles.small}>{battleDate(battle.id)}</Text>
      </View>
      <View style={turn && styles.turn}>
        <Text
          style={[
            styles.result,
            outcome === 'won' && styles.green,
            outcome === 'waiting' && styles.waiting,
            turn && styles.black,
          ]}
        >
          {result}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.faint} />
    </Pressable>
  )
}

export default function Battles() {
  const insets = useSafeAreaInsets()
  const { refreshing, refresh } = useRefresh()
  const { with: opponent } = useLocalSearchParams<{ with?: string }>()
  const me = useMe()
  const friends = useFriends()
  const past = useBattles()
  const start = useStartBattle()
  const [picked, setPicked] = useState<string | null>(opponent ?? null)
  const [length, setLength] = useState<BattleLength>(10)

  const sharing = me.data?.share_with_friends ?? true
  const people: Opponent[] = [
    ...(sharing ? (friends.data ?? []) : [])
      .filter((f) => f.sharing)
      .map((f) => ({ user_id: f.user_id, display_name: f.display_name, is_bot: false })),
    JOE,
  ]
  // The friend picked may have gone (removed, or stopped sharing).
  const chosen = people.find((p) => p.user_id === picked) ?? JOE
  const loading = friends.isPending || me.isPending
  const begin = () =>
    start.mutate(
      { friendId: chosen.user_id, rounds: length },
      { onSuccess: (b) => openBattle(b.id) },
    )

  return (
    <ScrollView
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />
      }
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <Pressable onPress={back} accessibilityRole="button" hitSlop={10} style={styles.back}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
        <Text style={styles.backLabel}>Friends</Text>
      </Pressable>
      <View style={styles.gap}>
        <Text style={styles.title} accessibilityRole="header">
          Battles
        </Text>
        <Text style={styles.small}>
          Guess whose listening wins each round. Real numbers, unkind comments.
        </Text>
      </View>

      <Section title="New battle">
        <Card style={styles.form}>
          <Text style={styles.small}>Who are you up against?</Text>
          {friends.isError ? (
            <Problem error={friends.error} onRetry={() => friends.refetch()} />
          ) : loading ? (
            <Skeleton height={130} />
          ) : (
            people.map((p) => (
              <OpponentItem
                key={p.user_id ?? 'bot'}
                who={p}
                record={recordLine(p, past.data?.records)}
                picked={p === chosen}
                onPick={() => setPicked(p.user_id)}
              />
            ))
          )}
          {!sharing && (
            <Text style={styles.tiny}>
              Sharing is off in Settings, so you can only battle Average Joe.
            </Text>
          )}
          <Text style={styles.small}>How many rounds?</Text>
          <Segmented<'5' | '10' | '15'>
            value={`${length}`}
            onChange={(v) => setLength(Number(v) as BattleLength)}
            options={[
              { value: '5', label: '5' },
              { value: '10', label: '10' },
              { value: '15', label: '15' },
            ]}
          />
          <Button
            label={start.isPending ? 'Digging through your plays…' : 'Start battle'}
            icon="flash"
            disabled={start.isPending || loading}
            onPress={begin}
          />
          {start.isError && <BattleError error={start.error} onRetry={begin} />}
        </Card>
      </Section>

      <Section title="Past battles">
        <Card style={styles.list}>
          {past.isError ? (
            <Problem error={past.error} onRetry={() => past.refetch()} />
          ) : !past.data ? (
            <Skeleton height={150} />
          ) : past.data.battles.length === 0 ? (
            <Text style={styles.empty}>None yet. Average Joe is free whenever you are.</Text>
          ) : (
            past.data.battles.map((b) => <PastItem key={b.id} battle={b} />)
          )}
        </Card>
      </Section>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: space.section },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  gap: { gap: 4 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800' },
  form: { gap: 12, padding: 18 },
  opponent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  picked: { borderColor: colors.accent, backgroundColor: 'rgba(29,185,84,0.1)' },
  list: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 12 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.05)' },
  flex: { flex: 1, minWidth: 0 },
  strong: { color: colors.text, fontSize: 15, fontWeight: '700' },
  small: { color: colors.muted, fontSize: 13 },
  tiny: { color: colors.faint, fontSize: 12 },
  result: { color: colors.text, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  green: { color: colors.accent },
  waiting: { color: colors.muted },
  turn: { borderRadius: 999, backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 5 },
  black: { color: '#000' },
  empty: { color: colors.muted, fontSize: 14, padding: 14, textAlign: 'center' },
})
