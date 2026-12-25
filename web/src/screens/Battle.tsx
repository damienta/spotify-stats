import { motion } from 'framer-motion'
import { ChevronDown, RotateCcw } from 'lucide-react'
import { useState } from 'react'

import { Artwork } from '@/components/Artwork'
import { BattleError } from '@/components/BattleError'
import { Fighter } from '@/components/Fighter'
import { Problem, Skeleton } from '@/components/States'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { useOpenBattle } from '@/lib/battles'
import { fadeFrom, fadeTo, fadeTransition } from '@/lib/motion'
import { findFor } from '@/lib/pictures'
import { useBattle, useMe, useStartBattle } from '@/lib/queries'
import type { Battle as BattleData, BattleRound, BattleScore, Opponent, Side } from '@/lib/types'
import { cn } from '@/lib/utils'

interface Players {
  you: Side
  them: Side
  me: Pick<Opponent, 'display_name' | 'is_bot'>
  opponent: Opponent
}

const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** One half of the face-off: who, their number, and what it's about. */
function Half({
  who,
  label,
  score,
  won,
}: {
  who: Players['me']
  label: string
  score: BattleScore
  won: boolean
}) {
  return (
    <div
      className={cn(
        'glass flex min-w-0 flex-col items-center gap-2 rounded-2xl p-3 text-center sm:p-5',
        won && 'ring-1 ring-accent',
      )}
    >
      <div className="flex max-w-full items-center gap-2">
        <Fighter who={who} className="size-8 text-[10px]" />
        <span className="truncate text-sm font-semibold">{label}</span>
      </div>
      {score.kind && score.name && (
        <Artwork
          name={score.name}
          round={score.kind === 'artist'}
          find={findFor(score.kind, score, score.name)}
          className="size-20 text-lg sm:size-28"
        />
      )}
      <p className={cn('text-3xl font-extrabold break-words tabular sm:text-4xl', won && 'text-accent')}>
        {score.shown}
      </p>
      <p className="max-w-full text-sm break-words text-muted">{score.detail}</p>
    </div>
  )
}

function FaceOff({ round, players }: { round: BattleRound; players: Players }) {
  const { you, them, me, opponent } = players
  const youWon = round.winner === you
  return (
    <motion.div initial={fadeFrom} animate={fadeTo} transition={fadeTransition} className="space-y-5">
      <div className="text-center">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{round.title}</h1>
        <p className="text-sm text-muted">{round.question}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Half who={me} label="You" score={round[you]} won={youWon} />
        <Half who={opponent} label={opponent.display_name} score={round[them]} won={!youWon} />
      </div>
      <div className="space-y-1 text-center">
        <p className={cn('font-bold', youWon && 'text-accent')}>
          {youWon ? 'You win this one' : `${opponent.display_name} wins this one`}
        </p>
        <p className="mx-auto max-w-prose text-muted">“{round.roast}”</p>
      </div>
    </motion.div>
  )
}

function Rounds({ battle, players, onDone }: { battle: BattleData; players: Players; onDone: () => void }) {
  const [index, setIndex] = useState(0)
  const { you, them, opponent } = players
  const seen = battle.rounds.slice(0, index + 1)
  const won = seen.filter((r) => r.winner === you).length
  const last = index === battle.rounds.length - 1
  return (
    <div className="mx-auto max-w-2xl space-y-6 pt-12 md:pt-0">
      <div className="flex justify-between gap-3 text-sm font-semibold text-muted tabular">
        <span className="shrink-0">
          Round {index + 1} of {battle.rounds.length}
        </span>
        <span className="truncate">
          You {won} – {seen.filter((r) => r.winner === them).length} {opponent.display_name}
        </span>
      </div>
      <div aria-live="polite">
        <FaceOff key={index} round={battle.rounds[index]} players={players} />
      </div>
      <Button size="lg" className="w-full" onClick={last ? onDone : () => setIndex(index + 1)}>
        {last ? 'See who won' : 'Next round'}
      </Button>
    </div>
  )
}

function RoundRow({ round, players }: { round: BattleRound; players: Players }) {
  const { you, them, opponent } = players
  const youWon = round.winner === you
  const side = (label: string, s: BattleScore) => `${label}: ${s.shown}${s.detail ? ` ${s.detail}` : ''}`
  return (
    <li className="space-y-1 border-t border-white/10 py-3 first:border-0">
      <div className="flex justify-between gap-3">
        <span className="font-semibold">{round.title}</span>
        <span className={cn('shrink-0 font-semibold', youWon ? 'text-accent' : 'text-muted')}>
          {youWon ? 'You' : opponent.display_name}
        </span>
      </div>
      <p className="text-sm text-muted">{side('You', round[you])}</p>
      <p className="text-sm text-muted">{side(opponent.display_name, round[them])}</p>
      <p className="text-sm">“{round.roast}”</p>
    </li>
  )
}

