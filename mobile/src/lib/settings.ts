// Display settings, saved on the phone (the keychain store; localStorage in Expo's web build),
// with the web app's defaults. Text size isn't here: the phone's own text size setting already
// scales the app.

import * as SecureStore from 'expo-secure-store'
import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

export type TimeUnit = 'minutes' | 'hours'

/** Where Gigs looks first, as on the web. ANYWHERE lists every UK date. */
export const ANYWHERE = 'Anywhere in the UK'
export const CITIES = [
  'London', 'Manchester', 'Birmingham', 'Glasgow', 'Leeds', 'Liverpool', 'Bristol',
  'Newcastle upon Tyne', 'Nottingham', 'Sheffield', 'Brighton', 'Cardiff', 'Edinburgh',
  'Belfast', ANYWHERE,
]

export interface Settings {
  time: TimeUnit
  city: string
}

const KEY = 'spotify-stats.settings'
const DEFAULTS: Settings = { time: 'minutes', city: 'London' }

let current: Settings = DEFAULTS
const listeners = new Set<() => void>()

const store = {
  get: (): Promise<string | null> =>
    Platform.OS === 'web'
      ? Promise.resolve(localStorage.getItem(KEY))
      : SecureStore.getItemAsync(KEY),
  put: (value: string): Promise<void> =>
    Platform.OS === 'web'
      ? Promise.resolve(localStorage.setItem(KEY, value))
      : SecureStore.setItemAsync(KEY, value),
}

function set(next: Settings) {
  current = next
  listeners.forEach((l) => l())
}

/** Read the saved settings once, when the app starts. */
export async function restoreSettings() {
  try {
    set({ ...DEFAULTS, ...JSON.parse((await store.get()) ?? '{}') })
  } catch {
    // Nothing saved, or unreadable: the defaults stand.
  }
}

export function updateSettings(change: Partial<Settings>) {
  set({ ...current, ...change })
  // If saving fails the change still lasts until the app closes.
  store.put(JSON.stringify(current)).catch(() => undefined)
}

/** The settings right now, for plain functions (lib/format); screens use useSettings. */
export function getSettings(): Settings {
  return current
}

/** Screens that show listening time call this, so they redraw when the unit changes. */
export function useSettings(): Settings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )
}
