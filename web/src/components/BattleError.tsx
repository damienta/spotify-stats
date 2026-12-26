import { ApiError } from '@/lib/api'

import { Problem } from './States'

/** Why a battle couldn't start. A 409 says so itself (stats still building, too few plays). */
export function BattleError({ error }: { error: unknown }) {
  if (!(error instanceof ApiError && error.status === 409)) return <Problem error={error} />
  return (
    <p role="alert" className="text-center text-sm text-muted">
      {error.message.charAt(0).toUpperCase() + error.message.slice(1)}.
    </p>
  )
}
