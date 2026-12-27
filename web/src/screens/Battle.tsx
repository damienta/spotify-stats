import { motion } from 'framer-motion'
import { ChevronDown, RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'

import { BattleError } from '@/components/BattleError'
import { GuessRounds, halfStyle, Name, type Players, stripStyle } from '@/components/GuessRounds'
import { Problem, Skeleton } from '@/components/States'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { useOpenBattle } from '@/lib/battles'
import { fadeFrom, fadeTo, fadeTransition } from '@/lib/motion'
import { useBattle, useMe, useStartBattle } from '@/lib/queries'
import type { Battle as BattleData, BattleRound, BattleScore } from '@/lib/types'
import { cn } from '@/lib/utils'

const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function RoundRow({ round, players }: { round: BattleRound; players: Players }) {
  const { you, them, opponent } = players
  const youWon = round.winner === you
  const side = (label: string, s: BattleScore) => `${label}: ${s.shown}${s.detail ? ` ${s.detail}` : ''}`
  return (
    <li className="space-y-1 border-t border-white/10 py-3 first:border-0">
      <div className="flex flex-wrap justify-between gap-x-3">
        <span className="font-semibold">{round.title}</span>
        <span className={cn('min-w-0 font-semibold break-words', youWon ? 'text-accent' : 'text-muted')}>
          {youWon ? 'You' : opponent.display_name}
        </span>
      </div>
      <p className="text-sm text-muted">{side('You', round[you])}</p>
      <p className="text-sm text-muted">{side(opponent.display_name, round[them])}</p>
      <p className="text-sm">{round.roast}</p>
    </li>
  )
}

const Points = ({ n, label }: { n: number | null; label: string }) => (
  <p>
    <motion.span
      initial={{ scale: 0.4 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 16 }}
      className="block text-6xl font-extrabold tabular md:text-7xl"
    >
      {n}
    </motion.span>
    <span className="text-sm text-white/80">{label}</span>
  </p>
)

const Award = ({ title }: { title: string }) => <p className="text-lg font-bold text-balance">{title}</p>

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt className="text-muted">{name}</dt>
    <dd className="font-semibold break-words">{children}</dd>
  </div>
)

/** Who won, going by guesses. */
function headline({ outcome, target, you_guessed: mine, they_guessed: theirs }: BattleData, them: string) {
  if (outcome === 'waiting') return `Waiting for ${them}`
  if (outcome === 'drawn') return 'A draw'
  const won = target !== null ? outcome === 'won' : (mine ?? 0) > (theirs ?? 0)
  return won ? 'You win' : `${them} wins`
}

/** Points and an award each; whose listening won, the roast and every round are a tap away. */
function Ending({ battle, players }: { battle: BattleData; players: Players }) {
  const { you, them, me, opponent } = players
  const { score, rounds, awards, you_guessed: mine, they_guessed: theirs, target } = battle
  // Average Joe doesn't guess, so his half shows what you had to get.
  const rival = target ?? theirs
  const ahead = (mine ?? 0) - (rival ?? 0)
  const open = useOpenBattle()
  const start = useStartBattle()
  const rematch = () =>
    start.mutate(
      { friendId: opponent.user_id, rounds: rounds.length <= 5 ? 5 : rounds.length <= 10 ? 10 : 15 },
      { onSuccess: (b) => open({ id: b.id }) },
    )
  return (
    <motion.div
      initial={fadeFrom}
      animate={fadeTo}
      transition={fadeTransition}
      className="mx-auto max-w-3xl space-y-4 pt-12 md:pt-0"
    >
      <div className="flex min-h-[min(36rem,72svh)] flex-col overflow-hidden rounded-3xl ring-1 ring-white/10 md:min-h-96 md:flex-row">
        <div className={cn(halfStyle, 'bg-you py-5', ahead >= 0 && 'grow-[1.5]')}>
          <Name who={me} label="You" yours />
          <Points n={mine} label={mine === 1 ? 'point' : 'points'} />
          <Award title={awards[you].title} />
        </div>
        <div className={cn(stripStyle, 'md:w-64')}>
          <h1 className="max-w-full text-2xl font-extrabold text-balance break-words">
            {headline(battle, opponent.display_name)}
          </h1>
          <Button size="lg" className="w-full" onClick={rematch} disabled={start.isPending}>
            <RotateCcw className="size-4" />
            {start.isPending ? 'One moment…' : 'Rematch'}
          </Button>
          {start.isError && <BattleError error={start.error} />}
        </div>
        <div className={cn(halfStyle, 'bg-them py-5', ahead < 0 && rival !== null && 'grow-[1.5]')}>
          <Name who={opponent} label={opponent.display_name} yours={false} />
          {rival === null ? (
            <p>Hasn't played yet</p>
          ) : (
            <Points n={rival} label={target !== null ? 'needed to win' : rival === 1 ? 'point' : 'points'} />
          )}
          <Award title={awards[them].title} />
        </div>
      </div>
      <details className="glass group rounded-2xl p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
          See all {rounds.length} rounds
          <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <dl className="space-y-3 pt-4 text-sm">
          <Fact name="Whose listening won?">
            You {score[you]} – {score[them]} {opponent.display_name}
          </Fact>
          {battle.taste_match !== null && <Fact name="Taste match">{battle.taste_match}%</Fact>}
          <Fact name={`You: ${awards[you].title}`}>{awards[you].because}</Fact>
          <Fact name={`${opponent.display_name}: ${awards[them].title}`}>{awards[them].because}</Fact>
          <Fact name="Final verdict">{battle.verdict}</Fact>
        </dl>
        <ol className="pt-3">
          {rounds.map((r) => (
            <RoundRow key={r.id} round={r} players={players} />
          ))}
        </ol>
      </details>
      <p className="text-center text-xs text-faint">
        Plays from {day(battle.from)} to {day(battle.to)}, the days you both have.
        {opponent.is_bot && ' Average Joe is a bot and his listening is made up.'}
      </p>
    </motion.div>
  )
}

/** One battle: the guessing game until you've played it, then the ending. */
export function Battle({ id, onLeave }: { id: string; onLeave: () => void }) {
  const battle = useBattle(id)
  const me = useMe()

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
  return battle.data.outcome === 'your_turn' ? (
    <GuessRounds battle={battle.data} players={players} onLeave={onLeave} />
  ) : (
    <Ending battle={battle.data} players={players} />
  )
}
