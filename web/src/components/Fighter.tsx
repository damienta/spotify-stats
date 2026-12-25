import { Bot } from 'lucide-react'

import type { Opponent } from '@/lib/types'
import { cn } from '@/lib/utils'

import { Artwork } from './Artwork'

/** Someone's initials, or a robot for Average Joe, so he's never mistaken for a person. */
export function Fighter({
  who,
  className,
}: {
  who: Pick<Opponent, 'display_name' | 'is_bot'>
  className?: string
}) {
  if (!who.is_bot) return <Artwork name={who.display_name} round className={cn('size-10 text-xs', className)} />
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-full bg-orange-400/15 text-orange-300 ring-1 ring-orange-400/25',
        className,
      )}
    >
      <Bot className="size-1/2" />
    </span>
  )
}
