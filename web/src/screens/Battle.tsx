import { motion } from 'framer-motion'
import { ChevronDown, RotateCcw } from 'lucide-react'

import { BattleError } from '@/components/BattleError'
import { Fighter } from '@/components/Fighter'
import { GuessRounds, type Players } from '@/components/GuessRounds'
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

/** Who won, going by guesses, in a big line and a small one. */
function headline(battle: BattleData, them: string): [string, string] {
  const { outcome, target, you_guessed: mine, they_guessed: theirs } = battle
  if (target !== null) {
    return [outcome === 'won' ? `You beat ${them}` : `${them} wins`, `You needed ${target}`]
  }
  if (outcome === 'waiting') return [`Waiting for ${them}`, "they haven't played yet"]
  const small = `${them} got ${theirs}`
  if (outcome === 'drawn') return ['A draw', `${small} too`]
  return [(mine ?? 0) > (theirs ?? 0) ? 'You win' : `${them} wins`, small]
}

/** Verdict first: who guessed best, whose listening won, an award each, the roast, every round. */
function Ending({ battle, players }: { battle: BattleData; players: Players }) {
  const { you, them, me, opponent } = players
  const { score, rounds } = battle
  const [big, small] = headline(battle, players.opponent.display_name)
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
      className="mx-auto max-w-2xl space-y-5 pt-12 md:pt-0"
    >
      <div className="space-y-1 text-center">
        <h1 className={cn('text-3xl font-extrabold tracking-tight break-words sm:text-4xl', battle.outcome === 'won' && 'text-accent')}>
          {big}
        </h1>
        <motion.p
          initial={{ scale: 0.4 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 16 }}
          className="text-6xl font-extrabold tabular"
        >
          {battle.you_guessed}
          <span className="text-2xl text-muted"> of {battle.points}</span>
        </motion.p>
        <p className="text-sm text-muted">points for guessing right · {small}</p>
      </div>
      <div className="glass rounded-2xl p-4 text-center">
        <p className="text-sm text-muted">Whose listening won?</p>
        <p className="text-2xl font-extrabold break-words tabular">
          You {score[you]} – {score[them]} {opponent.display_name}
        </p>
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

/** One battle: the guessing game until you've played it, then the ending. */
export function Battle({ id }: { id: string }) {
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
    <GuessRounds battle={battle.data} players={players} />
  ) : (
    <Ending battle={battle.data} players={players} />
  )
}
