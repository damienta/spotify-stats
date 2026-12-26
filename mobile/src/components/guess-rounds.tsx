import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { ZoomIn } from 'react-native-reanimated'

import { keepGuesses, savedGuesses } from '@/lib/battles'
import { findFor, preloadPicture } from '@/lib/pictures'
import { useSaveGuesses } from '@/lib/queries'
import { updateSettings, useSettings } from '@/lib/settings'
import type { Battle, BattleExample, BattleRound, BattleScore, Opponent, Side } from '@/lib/types'
import { colors, radius, space } from '@/theme'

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

function Pictures({ examples, big }: { examples: BattleExample[]; big?: boolean }) {
  const size = big ? 128 : examples.length === 1 ? 88 : 40
  return (
    <View style={styles.pictures}>
      {examples.map((e) => (
        <Artwork
          key={`${e.kind}${e.track_id}${e.name}`}
          name={e.name}
          size={size}
          round={e.kind === 'artist'}
          find={exampleFind(e)}
        />
      ))}
    </View>
  )
}

/** One side of the face-off: a button until you've guessed, then their real number. */
function Half({
  who,
  label,
  score,
  shared,
  answer,
  onGuess,
}: {
  who: Players['me']
  label: string
  score: BattleScore
  /** Both sides are about the same thing, which is shown once above them. */
  shared: boolean
  /** After guessing: whether this side won, and whether you picked it. */
  answer: { won: boolean; picked: boolean } | null
  onGuess: () => void
}) {
  return (
    <Pressable
      onPress={onGuess}
      disabled={!!answer}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.half,
        !answer && styles.halfOpen,
        pressed && styles.halfPressed,
        answer?.won && styles.halfWon,
        answer?.picked && !answer.won && styles.halfWrong,
      ]}
    >
      <View style={styles.who}>
        <Fighter who={who} size={30} />
        <Text style={styles.whoName} numberOfLines={1}>
          {label}
        </Text>
      </View>
      {!shared && score.examples.length > 0 && <Pictures examples={score.examples} />}
      {!shared && (
        <View>
          {/* One example is already named by its hint. */}
          {score.examples.length > 1 && (
            <Text style={styles.names}>{score.examples.map((e) => e.name).join(', ')}</Text>
          )}
          <Text style={styles.hint}>{score.hint}</Text>
        </View>
      )}
      <View style={styles.push} />
      {answer ? (
        <>
          <Animated.View entering={pop()}>
            <Text style={[styles.number, answer.won && styles.green]} adjustsFontSizeToFit numberOfLines={2}>
              {score.shown}
            </Text>
          </Animated.View>
          <Text style={styles.hint}>{score.detail}</Text>
          {/* Takes up its line on both sides, so the two numbers stay level. */}
          <Text style={[styles.names, !answer.picked && styles.invisible]} aria-hidden={!answer.picked}>
            Your guess
          </Text>
        </>
      ) : (
        <Text style={styles.unknown} aria-hidden>
          ?
        </Text>
      )}
    </Pressable>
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

/** The rules, and Start. Its own screen so the first round's clock can't surprise anyone. */
function Intro({ battle, players, onStart }: { battle: Battle; players: Players; onStart: () => void }) {
  const { battleTimer } = useSettings()
  const { me, opponent } = players
  const rules = battle.target !== null
    ? `Get ${battle.target} right to beat him.`
    : `${opponent.display_name} gets the same rounds, and most right wins.`
  return (
    <View style={styles.intro}>
      <View style={styles.versus}>
        <Fighter who={me} size={64} />
        <Text style={styles.v}>v</Text>
        <Fighter who={opponent} size={64} />
      </View>
      <Text style={styles.title} accessibilityRole="header">
        You v {opponent.display_name}
      </Text>
      <Text style={styles.rules}>
        {battle.length} rounds about your real listening
        {opponent.is_bot ? ' and his made-up listening' : ''}. Tap who you think wins each one.{' '}
        {rules}
      </Text>
      <View style={styles.wide}>
        <Text style={styles.small}>Time to guess</Text>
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
  )
}