/** Verdict first: who won, an award each, the final roast, then every round to look back at. */
function Ending({ battle, players }: { battle: BattleData; players: Players }) {
  const { you, them, me, opponent } = players
  const { winner, score, rounds } = battle
  const open = useOpenBattle()
  const start = useStartBattle()
  const rematch = () =>
    start.mutate(
      { friendId: opponent.user_id, rounds: rounds.length <= 5 ? 5 : rounds.length <= 10 ? 10 : 15 },
      { onSuccess: (b) => open({ id: b.id }, { play: true }) },
    )
  return (
    <motion.div
      initial={fadeFrom}
      animate={fadeTo}
      transition={fadeTransition}
      className="mx-auto max-w-2xl space-y-5 pt-12 md:pt-0"
    >
      <div className="text-center">
        <p className="text-sm text-muted">{winner ? 'Winner' : 'Nobody wins'}</p>
        <h1 className={cn('text-4xl font-extrabold tracking-tight break-words sm:text-5xl', winner === you && 'text-accent')}>
          {!winner ? 'Draw' : winner === you ? 'You' : opponent.display_name},{' '}
          <span className="whitespace-nowrap tabular">
            {winner ? `${score[winner]} – ${score[winner === 'a' ? 'b' : 'a']}` : `${score.a} – ${score.b}`}
          </span>
        </h1>
        {battle.taste_match !== null && (
          <p className="text-sm text-muted">Taste match {battle.taste_match}%</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            [you, me, 'You'],
            [them, opponent, opponent.display_name],
          ] as const
        ).map(([side, who, label]) => (
          <div key={side} className="glass flex min-w-0 flex-col items-center gap-1 rounded-2xl p-4 text-center">
            <Fighter who={who} />
            <p className="max-w-full truncate text-xs text-muted">{label}</p>
            <p className="font-bold">{battle.awards[side].title}</p>
            <p className="text-xs text-muted">{battle.awards[side].because}</p>
          </div>
        ))}
      </div>
      <div className="glass space-y-1 rounded-2xl p-4">
        <p className="text-sm text-muted">Final verdict</p>
        <p>“{battle.verdict}”</p>
      </div>
      <details className="glass group rounded-2xl p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
          See all {rounds.length} rounds
          <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <ol className="pt-3">
          {rounds.map((r) => (
            <RoundRow key={r.id} round={r} players={players} />
          ))}
        </ol>
      </details>
      <Button size="lg" className="w-full" onClick={rematch} disabled={start.isPending}>
        <RotateCcw className="size-4" />
        {start.isPending ? 'Digging through your plays…' : 'Rematch'}
      </Button>
      {start.isError && <BattleError error={start.error} />}
      <p className="text-center text-xs text-faint">
        Plays from {day(battle.from)} to {day(battle.to)}, the days you both have.
        {opponent.is_bot && ' Average Joe is a bot and his listening is made up.'}
      </p>
    </motion.div>
  )
}

/** One battle: round by round when it's just started, straight to the ending otherwise. */
export function Battle({ id }: { id: string }) {
  const battle = useBattle(id)
  const me = useMe()
  const [playing, setPlaying] = useState(() => !!window.history.state?.play)

  if (battle.error instanceof ApiError && battle.error.status === 404) {
    return <p className="py-6 text-center text-sm text-muted">This battle isn't here any more.</p>
  }
  if (battle.isError) return <Problem error={battle.error} onRetry={() => battle.refetch()} />
  if (!battle.data) return <Skeleton className="mx-auto h-96 max-w-2xl" />

  const { you, opponent } = battle.data
  const players: Players = {
    you,
    them: you === 'a' ? 'b' : 'a',
    me: { display_name: me.data?.display_name ?? 'You', is_bot: false },
    opponent,
  }
  const done = () => {
    // Coming back to it later shows the ending, not the rounds again.
    window.history.replaceState({ ...window.history.state, play: false }, '')
    setPlaying(false)
    window.scrollTo({ top: 0 })
  }
  return playing ? (
    <Rounds battle={battle.data} players={players} onDone={done} />
  ) : (
    <Ending battle={battle.data} players={players} />
  )
}
