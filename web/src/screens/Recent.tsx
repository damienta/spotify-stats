import { useMemo } from 'react'

import { Artwork } from '@/components/Artwork'
import BlurText from '@/components/BlurText'
import { NowPlayingCard } from '@/components/NowPlayingCard'
import { Section } from '@/components/Section'
import { SongLink } from '@/components/SongLink'
import SpotlightCard from '@/components/SpotlightCard'
import { Problem, Skeleton } from '@/components/States'
import { count } from '@/lib/format'
import { useRecent, useStat } from '@/lib/queries'
import type { Recent as RecentPlays, TopRow } from '@/lib/types'

// Spotify only gives the app your last 50 plays.
const LIMIT = 50

// Song pages are made for the top 50 songs of each of these ranges (stats_jobs.tracks).
const PAGE_RANGES = ['4_weeks', '6_months', '12_months', 'all_time'] as const
const PAGES_FROM_EACH = 50

const songKey = (name: string, artist: string) => `${artist.toLowerCase()}\u0000${name.toLowerCase()}`

/** The songs that have a page, so a play can open it instead of Spotify. */
function useSongPages(): Set<string> {
  const [a, b, c, d] = [
    useStat<TopRow[]>('top_tracks', PAGE_RANGES[0]).data,
    useStat<TopRow[]>('top_tracks', PAGE_RANGES[1]).data,
    useStat<TopRow[]>('top_tracks', PAGE_RANGES[2]).data,
    useStat<TopRow[]>('top_tracks', PAGE_RANGES[3]).data,
  ]
  return useMemo(() => {
    const keys = new Set<string>()
    for (const rows of [a, b, c, d]) {
      for (const row of rows?.slice(0, PAGES_FROM_EACH) ?? []) {
        if (row.artist_name) keys.add(songKey(row.name, row.artist_name))
      }
    }
    return keys
  }, [a, b, c, d])
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

/** Today, Yesterday, then the weekday and date. */
function dayLabel(d: Date, now = new Date()): string {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(d) === dayKey(now)) return 'Today'
  if (dayKey(d) === dayKey(yesterday)) return 'Yesterday'
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

type Play = RecentPlays['items'][number]

/** The plays, newest first, split into the days they were played on (your clock). */
function byDay(items: Play[]): { label: string; plays: Play[] }[] {
  const days: { key: string; label: string; plays: Play[] }[] = []
  for (const play of items) {
    const when = new Date(play.played_at)
    const key = dayKey(when)
    if (days.at(-1)?.key !== key) days.push({ key, label: dayLabel(when), plays: [] })
    days.at(-1)!.plays.push(play)
  }
  return days
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

function Row({ play, pages }: { play: Play; pages: Set<string> }) {
  const { track } = play
  const name = track.name ?? '?'
  const artist = track.artists[0] ?? null
  return (
    <li>
      <SongLink
        name={name}
        artist={artist}
        page={artist !== null && pages.has(songKey(name, artist))}
        url={track.url}
        className="flex items-center gap-3 rounded-xl p-2 hover:bg-white/5"
      >
        <Artwork src={track.image} name={name} className="size-11" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="truncate text-xs text-muted">
            {track.artists.join(', ')}
            {track.album && ` · ${track.album}`}
          </p>
        </div>
        <span className="text-xs text-faint tabular">{time(play.played_at)}</span>
      </SongLink>
    </li>
  )
}

/** Your last plays, live from Spotify, under the day you played them. */
export function Recent() {
  const recent = useRecent(LIMIT)
  const pages = useSongPages()
  const days = useMemo(() => byDay(recent.data?.items ?? []), [recent.data])
  return (
    <div className="space-y-8">
      {/* Room on phones for the Back and Settings buttons in the top corners. */}
      <header className="pt-12 md:pt-0">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
          <BlurText text="Recently played" delay={0} />
        </h1>
        <p className="mt-2 text-sm text-muted">
          Your last {LIMIT} plays from Spotify, updated every minute.
        </p>
      </header>
      <NowPlayingCard />
      {recent.isError ? (
        <Problem error={recent.error} onRetry={() => recent.refetch()} />
      ) : !recent.data ? (
        <div className="space-y-4">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : days.length === 0 ? (
        <p className="glass rounded-2xl p-5 text-sm text-muted">
          Nothing played yet. Play something on Spotify and it shows up here.
        </p>
      ) : (
        days.map((day) => (
          <Section
            key={day.label}
            title={day.label}
            action={
              <span className="text-sm text-muted tabular">
                {count(day.plays.length)} {day.plays.length === 1 ? 'play' : 'plays'}
              </span>
            }
          >
            <SpotlightCard className="p-2">
              <ul>
                {day.plays.map((play) => (
                  <Row key={play.played_at} play={play} pages={pages} />
                ))}
              </ul>
            </SpotlightCard>
          </Section>
        ))
      )}
    </div>
  )
}
