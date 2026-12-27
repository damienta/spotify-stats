import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { keepGuesses, savedGuesses } from '@/lib/guesses'
import { findFor, preloadPicture } from '@/lib/pictures'
import { useSaveGuesses } from '@/lib/queries'
import { updateSettings, useSettings } from '@/lib/settings'
import { blindGuess, blindTapped, pointsFor, pointsShown, twists } from '@/lib/twists'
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

// The battle's layout: two halves with a strip between them, stacked on phones and side by side
// on wider screens. The ending (screens/Battle.tsx) uses it too.
export const halfStyle =
  'flex min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-2 p-3 text-center transition-[flex-grow] duration-500 motion-reduce:transition-none [.reduce-motion_&]:transition-none focus-visible:-outline-offset-4'
export const stripStyle =
  'flex shrink-0 flex-col items-center justify-center gap-3 bg-bg p-4 text-center md:w-80'
/** The other person's initials, in their half's colour rather than the app's green. */
export const rivalStyle = 'bg-orange-400/20 text-orange-200 ring-orange-400/30'

/** Whose half it is. Long names shrink rather than being cut off. */
export function Name({
  who,
  label,
  yours,
  className,
}: {
  who: Players['me']
  label: string
  yours: boolean
  className?: string
}) {
  return (
    <span className={cn('flex max-w-full items-center gap-2', className)}>
      <Fighter who={who} className={cn('size-9 shrink-0 text-xs', !yours && rivalStyle)} />
      <span className={cn('min-w-0 font-bold break-words', label.length > 16 ? 'text-sm' : 'text-lg')}>{label}</span>
    </span>
  )
}

const exampleFind = (e: BattleExample) => findFor(e.kind, e, e.name)
const pictures = (round: BattleRound) => [...round.a.examples, ...round.b.examples].map(exampleFind)

function Pictures({ examples, hidden }: { examples: BattleExample[]; hidden?: boolean }) {
  return (
    <span className="flex justify-center gap-2">
      {examples.map((e) => (
        <Artwork
          key={`${e.kind}${e.track_id}${e.name}`}
          name={hidden ? '?' : e.name}
          round={e.kind === 'artist'}
          find={exampleFind(e)}
          className={cn(
            'shrink-0 transition-[filter] duration-500',
            // Enough to need a second look; a fan should still recognise them.
            hidden && 'blur-xs',
            examples.length === 1
              ? 'size-[min(6rem,14svh)] text-2xl md:size-40'
              : 'size-[min(5rem,12svh)] text-lg md:size-24',
          )}
        />
      ))}
    </span>
  )
}

