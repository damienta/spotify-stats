// Display settings, saved on the phone (the keychain store; localStorage in Expo's web build),
// with the web app's defaults. Text size isn't here: the phone's own text size setting already
// scales the app. High contrast is read once at start-up (`savedContrast`), because the theme's
// colours are fixed when the app loads; changing it reloads the app.

import { reloadAppAsync } from 'expo'
import * as SecureStore from 'expo-secure-store'
import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

export type TimeUnit = 'minutes' | 'hours'
export type Contrast = 'normal' | 'high'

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
  contrast: Contrast
  /** Battles: 8 seconds to guess each round, or as long as you like. */
  battleTimer: boolean
}

const KEY = 'spotify-stats.settings'
const DEFAULTS: Settings = { time: 'minutes', city: 'London', contrast: 'normal', battleTimer: true }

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

/** Whether high contrast was saved, read straight away (before the theme is built). */
export function savedContrast(): Contrast {
  try {
    const raw = Platform.OS === 'web' ? localStorage.getItem(KEY) : SecureStore.getItem(KEY)
    return JSON.parse(raw ?? '{}').contrast === 'high' ? 'high' : 'normal'
  } catch {
    return 'normal'
  }
}

/** Saves the contrast, then reloads the app so every screen picks up the new colours. */
export async function setContrast(contrast: Contrast) {
  updateSettings({ contrast })
  await store.put(JSON.stringify(current)).catch(() => undefined)
  await reloadAppAsync('contrast changed').catch(() => undefined)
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
