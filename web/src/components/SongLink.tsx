import type { ReactNode } from 'react'

import { useOpenTrack } from '@/lib/track'
import { cn } from '@/lib/utils'

import { MaybeLink } from './MaybeLink'

/** A song: opens its page in the app when it has one, otherwise opens in Spotify. */
export function SongLink({
  name,
  artist,
  page,
  url,
  className,
  children,
}: {
  name: string
  artist?: string | null
  page?: boolean
  url?: string | null
  className?: string
  children: ReactNode
}) {
  const openTrack = useOpenTrack()
  if (!page || !artist) {
    return (
      <MaybeLink href={url} className={className}>
        {children}
      </MaybeLink>
    )
  }
  return (
    <button
      type="button"
      onClick={() => openTrack({ name, artist })}
      className={cn('w-full text-left', className)}
    >
      {children}
    </button>
  )
}
