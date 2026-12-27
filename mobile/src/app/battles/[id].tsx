import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useLocalSearchParams } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { ZoomIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { BattleError } from '@/components/fighter'
import { GuessRounds, Name, type Players, split } from '@/components/guess-rounds'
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
        <Text style={[styles.strong, styles.winner, youWon ? styles.green : styles.muted]}>
          {youWon ? 'You' : opponent.display_name}
        </Text>
      </View>
      <Text style={styles.small}>{side('You', round[you])}</Text>
      <Text style={styles.small}>{side(opponent.display_name, round[them])}</Text>
      <Text style={styles.body}>{round.roast}</Text>
    </View>
  )
}

/** Who won, going by guesses. */
function headline(battle: Battle, them: string) {
  const { outcome, target, you_guessed: mine, they_guessed: theirs } = battle
  if (outcome === 'waiting') return `Waiting for ${them}`
  if (outcome === 'drawn') return 'A draw'
  const won = target !== null ? outcome === 'won' : (mine ?? 0) > (theirs ?? 0)
  return won ? 'You win' : `${them} wins`
}

const Points = ({ n, label }: { n: number | null; label: string }) => (
  <View>
    <Animated.View entering={ZoomIn.springify().damping(14).stiffness(260)}>
      <Text style={styles.score}>{n}</Text>
    </Animated.View>
    <Text style={split.names}>{label}</Text>
  </View>
)

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <View style={styles.fact}>
    <Text style={styles.small}>{name}</Text>
    <Text style={styles.body}>{children}</Text>
  </View>
)

/** Points and an award each; whose listening won, the roast and every round are a tap away. */
function Ending({ battle, players }: { battle: Battle; players: Players }) {
  const { you, them, me, opponent } = players
  const { score, rounds, awards, you_guessed: mine, they_guessed: theirs, target } = battle
  // Average Joe doesn't guess, so his half shows what you had to get.
  const rival = target ?? theirs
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
      <View style={styles.split}>
        <View style={[split.half, styles.half, { backgroundColor: colors.you }]}>
          <Name who={me} label="You" yours />
          <Points n={mine} label={mine === 1 ? 'point' : 'points'} />
          <Text style={styles.award}>{awards[you].title}</Text>
        </View>
        <View style={split.strip}>
          <Text style={styles.big} accessibilityRole="header">
            {headline(battle, opponent.display_name)}
          </Text>
          <View style={styles.wide}>
            <Button
              label={start.isPending ? 'One moment…' : 'Rematch'}
              icon="refresh"
              disabled={start.isPending}
              onPress={rematch}
            />
          </View>
          {start.isError && <BattleError error={start.error} onRetry={rematch} />}
        </View>
        <View style={[split.half, styles.half, { backgroundColor: colors.them }]}>
          <Name who={opponent} label={opponent.display_name} yours={false} />
          {rival === null ? (
            <Text style={styles.body}>Hasn’t played yet</Text>
          ) : (
            <Points
              n={rival}
              label={target !== null ? 'needed to win' : rival === 1 ? 'point' : 'points'}
            />
          )}
          <Text style={styles.award}>{awards[them].title}</Text>
        </View>
      </View>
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
        {open && (
          <>
            <Fact name="Whose listening won?">
              You {score[you]} – {score[them]} {opponent.display_name}
            </Fact>
            {battle.taste_match !== null && <Fact name="Taste match">{battle.taste_match}%</Fact>}
            <Fact name={`You: ${awards[you].title}`}>{awards[you].because}</Fact>
            <Fact name={`${opponent.display_name}: ${awards[them].title}`}>{awards[them].because}</Fact>
            <Fact name="Final verdict">{battle.verdict}</Fact>
            {rounds.map((r) => (
              <RoundRow key={r.id} round={r} players={players} />
            ))}
          </>
        )}
      </Card>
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
  const b = battle.data
  const players: Players | undefined = b && {
    you: b.you,
    them: b.you === 'a' ? 'b' : 'a',
    me: { display_name: me.data?.display_name ?? 'You', is_bot: false },
    opponent: b.opponent,
  }
  if (b && players && b.outcome === 'your_turn') {
    return <GuessRounds key={b.id} battle={b} players={players} onLeave={back} />
  }
  return (
    <ScrollView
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
  split: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  half: { paddingVertical: 20 },
  wide: { alignSelf: 'stretch' },
  big: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  green: { color: colors.accent },
  muted: { color: colors.muted },
  score: {
    color: colors.text,
    fontSize: 60,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  award: { color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  fact: { gap: 2, marginTop: 12 },
  winner: { flexShrink: 1, textAlign: 'right' },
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
