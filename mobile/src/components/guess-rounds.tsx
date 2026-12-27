import Ionicons from '@expo/vector-icons/Ionicons'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { LinearTransition, ZoomIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { keepGuesses, savedGuesses } from '@/lib/battles'
import { findFor, preloadPicture } from '@/lib/pictures'
import { useSaveGuesses } from '@/lib/queries'
import { updateSettings, useSettings } from '@/lib/settings'
import { blindGuess, blindTapped, pointsFor, pointsShown, twists } from '@/lib/twists'
import type { Battle, BattleExample, BattleRound, BattleScore, Opponent, Side } from '@/lib/types'
import { colors } from '@/theme'

import { Artwork } from './artwork'
import { Button } from './button'
import { Fighter } from './fighter'
import { Segmented } from './segmented'

// The guessing game, like the web app's (web/src/components/GuessRounds.tsx): each round pops
// up, you pick a side against the clock, then the answer.

export interface Players {
  you: Side
  them: Side
  me: Pick<Opponent, 'display_name' | 'is_bot'>
  opponent: Opponent
}

const GUESS_MS = 8000
const INTRO_MS = 1200
// A slow picture holds the clock back this long at most, then the round starts without it.
const PICTURES_MS = 4000

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const pop = () => ZoomIn.springify().damping(14).stiffness(260)

const exampleFind = (e: BattleExample) => findFor(e.kind, e, e.name)
const pictures = (round: BattleRound) => [...round.a.examples, ...round.b.examples].map(exampleFind)

function Pictures({ examples, hidden }: { examples: BattleExample[]; hidden?: boolean }) {
  return (
    <View style={styles.pictures}>
      {examples.map((e) => (
        <Artwork
          key={`${e.kind}${e.track_id}${e.name}`}
          name={hidden ? '?' : e.name}
          blur={hidden}
          size={examples.length === 1 ? 96 : 72}
          round={e.kind === 'artist'}
          find={exampleFind(e)}
        />
      ))}
    </View>
  )
}

/** Whose half it is. Long names shrink and wrap rather than being cut off. */
export function Name({ who, label, yours }: { who: Players['me']; label: string; yours: boolean }) {
  return (
    <View style={styles.who}>
      <Fighter who={who} size={36} rival={!yours} />
      <Text style={[styles.whoName, label.length > 16 && styles.whoLong]}>{label}</Text>
    </View>
  )
}

/** Half the screen: a button until you've guessed, then their real number. */
function Half({
  who,
  label,
  yours,
  top,
  score,
  shared,
  blind,
  answer,
  onGuess,
}: {
  who: Players['me']
  label: string
  yours: boolean
  top: boolean
  score: BattleScore
  /** Both sides are about the same thing, which is shown once between them. */
  shared: boolean
  /** Not guessed yet, and only the number is shown: whose is it? */
  blind: boolean
  /** After guessing: whether this side won, and whether you picked it. */
  answer: { won: boolean; picked: boolean } | null
  onGuess: () => void
}) {
  const insets = useSafeAreaInsets()
  const { examples } = score
  return (
    <Animated.View
      layout={LinearTransition.duration(400)}
      style={[
        styles.side,
        answer?.won && styles.winner,
        { backgroundColor: blind ? colors.surface : yours ? colors.you : colors.them },
      ]}
    >
      <Pressable
        onPress={onGuess}
        disabled={!!answer}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.half,
          top ? { paddingTop: insets.top + 12 } : { paddingBottom: insets.bottom + 12 },
          pressed && styles.pressed,
        ]}
      >
        {blind ? (
          <>
            <Text style={styles.number}>{score.shown}</Text>
            <Text style={styles.names}>Yours?</Text>
          </>
        ) : (
          <Name who={who} label={label} yours={yours} />
        )}
        {answer && (
          <Animated.View entering={pop()}>
            <Text style={[styles.number, !answer.won && styles.lost]}>{score.shown}</Text>
          </Animated.View>
        )}
        {!answer && !blind && !shared && examples.length > 0 && <Pictures examples={examples} />}
        {/* The loser's half is too small for more than the number. */}
        {!blind && !shared && examples.length > 0 && (!answer || (answer.won && examples.length === 1)) && (
          <Text style={styles.names} numberOfLines={2}>
            {examples.map((e) => e.name).join(', ')}
          </Text>
        )}
        {answer?.picked && <Text style={styles.picked}>Your guess</Text>}
      </Pressable>
    </Animated.View>
  )
}

