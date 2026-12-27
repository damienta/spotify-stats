// Classic Spotify, like the web app: near-black surfaces, Spotify green, grey secondary text.
// The web app's glass is white at low opacity over the dark background; the same values here.
// High contrast (Settings) brightens the greys and borders, like the web app's setting.

import { savedContrast } from '@/lib/settings'

const high = savedContrast() === 'high'

export const colors = {
  bg: '#121212',
  surface: '#181818',
  card: high ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.06)',
  border: high ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.1)',
  accent: '#1db954',
  accentBright: '#1ed760',
  text: '#ffffff',
  muted: high ? '#e6e6e6' : '#b3b3b3',
  faint: high ? '#bdbdbd' : '#6a6a6a',
  orange: '#fdba74',
  // The two sides of a battle, and the small text on them.
  you: '#0f3d22',
  them: '#4f2214',
  onSide: 'rgba(255,255,255,0.8)',
  danger: high ? '#fca5a5' : '#f87171',
} as const

export const radius = { card: 16, art: 8 } as const

export const space = { page: 16, gap: 12, section: 28 } as const