/** Half the screen: a button until you've guessed, then their real number. */
function Half({
  who,
  label,
  yours,
  score,
  shared,
  blind,
  answer,
  onGuess,
}: {
  who: Players['me']
  label: string
  yours: boolean
  score: BattleScore
  /** Both sides are about the same thing, which is shown once between them. */
  shared: boolean
  /** Not guessed yet, and only the number is shown: whose is it? */
  blind: boolean
  /** After guessing: whether this side won, and whether you picked it. */
  answer: { won: boolean; picked: boolean } | null
  onGuess: () => void
}) {
  const { examples } = score
  return (
    <button
      type="button"
      onClick={onGuess}
      disabled={!!answer}
      className={cn(
        halfStyle,
        blind ? 'bg-surface-2' : yours ? 'bg-you' : 'bg-them',
        !answer && 'cursor-pointer hover:brightness-125 active:brightness-150',
        answer?.won && 'grow-2',
      )}
    >
      {blind ? (
        <>
          <span className="text-5xl font-extrabold text-balance break-words tabular md:text-6xl">{score.shown}</span>
          <span>Yours?</span>
        </>
      ) : (
        // Narrower on phones, so a long name in the top half stays clear of the X.
        <Name who={who} label={label} yours={yours} className="max-w-[calc(100%-6rem)] md:max-w-full" />
      )}
      {answer && (
        <motion.span
          {...popIn}
          transition={popSpring}
          className={cn(
            'max-w-full font-extrabold text-balance break-words tabular',
            answer.won ? 'text-5xl md:text-7xl' : 'text-2xl md:text-4xl',
          )}
        >
          {score.shown}
        </motion.span>
      )}
      {!answer && !blind && !shared && examples.length > 0 && <Pictures examples={examples} />}
      {/* The loser's half is too small for more than the number. */}
      {!blind && !shared && examples.length > 0 && (!answer || (answer.won && examples.length === 1)) && (
        <span className="line-clamp-2 max-w-full text-sm break-words text-white/80">
          {examples.map((e) => e.name).join(', ')}
        </span>
      )}
      {answer?.picked && (
        <span className="rounded-full bg-black/30 px-3 py-0.5 text-xs font-semibold">Your guess</span>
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
    <div role="timer" className="flex w-full items-center gap-3">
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

/** Who's playing, and Start. Its own screen so the first round's clock can't surprise anyone. */
function Intro({ battle, players, onStart }: { battle: Battle; players: Players; onStart: () => void }) {
  const { battleTimer } = useSettings()
  const { me, opponent } = players
  return (
    <>
      <div className={cn(halfStyle, 'bg-you')}>
        <Fighter who={me} className="size-20 text-2xl" />
        <span className="text-2xl font-extrabold">You</span>
      </div>
      <div className={stripStyle}>
        <h1 className="text-lg font-bold">
          {battle.target !== null
            ? `${battle.target} of ${battle.points} points to win`
            : `${battle.length} rounds, most points wins`}
        </h1>
        <Segmented<'on' | 'off'>
          className="w-full"
          value={battleTimer ? 'on' : 'off'}
          onChange={(v) => updateSettings({ battleTimer: v === 'on' })}
          options={[
            { value: 'on', label: `${GUESS_MS / 1000} seconds` },
            { value: 'off', label: 'No timer' },
          ]}
        />
        <Button size="lg" className="w-full" onClick={onStart}>
          Start
        </Button>
      </div>
      <div className={cn(halfStyle, 'bg-them')}>
        <Fighter who={opponent} className={cn('size-20 text-2xl', rivalStyle)} />
        <span className="max-w-full text-2xl font-extrabold break-words">{opponent.display_name}</span>
        {opponent.is_bot && <span className="text-sm text-white/80">Bot, made-up music</span>}
      </div>
    </>
  )
}

/**
 * The whole screen while you play, menu bar included. A real dialog, so the page underneath can't
 * be reached by keyboard or screen reader; Escape leaves, like the X.
 */
function Stage({ label, onLeave, children }: { label: string; onLeave: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onLeave()
      }}
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none flex-col overflow-x-hidden overflow-y-auto bg-bg text-white md:flex-row"
    >
      {children}
      <Button
        variant="glass"
        size="icon"
        onClick={onLeave}
        aria-label="Leave battle"
        title="Leave battle"
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 size-11 bg-black/30"
      >
        <X className="size-5" />
      </Button>
    </dialog>
  )
}

/** The guessing game: each round pops up, you pick a side against the clock, then the answer. */
export function GuessRounds({ battle, players, onLeave }: { battle: Battle; players: Players; onLeave: () => void }) {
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

  const stage = (children: ReactNode) => (
    <Stage label={`You v ${opponent.display_name}`} onLeave={onLeave}>
      {children}
    </Stage>
  )
  const failed = save.isError && (
    <p role="alert" className="text-sm text-red-400">
      That didn't save. Try again.
    </p>
  )

  // Came back after the last round, before it was saved.
  if (index >= rounds.length) {
    return stage(
      <div className="m-auto w-full max-w-md space-y-4 p-4 text-center">
        <p className="font-bold">That's every round played.</p>
        <Button size="lg" className="w-full" disabled={save.isPending} onClick={() => void finish(guesses)}>
          {save.isPending ? 'Saving…' : 'See the result'}
        </Button>
        {failed}
      </div>,
    )
  }

  if (phase === 'start') {
    return stage(<Intro battle={battle} players={players} onStart={() => setPhase('intro')} />)
  }

  const round = rounds[index]
  const points = pointsFor(rounds, guesses)
  const badges = twists(round).map((twist) => (
    <span key={twist} className="rounded-full bg-orange-400/15 px-3 py-1 text-sm font-bold text-orange-300">
      {twist}
    </span>
  ))

  if (phase === 'intro') {
    return stage(
      <div className="m-auto flex flex-col items-center gap-2 p-4 text-center" aria-live="polite">
        <motion.p key={index} {...popIn} transition={popSpring} className="text-6xl font-extrabold tracking-tight text-accent sm:text-7xl">
          Round {index + 1}
        </motion.p>
        <motion.p {...popIn} transition={{ ...popSpring, delay: 0.15 }} className="text-2xl font-bold">
          {round.title}
        </motion.p>
        {badges.length > 0 && (
          <motion.div {...popIn} transition={{ ...popSpring, delay: 0.35 }} className="flex gap-2 pt-2">
            {badges}
          </motion.div>
        )}
      </div>,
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
  const same = (x: string, y: string) => x.toLowerCase() === y.toLowerCase()
  const shared =
    one.length === 1 && two.length === 1 && same(one[0].name, two[0].name) && same(round.a.hint, round.b.hint)
  // Blind: you tap the number you think is yours, and the two come in the battle's own order.
  const blind = round.special === 'blind'
  const tapped = blind && picked ? blindTapped(round, you, picked) : picked
  const sides: Side[] = blind ? (round.flip ? ['b', 'a'] : ['a', 'b']) : [you, them]
  const last = index === rounds.length - 1

  const half = (side: Side) => (
    <Half
      key={side}
      who={side === you ? me : opponent}
      label={side === you ? 'You' : opponent.display_name}
      yours={side === you}
      score={round[side]}
      shared={shared}
      blind={blind && !answered}
      answer={answered ? { won: round.winner === side, picked: tapped === side } : null}
      onGuess={() => guess(blind ? blindGuess(round, you, side) : side)}
    />
  )

  return stage(
    <>
      {half(sides[0])}
      <div className={stripStyle}>
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-muted tabular">
            <span className="sr-only">Round </span>
            {index + 1} of {rounds.length}
          </span>
          {badges}
          <motion.span
            // A new key each time the score goes up, so it pops.
            key={points}
            initial={points ? { scale: 1.8 } : false}
            animate={{ scale: 1 }}
            transition={popSpring}
            className="font-extrabold text-accent tabular"
          >
            {pointsShown(points)}
          </motion.span>
        </div>
        {shared && <Pictures examples={one} hidden={round.special === 'mystery' && !answered} />}
        {answered ? (
          <>
            <div aria-live="polite" className="space-y-1">
              <motion.p
                {...popIn}
                transition={popSpring}
                className={cn('text-2xl font-extrabold', correct ? 'text-accent' : 'text-orange-300')}
              >
                {correct ? `Right! +${round.points ?? 1}` : picked ? 'Wrong' : "Time's up"}
              </motion.p>
              <p className="sr-only">{round.winner === you ? 'You' : opponent.display_name} won the round.</p>
              <p className="text-balance break-words">{round.roast}</p>
            </div>
            <Button
              ref={next}
              size="lg"
              className="w-full"
              disabled={save.isPending}
              onClick={() => {
                if (last) return void finish(guesses)
                setIndex(index + 1)
                setPhase('intro')
              }}
            >
              {save.isPending ? 'Saving…' : last ? 'See the result' : 'Next'}
            </Button>
            {failed}
          </>
        ) : (
          <>
            <h1 className="max-w-full text-xl font-extrabold tracking-tight text-balance break-words md:text-2xl">
              {round.question}
            </h1>
            {blind && <p className="text-sm text-muted">Tap your number</p>}
            {battleTimer && <Clock key={index} onEnd={() => guess(null)} />}
          </>
        )}
      </div>
      {half(sides[1])}
    </>,
  )
}