/** A bar that empties over the time you have, then calls `onEnd`. */
function Clock({ onEnd }: { onEnd: () => void }) {
  const [left, setLeft] = useState(GUESS_MS)
  const end = useRef(onEnd)
  useEffect(() => {
    end.current = onEnd
  })
  useEffect(() => {
    const started = Date.now()
    const tick = setInterval(() => {
      const now = GUESS_MS - (Date.now() - started)
      setLeft(Math.max(now, 0))
      if (now <= 0) {
        clearInterval(tick)
        end.current()
      }
    }, 100)
    return () => clearInterval(tick)
  }, [])
  const urgent = left < 3000
  return (
    <View style={styles.clock} accessibilityRole="timer">
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${(left / GUESS_MS) * 100}%` },
            urgent && { backgroundColor: colors.orange },
          ]}
        />
      </View>
      <Text style={[styles.seconds, urgent && { color: colors.orange }]}>
        {Math.ceil(left / 1000)}
      </Text>
    </View>
  )
}

/** Who's playing, and Start. Its own screen so the first round's clock can't surprise anyone. */
function Intro({ battle, players, onStart }: { battle: Battle; players: Players; onStart: () => void }) {
  const { battleTimer } = useSettings()
  const { me, opponent } = players
  return (
    <>
      <View style={[styles.side, styles.half, { backgroundColor: colors.you }]}>
        <Fighter who={me} size={80} />
        <Text style={styles.title}>You</Text>
      </View>
      <View style={styles.strip}>
        <Text style={styles.goal} accessibilityRole="header">
          {battle.target !== null
            ? `${battle.target} of ${battle.points} points to win`
            : `${battle.length} rounds, most points wins`}
        </Text>
        <View style={styles.wide}>
          <Segmented<'on' | 'off'>
            value={battleTimer ? 'on' : 'off'}
            onChange={(v) => updateSettings({ battleTimer: v === 'on' })}
            options={[
              { value: 'on', label: `${GUESS_MS / 1000} seconds` },
              { value: 'off', label: 'No timer' },
            ]}
          />
        </View>
        <View style={styles.wide}>
          <Button label="Start" onPress={onStart} />
        </View>
      </View>
      <View style={[styles.side, styles.half, { backgroundColor: colors.them }]}>
        <Fighter who={opponent} size={80} rival />
        <Text style={styles.title}>{opponent.display_name}</Text>
        {opponent.is_bot && <Text style={styles.names}>Bot, made-up music</Text>}
      </View>
    </>
  )
}

/** The whole screen while you play. It scrolls only if big text needs more room than there is. */
function Stage({ onLeave, children }: { onLeave: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.stage} bounces={false}>
        {children}
      </ScrollView>
      <Pressable
        onPress={onLeave}
        accessibilityRole="button"
        accessibilityLabel="Leave battle"
        style={({ pressed }) => [styles.leave, { top: insets.top + 8 }, pressed && styles.pressed]}
      >
        <Ionicons name="close" size={22} color={colors.text} />
      </Pressable>
    </View>
  )
}

export function GuessRounds({
  battle,
  players,
  onLeave,
}: {
  battle: Battle
  players: Players
  onLeave: () => void
}) {
  const { you, them, me, opponent } = players
  const { rounds } = battle
  const client = useQueryClient()
  const { battleTimer } = useSettings()
  const save = useSaveGuesses(battle.id)
  const [guesses, setGuesses] = useState(() => savedGuesses(battle.id).slice(0, rounds.length))
  const [index, setIndex] = useState(guesses.length)
  const [phase, setPhase] = useState<'start' | 'intro' | 'guess' | 'answer'>('start')

  // Fetch every round's pictures in order while the first ones are being played.
  useEffect(() => {
    for (const round of rounds) for (const find of pictures(round)) void preloadPicture(client, find)
  }, [client, rounds])

  // "Round 3" pops up, and the clock waits for the pictures.
  useEffect(() => {
    if (phase !== 'intro') return
    let gone = false
    const ready = Promise.all(pictures(rounds[index]).map((find) => preloadPicture(client, find)))
    void Promise.all([wait(INTRO_MS), Promise.race([ready, wait(PICTURES_MS)])]).then(() => {
      if (!gone) setPhase('guess')
    })
    return () => {
      gone = true
    }
  }, [phase, index, rounds, client])

  const finish = () =>
    // Not mutate's own onSuccess: the ending has replaced this screen by then, so it never runs.
    void save.mutateAsync(guesses).then(
      () => keepGuesses(battle.id, null),
      () => undefined, // Shown below, from save.isError.
    )
  const failed = save.isError && (
    <Text style={styles.error} accessibilityRole="alert">
      That didn’t save. Try again.
    </Text>
  )

  const stage = (children: ReactNode) => <Stage onLeave={onLeave}>{children}</Stage>

  // Came back after the last round, before it was saved.
  if (index >= rounds.length) {
    return stage(
      <View style={styles.popUp}>
        <Text style={styles.title}>That’s every round played.</Text>
        <View style={styles.wide}>
          <Button
            label={save.isPending ? 'Saving…' : 'See the result'}
            disabled={save.isPending}
            onPress={finish}
          />
        </View>
        {failed}
      </View>,
    )
  }

  if (phase === 'start') {
    return stage(<Intro battle={battle} players={players} onStart={() => setPhase('intro')} />)
  }

  const round = rounds[index]
  const badges = twists(round).map((twist) => (
    <Text key={twist} style={styles.badge}>
      {twist}
    </Text>
  ))
  if (phase === 'intro') {
    return stage(
      <View style={styles.popUp} accessibilityLiveRegion="polite">
        <Animated.View key={index} entering={pop()}>
          <Text style={styles.roundNumber}>Round {index + 1}</Text>
        </Animated.View>
        <Animated.View entering={pop().delay(150)}>
          <Text style={styles.roundTitle}>{round.title}</Text>
        </Animated.View>
        {badges.length > 0 && (
          <Animated.View entering={pop().delay(350)} style={styles.badges}>
            {badges}
          </Animated.View>
        )}
      </View>,
    )
  }

  const points = pointsFor(rounds, guesses)
  const answered = phase === 'answer'
  const picked = answered ? guesses[index] : null
  const correct = answered && picked === round.winner
  const guess = (side: Side | null) => {
    if (answered) return
    const all = [...guesses, side]
    setGuesses(all)
    keepGuesses(battle.id, all)
    setPhase('answer')
  }
  const [one, two] = [round.a.examples, round.b.examples]
  const same = (x: string, y: string) => x.toLowerCase() === y.toLowerCase()
  const shared =
    one.length === 1 && two.length === 1 && same(one[0].name, two[0].name) && same(round.a.hint, round.b.hint)
  // Blind: you tap the number you think is yours, and the two come in the battle's own order.
  const blind = round.special === 'blind'
  const tapped = blind && picked ? blindTapped(round, you, picked) : picked
  const sides: Side[] = blind ? (round.flip ? ['b', 'a'] : ['a', 'b']) : [you, them]
  const last = index === rounds.length - 1

  const half = (side: Side, top: boolean) => (
    <Half
      key={side}
      who={side === you ? me : opponent}
      label={side === you ? 'You' : opponent.display_name}
      yours={side === you}
      top={top}
      score={round[side]}
      shared={shared}
      blind={blind && !answered}
      answer={answered ? { won: round.winner === side, picked: tapped === side } : null}
      onGuess={() => guess(blind ? blindGuess(round, you, side) : side)}
    />
  )

  return stage(
    <>
      {half(sides[0], true)}
      <Animated.View layout={LinearTransition.duration(400)} style={styles.strip}>
        <View style={styles.head}>
          <Text style={styles.progress}>
            {index + 1} of {rounds.length}
          </Text>
          {badges}
          {/* A new key each time the score goes up, so it pops. */}
          <Animated.View key={points} entering={points ? pop() : undefined}>
            <Text style={styles.points}>{pointsShown(points)}</Text>
          </Animated.View>
        </View>
        {shared && <Pictures examples={one} hidden={round.special === 'mystery' && !answered} />}
        {answered ? (
          <>
            <View style={styles.answer} accessibilityLiveRegion="polite">
              <Animated.View entering={pop()}>
                <Text style={[styles.verdict, correct && styles.green]}>
                  {correct ? `Right! +${round.points ?? 1}` : picked ? 'Wrong' : 'Time’s up'}
                </Text>
              </Animated.View>
              <Text style={styles.roast}>{round.roast}</Text>
            </View>
            <View style={styles.wide}>
              <Button
                label={save.isPending ? 'Saving…' : last ? 'See the result' : 'Next'}
                disabled={save.isPending}
                onPress={() => {
                  if (last) return finish()
                  setIndex(index + 1)
                  setPhase('intro')
                }}
              />
            </View>
            {failed}
          </>
        ) : (
          <>
            <Text style={styles.question} accessibilityRole="header">
              {round.question}
            </Text>
            {blind && <Text style={styles.small}>Tap your number</Text>}
            {battleTimer && <Clock key={index} onEnd={() => guess(null)} />}
          </>
        )}
      </Animated.View>
      {half(sides[1], false)}
    </>,
  )
}

// The battle's layout: two halves with a strip between them. The ending (app/battles/[id].tsx)
// uses it too.
export const split = StyleSheet.create({
  half: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 },
  strip: { alignItems: 'center', gap: 12, padding: 16, backgroundColor: colors.bg },
  names: { color: colors.onSide, fontSize: 14, textAlign: 'center' },
})

const styles = StyleSheet.create({
  ...split,
  half: { ...split.half, flexGrow: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  stage: { flexGrow: 1 },
  side: { flexGrow: 1 },
  winner: { flexGrow: 3 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.12)' },
  leave: {
    position: 'absolute',
    left: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  pictures: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  badges: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  badge: {
    color: colors.orange,
    backgroundColor: 'rgba(251,146,60,0.15)',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 4,
    fontSize: 14,
    fontWeight: '700',
  },
  // Keeps a long name in the top half clear of the X.
  who: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 48 },
  whoName: { color: colors.text, fontSize: 18, fontWeight: '700', flexShrink: 1 },
  whoLong: { fontSize: 14 },
  number: {
    color: colors.text,
    fontSize: 48,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  lost: { fontSize: 26 },
  picked: {
    color: colors.text,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 3,
    fontSize: 12,
    fontWeight: '600',
  },
  green: { color: colors.accent },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 24, alignSelf: 'stretch' },
  track: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  fill: { height: '100%', borderRadius: 5, backgroundColor: colors.accent },
  seconds: {
    width: 20,
    textAlign: 'right',
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  goal: { color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  wide: { alignSelf: 'stretch' },
  small: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  popUp: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  roundNumber: { color: colors.accent, fontSize: 60, fontWeight: '800' },
  roundTitle: { color: colors.text, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  head: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progress: { color: colors.muted, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  points: { color: colors.accent, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  question: { color: colors.text, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  answer: { alignItems: 'center', gap: 4 },
  verdict: { color: colors.orange, fontSize: 24, fontWeight: '800' },
  roast: { color: colors.text, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
})
