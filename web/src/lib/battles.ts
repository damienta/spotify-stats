import { createContext, useContext } from 'react'

/** The battles page (optionally with an opponent already picked), or one battle. */
export interface BattleRoute {
  with?: string
  id?: string
}

export interface OpenBattleOptions {
  /** A battle that has just started: play its rounds before showing the ending. */
  play?: boolean
}

/** Opens a battle page from anywhere in the app; App provides it. */
export const OpenBattle = createContext<(to: BattleRoute, options?: OpenBattleOptions) => void>(
  () => {},
)

export const useOpenBattle = () => useContext(OpenBattle)

const ROOT = '/battles'
const WITH = `${ROOT}/with/`

/** The battle page in the address bar (/battles, /battles/with/<user>, /battles/<id>), if any. */
export function battleInPath(path = window.location.pathname): BattleRoute | null {
  if (path === ROOT || path === `${ROOT}/`) return {}
  try {
    if (path.startsWith(WITH)) return { with: decodeURIComponent(path.slice(WITH.length)) }
    if (path.startsWith(`${ROOT}/`)) return { id: decodeURIComponent(path.slice(ROOT.length + 1)) }
  } catch {
    return {}
  }
  return null
}

export function battlePath(to: BattleRoute): string {
  if (to.id) return `${ROOT}/${encodeURIComponent(to.id)}`
  return to.with ? WITH + encodeURIComponent(to.with) : ROOT
}

/** When a battle was fought, from its id (20261225T193000-1a2b3c4d, in UTC). */
export function battleDate(id: string): string {
  const [, y, m, d, h, min] = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/.exec(id) ?? []
  if (!y) return ''
  return new Date(Date.UTC(+y, +m - 1, +d, +h, +min)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