export function GuessRounds({
  battle,
  players,
  onRound,
}: {
  battle: Battle
  players: Players
  /** A new round, or the end: the page scrolls back to the top. */
  onRound: () => void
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
      () => {
        keepGuesses(battle.id, null)
        onRound()
      },
      () => undefined, // Shown below, from save.isError.
    )
  const failed = save.isError && (
    <Text style={styles.error} accessibilityRole="alert">
      That didn’t save. Try again.
    </Text>
  )

  // Came back after the last round, before it was saved.
  if (index >= rounds.length) {
    return (
      <View style={styles.intro}>
        <Text style={styles.title}>That’s every round played.</Text>
        <View style={styles.wide}>
          <Button
            label={save.isPending ? 'Saving…' : 'See the result'}
            disabled={save.isPending}
            onPress={finish}
          />
        </View>
        {failed}
      </View>
    )
  }

  if (phase === 'start') {
    return <Intro battle={battle} players={players} onStart={() => setPhase('intro')} />
  }

  const round = rounds[index]
  if (phase === 'intro') {
    return (
      <View style={styles.popUp} accessibilityLiveRegion="polite">
        <Animated.View key={index} entering={pop()}>
          <Text style={styles.roundNumber}>Round {index + 1}</Text>
        </Animated.View>
        <Animated.View entering={pop().delay(150)}>
          <Text style={styles.roundTitle}>{round.title}</Text>
        </Animated.View>
      </View>
    )
  }

  const right = guesses.filter((g, i) => g === rounds[i].winner).length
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
  const shared =
    one.length === 1 && two.length === 1 && one[0].name === two[0].name && round.a.hint === round.b.hint
  const last = index === rounds.length - 1
  const half = (side: Side) => ({
    score: round[side],
    shared,
    answer: answered ? { won: round.winner === side, picked: picked === side } : null,
    onGuess: () => guess(side),
  })

  return (
    <View style={styles.game}>
      <View style={styles.head}>
        <Text style={styles.progress} numberOfLines={1}>
          Round {index + 1} of {rounds.length} · {round.title}
        </Text>
        {/* A new key each time the score goes up, so it pops. */}
        <Animated.View key={right} entering={right ? pop() : undefined} style={styles.pill}>
          <Text style={styles.pillText}>{right} right</Text>
        </Animated.View>
      </View>
      {answered || !battleTimer ? (
        <View style={styles.noClock} />
      ) : (
        <Clock key={index} onEnd={() => guess(null)} />
      )}
      <Text style={styles.question} accessibilityRole="header">
        {round.question}
      </Text>
      {shared && <Pictures examples={one} big />}
      <View style={styles.halves}>
        <Half who={me} label="You" {...half(you)} />
        <Half who={opponent} label={opponent.display_name} {...half(them)} />
      </View>
      <View style={styles.answer} accessibilityLiveRegion="polite">
        {answered ? (
          <>
            <Animated.View entering={pop()}>
              <Text style={[styles.verdict, correct && styles.green]}>
                {correct ? 'Right! +1' : picked ? 'Wrong' : 'Time’s up'}
              </Text>
            </Animated.View>
            <Text style={styles.roast}>“{round.roast}”</Text>
          </>
        ) : (
          <Text style={styles.small}>Tap who you think it is</Text>
        )}
      </View>
      {answered && (
        <Button
          label={save.isPending ? 'Saving…' : last ? 'See the result' : 'Next round'}
          disabled={save.isPending}
          onPress={() => {
            if (last) return finish()
            setIndex(index + 1)
            setPhase('intro')
            onRound()
          }}
        />
      )}
      {failed}
    </View>
  )
}

const styles = StyleSheet.create({
  pictures: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  half: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: radius.card,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.card,
  },
  halfOpen: { borderColor: 'rgba(255,255,255,0.15)' },
  halfPressed: { transform: [{ scale: 0.96 }], backgroundColor: 'rgba(255,255,255,0.12)' },
  halfWon: { borderColor: colors.accent, backgroundColor: 'rgba(29,185,84,0.1)' },
  halfWrong: { borderColor: colors.danger },
  who: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  whoName: { color: colors.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  names: { color: colors.text, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  hint: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  push: { flex: 1 },
  number: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  green: { color: colors.accent },
  invisible: { opacity: 0 },
  unknown: { color: 'rgba(255,255,255,0.3)', fontSize: 36, fontWeight: '800' },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 24 },
  noClock: { height: 24 },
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
  intro: { alignItems: 'center', gap: 20, paddingTop: 24 },
  versus: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  v: { color: colors.muted, fontSize: 24, fontWeight: '800' },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', textAlign: 'center' },
  rules: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  wide: { alignSelf: 'stretch', gap: 8 },
  small: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  popUp: { minHeight: 420, alignItems: 'center', justifyContent: 'center', gap: 8 },
  roundNumber: { color: colors.accent, fontSize: 60, fontWeight: '800' },
  roundTitle: { color: colors.text, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  game: { gap: 16 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  progress: { flex: 1, color: colors.muted, fontSize: 14, fontWeight: '600' },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
    backgroundColor: 'rgba(29,185,84,0.15)',
  },
  pillText: { color: colors.accent, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  question: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  halves: { flexDirection: 'row', gap: space.gap },
  answer: { minHeight: 90, alignItems: 'center', gap: 4 },
  verdict: { color: colors.orange, fontSize: 28, fontWeight: '800' },
  roast: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
})
