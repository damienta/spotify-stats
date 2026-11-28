import { createContext, useContext } from 'react'

/** A song is its name plus its artist, like an album (lib/album.ts). */
export interface TrackKey {
  name: string
  artist: string
}

/** Opens a song's page from anywhere in the app; App provides it. */
export const OpenTrack = createContext<(track: TrackKey) => void>(() => {})

export const useOpenTrack = () => useContext(OpenTrack)

const PREFIX = '/track/'

/** The song in the address bar (/track/<artist>/<song>), if any. */
export function trackInPath(path = window.location.pathname): TrackKey | null {
  if (!path.startsWith(PREFIX)) return null
  const [artist, name] = path.slice(PREFIX.length).split('/')
  try {
    return artist && name
      ? { artist: decodeURIComponent(artist), name: decodeURIComponent(name) }
      : null
  } catch {
    return null
  }
}

export const trackPath = ({ name, artist }: TrackKey) =>
  `${PREFIX}${encodeURIComponent(artist)}/${encodeURIComponent(name)}`
