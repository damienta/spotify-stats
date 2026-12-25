import type { Side } from './types'

// A battle's guesses so far, kept in this browser until it's finished: leaving halfway and
// coming back carries on, rather than letting you replay rounds you've seen the answers to.

const key = (battleId: string) => `spotify-stats.guesses.${battleId}`

export function savedGuesses(battleId: string): (Side | null)[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key(battleId)) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export function keepGuesses(battleId: string, guesses: (Side | null)[] | null) {
  try {
    if (guesses) localStorage.setItem(key(battleId), JSON.stringify(guesses))
    else localStorage.removeItem(key(battleId))
  } catch {
    // Private mode: they last until you leave the page.
  }
}
