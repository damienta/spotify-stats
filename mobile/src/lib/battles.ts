// Battles, as in the web app (web/src/lib/battles.ts, guesses.ts): opening them, and the guesses
// so far, kept on the phone until the battle is finished. Leaving halfway and coming back carries
// on, rather than letting you replay rounds you've seen the answers to.

import { router } from 'expo-router'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

import type { Side } from './types'

/** The battles page, optionally with an opponent already picked. */
export const openBattles = (opponent?: string) =>
  router.push({ pathname: '/battles', params: opponent ? { with: opponent } : {} })

export const openBattle = (id: string) =>
  router.push({ pathname: '/battles/[id]', params: { id } })

const key = (battleId: string) => `spotify-stats.guesses.${battleId}`

export function savedGuesses(battleId: string): (Side | null)[] {
  try {
    const raw =
      Platform.OS === 'web'
        ? localStorage.getItem(key(battleId))
        : SecureStore.getItem(key(battleId))
    const saved = JSON.parse(raw ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export function keepGuesses(battleId: string, guesses: (Side | null)[] | null) {
  const value = guesses && JSON.stringify(guesses)
  try {
    if (Platform.OS === 'web') {
      if (value) localStorage.setItem(key(battleId), value)
      else localStorage.removeItem(key(battleId))
    } else if (value) SecureStore.setItem(key(battleId), value)
    else SecureStore.deleteItemAsync(key(battleId)).catch(() => undefined)
  } catch {
    // They last until you leave the page.
  }
}

const day = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** When a battle was fought, from its id (20261225T193000-1a2b3c4d, in UTC). */
export function battleDate(id: string): string {
  const [, y, m, d, h, min] = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/.exec(id) ?? []
  return y ? day(new Date(Date.UTC(+y, +m - 1, +d, +h, +min))) : ''
}

/** An API date (2026-12-25), as "25 Dec 2026". */
export const dayShown = (iso: string) => day(new Date(`${iso}T12:00:00`))
