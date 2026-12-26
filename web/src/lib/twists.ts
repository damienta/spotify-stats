// Battle rounds with a twist (api: stats_api.battles.add_twists): one worth double, one about a
// mystery artist, and one showing both numbers without saying whose is whose.

import type { BattleRound, Side } from './types'

const other = (side: Side): Side => (side === 'a' ? 'b' : 'a')

/** Points for guessing each round's winner. */
export const pointsFor = (rounds: BattleRound[], guesses: (string | null)[]) =>
  guesses.reduce((sum, g, i) => sum + (g === rounds[i].winner ? (rounds[i].points ?? 1) : 0), 0)

export const pointsShown = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`

/** What's special about a round, for a badge. */
export const twists = (round: BattleRound): string[] => [
  ...(round.points === 2 ? ['Double points'] : []),
  ...(round.special === 'mystery' ? ['Mystery artist'] : []),
  ...(round.special === 'blind' ? ['Blind battle'] : []),
]

/**
 * A blind round asks which number is yours, but what's saved is who you think won. Saying the
 * winning number is yours means you think you won; the losing one, that they did. The same sum
 * turns a saved guess back into the number that was tapped.
 */
export const blindGuess = (round: BattleRound, you: Side, tapped: Side): Side =>
  tapped === round.winner ? you : other(you)

export const blindTapped = (round: BattleRound, you: Side, guess: Side): Side =>
  guess === you ? round.winner : other(round.winner)
