import { motion } from 'framer-motion'
import { ExternalLink } from 'lucide-react'

import { Artwork } from '@/components/Artwork'
import BlurText from '@/components/BlurText'
import { Fact, History, Ranks, Tile, longDate } from '@/components/DetailParts'
import { Section } from '@/components/Section'
import SpotlightCard from '@/components/SpotlightCard'
import { Problem, Skeleton } from '@/components/States'
import { Button } from '@/components/ui/button'
import { findFor } from '@/lib/pictures'
import { useOpenAlbum } from '@/lib/album'
import { ApiError } from '@/lib/api'
import { useOpenArtist } from '@/lib/artist'
import { count, timeTile } from '@/lib/format'
import { fadeTransition } from '@/lib/motion'
import { useTrack } from '@/lib/queries'
import type { TrackKey } from '@/lib/track'
import type { TrackPage } from '@/lib/types'

const pct = (share: number) => `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st. */
const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
}

function Hero({ page }: { page: TrackPage }) {
  const openArtist = useOpenArtist()
  const openAlbum = useOpenAlbum()
  return (
    <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-end sm:text-left">
      <Artwork
        src={page.image}
        name={page.name}
        find={findFor('track', page, page.name)}
        className="size-40 shrink-0 text-3xl shadow-2xl sm:size-48"
      />
      <div className="min-w-0 flex-1 space-y-3">
        <p className="text-xs font-semibold text-accent uppercase">Song</p>
        <h1 className="text-4xl font-extrabold tracking-tight break-words sm:text-5xl">
          <BlurText key={page.name} text={page.name} delay={0} className="justify-center sm:justify-start" />
        </h1>
        <p className="font-semibold text-muted">
          <button
            type="button"
            onClick={() => openArtist(page.artist_name)}
            className="underline-offset-4 hover:text-white hover:underline"
          >
            {page.artist_name}
          </button>
          {page.album_name && (
            <>
              {' · '}
              <button
                type="button"
                onClick={() => openAlbum({ name: page.album_name!, artist: page.artist_name })}
                className="underline-offset-4 hover:text-white hover:underline"
              >
                {page.album_name}
              </button>
            </>
          )}
        </p>
        <Ranks ranks={page.ranks} label="Your rank for this song" />
      </div>
      {page.url && (
        <Button asChild className="shrink-0">
          <a href={page.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" />
            Open in Spotify
          </a>
        </Button>
      )}
    </div>
  )
}

/** Your records with the song: the best day, the longest run, how often you skip it. */
function Highlights({ page }: { page: TrackPage }) {
  return (
    <Section title="Highlights">
      <SpotlightCard className="divide-y divide-white/10 py-2">
        <Fact
          label={`By ${page.artist_name}`}
          value={`Your ${page.artist_rank === 1 ? 'favourite' : `${ordinal(page.artist_rank)} favourite`}`}
          hint="of their songs you play"
        />
        {page.most_in_a_day > 0 && (
          <Fact
            label="Most in one day"
            value={`${count(page.most_in_a_day)} ${page.most_in_a_day === 1 ? 'play' : 'plays'}`}
            hint={page.most_in_a_day_on ? `on ${longDate(page.most_in_a_day_on)}` : undefined}
          />
        )}
        {page.longest_streak > 0 && (
          <Fact
            label="Days in a row"
            value={`${count(page.longest_streak)} ${page.longest_streak === 1 ? 'day' : 'days'}`}
            hint="your longest run of playing it"
          />
        )}
        <Fact label="Skipped" value={pct(page.skip_rate)} hint="of plays, before 30 seconds" />
      </SpotlightCard>
    </Section>
  )
}

/** One of your top songs: how much you play it, since when, and your records with it. */
export function Track({ track }: { track: TrackKey }) {
  // One of your top songs; 404 when it isn't in any of them.
  const page = useTrack(track.name, track.artist)
  const notTop = page.error instanceof ApiError && page.error.status === 404
  return (
    <div className="space-y-8">
      {notTop ? (
        <p className="glass rounded-2xl p-5 text-sm text-muted">
          There's no page for {track.name} yet. Pages are made for your top 50 songs in each
          range, and rebuilt every hour.
        </p>
      ) : page.isError ? (
        <Problem error={page.error} onRetry={() => page.refetch()} />
      ) : !page.data ? (
        <div className="space-y-4">
          <Skeleton className="h-48" />
          <Skeleton className="h-24" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={fadeTransition}
          className="space-y-8"
        >
          <Hero page={page.data} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Tile label={timeTile(page.data.minutes).label}>
              {timeTile(page.data.minutes).value}
            </Tile>
            <Tile label="Streams">{count(page.data.streams)}</Tile>
            <Tile label={`Of your ${page.data.artist_name} listening`}>
              {pct(Math.min(1, page.data.minutes / (page.data.artist_minutes || 1)))}
            </Tile>
          </div>
          <div className="grid gap-8 lg:grid-cols-2">
            <History page={{ ...page.data, first_track: '' }} />
            <Highlights page={page.data} />
          </div>
        </motion.div>
      )}
    </div>
  )
}
