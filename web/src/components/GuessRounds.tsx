import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'

import { keepGuesses, savedGuesses } from '@/lib/guesses'
import { findFor, preloadPicture } from '@/lib/pictures'
import { useSaveGuesses } from '@/lib/queries'
import { updateSettings, useSettings } from '@/lib/settings'
import type { Battle, BattleExample, BattleRound, BattleScore, Opponent, Side } from '@/lib/types'
import { cn } from '@/lib/utils'

import { Artwork } from './Artwork'
import { Fighter } from './Fighter'
import { Segmented } from './Segmented'
import { Button } from './ui/button'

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
const popIn = { initial: { scale: 0.4, opacity: 0 }, animate: { scale: 1, opacity: 1 } }
const popSpring = { type: 'spring', stiffness: 420, damping: 16 } as const

const exampleFind = (e: BattleExample) => findFor(e.kind, e, e.name)
const pictures = (round: BattleRound) => [...round.a.examples, ...round.b.examples].map(exampleFind)

function Pictures({ examples, big }: { examples: BattleExample[]; big?: boolean }) {
  const one = examples.length === 1
  return (
    <div className="flex max-w-full justify-center gap-1.5">
      {examples.map((e) => (
        <Artwork
          key={`${e.kind}${e.track_id}${e.name}`}
          name={e.name}
          round={e.kind === 'artist'}
          find={exampleFind(e)}
          className={cn(
            'min-w-0',
            big ? 'size-32 text-3xl' : one ? 'size-24 text-xl sm:size-32' : 'size-11 text-xs sm:size-20 sm:text-base',
          )}
        />
      ))}
    </div>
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
    <button
      type="button"
      onClick={onGuess}
      disabled={!!answer}
      className={cn(
        'glass flex min-w-0 flex-col items-center gap-2 rounded-2xl p-3 text-center transition-[scale,background-color] sm:p-5',
        !answer && 'cursor-pointer ring-1 ring-white/15 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-accent active:scale-95',
        answer?.won && 'bg-accent/10 ring-2 ring-accent',
        answer?.picked && !answer.won && 'ring-2 ring-red-400',
      )}
    >
      <span className="flex max-w-full items-center gap-2">
        <Fighter who={who} className="size-8 text-[10px]" />
        <span className="truncate font-bold">{label}</span>
      </span>
      {!shared && score.examples.length > 0 && <Pictures examples={score.examples} />}
      {!shared && (
        <span className="max-w-full text-xs break-words">
          {/* One example is already named by its hint. */}
          {score.examples.length > 1 && (
            <span className="block font-semibold">{score.examples.map((e) => e.name).join(', ')}</span>
          )}
          <span className="text-muted">{score.hint}</span>
        </span>
      )}
      {answer ? (
        <>
          <motion.span
            {...popIn}
            transition={popSpring}
            className={cn('mt-auto text-3xl font-extrabold break-words tabular sm:text-4xl', answer.won && 'text-accent')}
          >
            {score.shown}
          </motion.span>
          <span className="max-w-full text-xs break-words text-muted">{score.detail}</span>
          {/* Takes up its line on both sides, so the two numbers stay level. */}
          <span className={cn('text-xs font-semibold', !answer.picked && 'invisible')}>Your guess</span>
        </>
      ) : (
        <span aria-hidden="true" className="mt-auto text-4xl font-extrabold text-white/30">
          ?
        </span>
      )}
    </button>
  )
}

/** A bar that empties over the time you have, then calls `onEnd`. */
function Clock({ onEnd }: { onEnd: () => void }) {
  const [left, setLeft] = useState(GUESS_MS)
  const end = useRef(onEnd)
  end.current = onEnd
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
    <div role="timer" className="flex items-center gap-3">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn('h-full rounded-full transition-[width] duration-100 ease-linear', urgent ? 'bg-orange-400' : 'bg-accent')}
          style={{ width: `${(left / GUESS_MS) * 100}%` }}
        />
      </div>
      <span className={cn('w-5 text-right font-extrabold tabular', urgent && 'text-orange-300')}>
        {Math.ceil(left / 1000)}
      </span>
    </div>
  )
}

/** The rules, and Start. Its own screen so the first round's clock can't surprise anyone. */
function Intro({ battle, players, onStart }: { battle: Battle; players: Players; onStart: () => void }) {
  const { battleTimer } = useSettings()
  const { me, opponent } = players
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-6 pt-20 text-center md:pt-6">
      <div className="flex items-center gap-4">
        <Fighter who={me} className="size-16 text-lg" />
        <span className="text-2xl font-extrabold text-muted">v</span>
        <Fighter who={opponent} className="size-16 text-lg" />
      </div>
      <div className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight">You v {opponent.display_name}</h1>
        <p className="text-muted">
          {battle.length} rounds about your real listening{opponent.is_bot ? ' and his made-up listening' : ''}.
          Tap who you think wins each one.{' '}
          {battle.target !== null
            ? `Get ${battle.target} right to beat him.`
            : `${opponent.display_name} gets the same rounds, and most right wins.`}
        </p>
      </div>
      <div className="w-full space-y-2">
        <p className="text-sm text-muted">Time to guess</p>
        <Segmented<'on' | 'off'>
          value={battleTimer ? 'on' : 'off'}
          onChange={(v) => updateSettings({ battleTimer: v === 'on' })}
          options={[
            { value: 'on', label: `${GUESS_MS / 1000} seconds` },
            { value: 'off', label: 'No timer' },
          ]}
        />
      </div>
      <Button size="lg" className="w-full" onClick={onStart}>
        Start
      </Button>
    </div>
  )
}

