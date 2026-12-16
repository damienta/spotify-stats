import { createContext, useContext } from 'react'

/** Opens a friend's page from anywhere in the app; App provides it. */
export const OpenFriend = createContext<(userId: string) => void>(() => {})

export const useOpenFriend = () => useContext(OpenFriend)

const FRIEND = '/friend/'

/** The friend in the address bar (/friend/<id>), if any. */
export function friendInPath(path = window.location.pathname): string | null {
  if (!path.startsWith(FRIEND)) return null
  try {
    return decodeURIComponent(path.slice(FRIEND.length)) || null
  } catch {
    return null
  }
}

export const friendPath = (userId: string) => FRIEND + encodeURIComponent(userId)

/**
 * Old invite links (/add/<token>) no longer do anything: friends are added by code now. Send
 * anyone who opens one to the app, and clear an invite saved before logging in. Runs once,
 * before the first render.
 */
export function dropOldInvite() {
  try {
    if (window.location.pathname.startsWith('/add/')) window.history.replaceState(null, '', '/')
    sessionStorage.removeItem('spotify-stats.invite')
  } catch {
    // Nothing to drop.
  }
}
