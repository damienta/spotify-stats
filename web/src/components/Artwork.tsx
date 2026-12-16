import { useEffect, useRef, useState } from 'react'

import { type Find, usePicture } from '@/lib/pictures'
import { cn } from '@/lib/utils'

/** True once the element has come near the screen (and stays true). */
function useSeen<T extends Element>(skip: boolean) {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (skip || seen || !el) return
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setSeen(true),
      { rootMargin: '200px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [skip, seen])
  return [ref, seen] as const
}

/**
 * Album art when there is some, otherwise the name's initials on a green tint. With `find`,
 * a row the hourly job hasn't pictured yet asks for its picture once it's on screen.
 */
export function Artwork({
  src,
  name,
  round = false,
  className,
  find,
}: {
  src?: string | null
  name: string
  round?: boolean
  className?: string
  find?: Find
}) {
  const [ref, seen] = useSeen<HTMLDivElement>(!!src || !find)
  const found = usePicture(find, src, seen)
  src = src || found.data?.image
  const shape = round ? 'rounded-full' : 'rounded-md'
  if (src) {
    // Lazy: pictures further down a long list only load when scrolled near.
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        className={cn('aspect-square bg-white/5 object-cover', shape, className)}
      />
    )
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        'flex aspect-square items-center justify-center bg-accent/15 font-bold text-accent ring-1 ring-accent/25',
        shape,
        className,
      )}
    >
      {initials}
    </div>
  )
}