/** The guessing game: each round pops up, you pick a side against the clock, then the answer. */
export function GuessRounds({ battle, players }: { battle: Battle; players: Players }) {
  const { you, them, me, opponent } = players
  const { rounds } = battle
  const client = useQueryClient()
  const { battleTimer } = useSettings()
  const save = useSaveGuesses(battle.id)
  const [guesses, setGuesses] = useState(() => savedGuesses(battle.id).slice(0, rounds.length))
  const [index, setIndex] = useState(guesses.length)
  const [phase, setPhase] = useState<'start' | 'intro' | 'guess' | 'answer'>('start')
  const next = useRef<HTMLButtonElement>(null)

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

  useEffect(() => {
    if (phase === 'answer') next.current?.focus({ preventScroll: true })
  }, [phase])

  const finish = useCallback(
    (all: (Side | null)[]) =>
      // Not mutate's own onSuccess: the ending has replaced this screen by then, so it never runs.
      save.mutateAsync(all).then(
        () => {
          keepGuesses(battle.id, null)
          window.scrollTo({ top: 0 })
        },
        () => undefined, // Shown below, from save.isError.
      ),
    [save, battle.id],
  )

  // Came back after the last round, before it was saved.
  if (index >= rounds.length) {
    return (
      <div className="mx-auto max-w-md space-y-4 pt-20 text-center">
        <p className="font-bold">That's every round played.</p>
        <Button size="lg" className="w-full" disabled={save.isPending} onClick={() => void finish(guesses)}>
          {save.isPending ? 'Saving…' : 'See the result'}
        </Button>
        {save.isError && <p role="alert" className="text-sm text-red-400">That didn't save. Try again.</p>}
      </div>
    )
  }

  if (phase === 'start') return <Intro battle={battle} players={players} onStart={() => setPhase('intro')} />

  const round = rounds[index]
  const right = guesses.filter((g, i) => g === rounds[i].winner).length

  if (phase === 'intro') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-center" aria-live="polite">
        <motion.p key={index} {...popIn} transition={popSpring} className="text-6xl font-extrabold tracking-tight text-accent sm:text-7xl">
          Round {index + 1}
        </motion.p>
        <motion.p {...popIn} transition={{ ...popSpring, delay: 0.15 }} className="text-2xl font-bold">
          {round.title}
        </motion.p>
      </div>
    )
  }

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
  const shared = one.length === 1 && two.length === 1 && one[0].name === two[0].name && round.a.hint === round.b.hint
  const last = index === rounds.length - 1
  const half = (side: Side) => ({
    score: round[side],
    shared,
    answer: answered ? { won: round.winner === side, picked: picked === side } : null,
    onGuess: () => guess(side),
  })

  return (
    <div className="mx-auto max-w-2xl space-y-4 pt-12 md:pt-0">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-semibold text-muted">
          Round {index + 1} of {rounds.length} · {round.title}
        </p>
        <motion.p
          // A new key each time the score goes up, so it pops.
          key={right}
          initial={right ? { scale: 1.8 } : false}
          animate={{ scale: 1 }}
          transition={popSpring}
          className="shrink-0 rounded-full bg-accent/15 px-4 py-1 text-lg font-extrabold text-accent tabular"
        >
          {right} right
        </motion.p>
      </div>
      {answered || !battleTimer ? <div className="h-6" /> : <Clock key={index} onEnd={() => guess(null)} />}
      <h1 className="text-center text-2xl font-extrabold tracking-tight text-balance sm:text-3xl">{round.question}</h1>
      {shared && <Pictures examples={one} big />}
      <motion.div
        className="grid grid-cols-2 gap-3"
        animate={answered && !correct ? { x: [0, -8, 8, -5, 0] } : { x: 0 }}
        transition={{ duration: 0.35 }}
      >
        <Half who={me} label="You" {...half(you)} />
        <Half who={opponent} label={opponent.display_name} {...half(them)} />
      </motion.div>
      <div aria-live="polite" className="min-h-24 space-y-1 text-center">
        {answered ? (
          <>
            <motion.p
              {...popIn}
              transition={popSpring}
              className={cn('text-3xl font-extrabold', correct ? 'text-accent' : 'text-orange-300')}
            >
              {correct ? 'Right! +1' : picked ? 'Wrong' : "Time's up"}
            </motion.p>
            <p className="sr-only">{round.winner === you ? 'You' : opponent.display_name} won the round.</p>
            <p className="mx-auto max-w-prose text-muted">“{round.roast}”</p>
          </>
        ) : (
          <p className="text-sm text-muted">Tap who you think it is</p>
        )}
      </div>
      {answered && (
        <Button
          ref={next}
          size="lg"
          className="w-full"
          disabled={save.isPending}
          onClick={() => {
            if (last) return void finish(guesses)
            setIndex(index + 1)
            setPhase('intro')
            window.scrollTo({ top: 0 })
          }}
        >
          {save.isPending ? 'Saving…' : last ? 'See the result' : 'Next round'}
        </Button>
      )}
      {save.isError && (
        <p role="alert" className="text-center text-sm text-red-400">
          That didn't save. Try again.
        </p>
      )}
    </div>
  )
}
