import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native'
import Animated, { ZoomIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { BattleError, Fighter } from '@/components/fighter'
import { GuessRounds, type Players } from '@/components/guess-rounds'
import { Problem, Skeleton } from '@/components/states'
import { ApiError } from '@/lib/api'
import { dayShown } from '@/lib/battles'
import { useBattle, useMe, useStartBattle } from '@/lib/queries'
import type { Battle, BattleRound, BattleScore } from '@/lib/types'
import { colors, space } from '@/theme'

// One battle: the guessing game until you've played it, then the ending. Like the web app's
// (web/src/screens/Battle.tsx).

const back = () => (router.canGoBack() ? router.back() : router.replace('/battles'))

function RoundRow({ round, players }: { round: BattleRound; players: Players }) {
  const { you, them, opponent } = players
  const youWon = round.winner === you
  const side = (label: string, s: BattleScore) =>
    `${label}: ${s.shown}${s.detail ? ` ${s.detail}` : ''}`
  return (
    <View style={styles.round}>
      <View style={styles.roundHead}>
        <Text style={[styles.strong, styles.flex]}>{round.title}</Text>
        <Text style={[styles.strong, youWon ? styles.green : styles.muted]}>
          {youWon ? 'You' : opponent.display_name}
        </Text>
      </View>
      <Text style={styles.small}>{side('You', round[you])}</Text>
      <Text style={styles.small}>{side(opponent.display_name, round[them])}</Text>
      <Text style={styles.body}>“{round.roast}”</Text>
    </View>
  )
}

/** Who won, going by guesses, in a big line and a small one. */
function headline(battle: Battle, them: string): [string, string] {
  const { outcome, target, you_guessed: mine, they_guessed: theirs } = battle
  if (target !== null) {
    return [outcome === 'won' ? `You beat ${them}` : `${them} wins`, `You needed ${target}`]
  }
  if (outcome === 'waiting') return [`Waiting for ${them}`, 'they haven’t played yet']
  const small = `${them} got ${theirs}`
  if (outcome === 'drawn') return ['A draw', `${small} too`]
  return [(mine ?? 0) > (theirs ?? 0) ? 'You win' : `${them} wins`, small]
}

/** Verdict first: who guessed best, whose listening won, an award each, the roast, every round. */
function Ending({ battle, players }: { battle: Battle; players: Players }) {
  const { you, them, me, opponent } = players
  const { score, rounds } = battle
  const [big, small] = headline(battle, opponent.display_name)
  const [open, setOpen] = useState(false)
  const start = useStartBattle()
  const rematch = () =>
    start.mutate(
      { friendId: opponent.user_id, rounds: rounds.length <= 5 ? 5 : rounds.length <= 10 ? 10 : 15 },
      // Replaces this battle, so Back still goes to the list.
      { onSuccess: (b) => router.replace({ pathname: '/battles/[id]', params: { id: b.id } }) },
    )
  return (
    <View style={styles.ending}>
      <View style={styles.centre}>
        <Text style={[styles.big, battle.outcome === 'won' && styles.green]} accessibilityRole="header">
          {big}
        </Text>
        <Animated.View entering={ZoomIn.springify().damping(14).stiffness(260)}>
          <Text style={styles.score}>
            {battle.you_guessed}
            <Text style={styles.scoreOf}> of {battle.points}</Text>
          </Text>
        </Animated.View>
        <Text style={styles.small}>points for guessing right · {small}</Text>
      </View>
      <Card style={styles.centre}>
        <Text style={styles.small}>Whose listening won?</Text>
        <Text style={styles.listening}>
          You {score[you]} – {score[them]} {opponent.display_name}
        </Text>
        {battle.taste_match !== null && (
          <Text style={styles.small}>Taste match {battle.taste_match}%</Text>
        )}
      </Card>
      <View style={styles.awards}>
        {(
          [
            [you, me, 'You'],
            [them, opponent, opponent.display_name],
          ] as const
        ).map(([side, who, label]) => (
          <Card key={side} style={styles.award}>
            <Fighter who={who} size={40} />
            <Text style={styles.small} numberOfLines={1}>
              {label}
            </Text>
            <Text style={[styles.strong, styles.middle]}>{battle.awards[side].title}</Text>
            <Text style={[styles.small, styles.middle]}>{battle.awards[side].because}</Text>
          </Card>
        ))}
      </View>
      <Card style={styles.gap}>
        <Text style={styles.small}>Final verdict</Text>
        <Text style={styles.body}>“{battle.verdict}”</Text>
      </Card>
      <Card>
        <Pressable
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={styles.roundHead}
        >
          <Text style={styles.strong}>See all {rounds.length} rounds</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
        </Pressable>
        {open && rounds.map((r) => <RoundRow key={r.id} round={r} players={players} />)}
      </Card>
      <Button
        label={start.isPending ? 'Digging through your plays…' : 'Rematch'}
        icon="refresh"
        disabled={start.isPending}
        onPress={rematch}
      />
      {start.isError && <BattleError error={start.error} onRetry={rematch} />}
      <Text style={styles.tiny}>
        Plays from {dayShown(battle.from)} to {dayShown(battle.to)}, the days you both have.
        {opponent.is_bot && ' Average Joe is a bot and his listening is made up.'}
      </Text>
    </View>
  )
}

export default function BattlePage() {
  const insets = useSafeAreaInsets()
  const { id } = useLocalSearchParams<{ id: string }>()
  const battle = useBattle(id)
  const me = useMe()
  const scroller = useRef<ScrollViewInstance>(null)
  const b = battle.data
  const players: Players | undefined = b && {
    you: b.you,
    them: b.you === 'a' ? 'b' : 'a',
    me: { display_name: me.data?.display_name ?? 'You', is_bot: false },
    opponent: b.opponent,
  }
  return (
    <ScrollView
      ref={scroller}
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <Pressable onPress={back} accessibilityRole="button" hitSlop={10} style={styles.back}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
        <Text style={styles.backLabel}>Battles</Text>
      </Pressable>
      {battle.error instanceof ApiError && battle.error.status === 404 ? (
        <Text style={styles.tiny}>This battle isn’t here any more.</Text>
      ) : battle.isError ? (
        <Problem error={battle.error} onRetry={() => battle.refetch()} />
      ) : !b || !players ? (
        <Skeleton height={380} />
      ) : b.outcome === 'your_turn' ? (
        <GuessRounds
          key={b.id}
          battle={b}
          players={players}
          onRound={() => scroller.current?.scrollTo({ y: 0, animated: false })}
        />
      ) : (
        <Ending battle={b} players={players} />
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: 16 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  ending: { gap: 16 },
  centre: { alignItems: 'center', gap: 4 },
  gap: { gap: 4 },
  big: { color: colors.text, fontSize: 32, fontWeight: '800', textAlign: 'center' },
  green: { color: colors.accent },
  muted: { color: colors.muted },
  score: { color: colors.text, fontSize: 60, fontWeight: '800', fontVariant: ['tabular-nums'] },
  scoreOf: { color: colors.muted, fontSize: 24 },
  listening: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  awards: { flexDirection: 'row', gap: space.gap },
  award: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  middle: { textAlign: 'center' },
  flex: { flex: 1, minWidth: 0 },
  strong: { color: colors.text, fontSize: 15, fontWeight: '700' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  small: { color: colors.muted, fontSize: 13 },
  tiny: { color: colors.faint, fontSize: 12, textAlign: 'center' },
  round: {
    gap: 4,
    paddingTop: 12,
    marginTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  roundHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
})
