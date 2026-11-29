import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ExternalLink, FileArchive, Lock, Upload } from 'lucide-react'
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from 'react'

import BlurText from '@/components/BlurText'
import SpotlightCard from '@/components/SpotlightCard'
import { Button } from '@/components/ui/button'
import { count } from '@/lib/format'
import { type History, importStatus, readHistory, uploadHistory } from '@/lib/history'
import { cn } from '@/lib/utils'

type Stage =
  | { name: 'waiting' }
  | { name: 'reading' }
  | { name: 'ready'; history: History }
  | { name: 'uploading'; history: History; progress: number }
  | { name: 'adding'; history: History }
  | { name: 'done'; history: History }
  | { name: 'failed'; message: string }

const year = (iso: string | null) => iso?.slice(0, 4) ?? ''

function Step({
  n,
  title,
  done,
  children,
}: {
  n: number
  title: string
  done?: boolean
  children: ReactNode
}) {
  return (
    <li className="flex gap-4 border-t border-white/10 py-5 first:border-t-0 first:pt-1">
      <span
        className={cn(
          'grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold',
          done ? 'bg-accent text-black' : 'bg-accent/15 text-accent',
        )}
      >
        {done ? <Check className="size-4" /> : n}
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <h2 className="font-bold">{title}</h2>
        {children}
      </div>
    </li>
  )
}

/**
 * Import your whole Spotify history, so stats go back years rather than the few months the
 * app has seen: ask Spotify for it, drop the files here, and it's added to your stats.
 */
export function Import() {
  const [stage, setStage] = useState<Stage>({ name: 'waiting' })
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()

  // While the stats job adds it: check every 5 seconds until nothing is waiting.
  const status = useQuery({
    queryKey: ['import-status'],
    queryFn: importStatus,
    enabled: stage.name === 'adding',
    refetchInterval: 5000,
  })
  useEffect(() => {
    if (stage.name === 'adding' && status.data?.waiting === 0) {
      setStage({ name: 'done', history: stage.history })
      // Everything is about to be different: fetch it all again.
      void queryClient.invalidateQueries()
    }
  }, [stage, status.data, queryClient])

  const read = async (files: File[]) => {
    if (!files.length) return
    setStage({ name: 'reading' })
    try {
      const history = await readHistory(files)
      setStage(
        history.plays.length
          ? { name: 'ready', history }
          : {
              name: 'failed',
              message:
                "No plays found. Drop the zip Spotify sent you, or the Streaming_History_Audio files from it.",
            },
      )
    } catch {
      setStage({ name: 'failed', message: "That file couldn't be read. Is it the zip Spotify sent?" })
    }
  }

  const upload = async (history: History) => {
    setStage({ name: 'uploading', history, progress: 0 })
    try {
      await uploadHistory(history.plays, (progress) =>
        setStage({ name: 'uploading', history, progress }),
      )
      setStage({ name: 'adding', history })
    } catch {
      setStage({ name: 'failed', message: 'The upload stopped. Check your connection and try again.' })
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void read([...e.dataTransfer.files])
  }

  const history = 'history' in stage ? stage.history : null
  const found = history && (
    <p className="text-sm">
      <span className="font-semibold">{count(history.plays.length)} plays</span> found,{' '}
      {year(history.first)} to {year(history.last)}.
    </p>
  )

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          <BlurText text="Import your history" delay={0} />
        </h1>
        <p className="text-sm text-muted">
          See every year you've used Spotify, not only what the app has seen since you joined.
        </p>
      </header>

      <SpotlightCard className="p-5">
        <ol>
          <Step n={1} title="Ask Spotify for it" done={history !== null}>
            <p className="text-sm text-muted">
              In Spotify's privacy settings, tick <b className="text-white">Extended streaming
              history</b> and request it. Spotify emails you a zip, usually within a few days and
              at most 30.
            </p>
            <Button asChild variant="glass" size="sm">
              <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" />
                Open Spotify's privacy settings
              </a>
            </Button>
          </Step>

          <Step n={2} title="Drop the files here" done={history !== null}>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              disabled={stage.name === 'uploading' || stage.name === 'adding'}
              className={cn(
                'flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-sm text-muted transition-colors',
                dragging ? 'border-accent bg-accent/10 text-white' : 'border-white/15 hover:border-white/30',
              )}
            >
              <FileArchive className="size-6" />
              {stage.name === 'reading'
                ? 'Reading…'
                : 'Drop the zip, or the Streaming_History_Audio files, or choose them'}
            </button>
            <input
              ref={input}
              type="file"
              accept=".zip,.json"
              multiple
              hidden
              onChange={(e) => void read([...(e.target.files ?? [])])}
            />
            <p className="flex items-start gap-2 text-xs text-faint">
              <Lock className="mt-0.5 size-3.5 shrink-0" />
              Only songs, times and how long you played them are sent. Your IP address, country and
              podcasts stay on your computer.
            </p>
            {stage.name === 'failed' && <p className="text-sm text-red-400">{stage.message}</p>}
          </Step>

          <Step n={3} title="We add it to your stats" done={stage.name === 'done'}>
            {stage.name === 'ready' && (
              <div className="space-y-3">
                {found}
                <Button onClick={() => void upload(stage.history)}>
                  <Upload className="size-4" />
                  Add to my stats
                </Button>
              </div>
            )}
            {stage.name === 'uploading' && (
              <div className="space-y-2">
                {found}
                <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-accent transition-[width]"
                    style={{ width: `${Math.round(stage.progress * 100)}%` }}
                  />
                </div>
                <p className="text-xs text-muted">Uploading {Math.round(stage.progress * 100)}%</p>
              </div>
            )}
            {stage.name === 'adding' && (
              <div className="space-y-2">
                {found}
                <p className="text-sm text-muted">
                  Uploaded. Adding it to your stats, which takes a minute or two. You can leave
                  this page.
                </p>
              </div>
            )}
            {stage.name === 'done' && (
              <p className="text-sm">
                Done. Your stats now go back to{' '}
                <span className="font-semibold text-accent">{year(stage.history.first)}</span>.
              </p>
            )}
            {(stage.name === 'waiting' || stage.name === 'reading' || stage.name === 'failed') && (
              <p className="text-sm text-muted">Once the files are in, this takes a minute or two.</p>
            )}
          </Step>
        </ol>
      </SpotlightCard>
    </div>
  )
}
