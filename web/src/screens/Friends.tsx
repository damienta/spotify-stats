import { Check, ChevronRight, Copy, QrCode as QrCodeIcon, ScanLine, Search, Swords, UserPlus } from 'lucide-react'
import { useCallback, useState } from 'react'

import { Artwork } from '@/components/Artwork'
import { QrCode, Scanner } from '@/components/FriendCode'
import BlurText from '@/components/BlurText'
import { Minutes } from '@/components/Minutes'
import { Section } from '@/components/Section'
import SpotlightCard from '@/components/SpotlightCard'
import { Problem, Skeleton } from '@/components/States'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { useOpenBattle } from '@/lib/battles'
import { useOpenFriend } from '@/lib/friends'
import {
  useAcceptRequest,
  useBattles,
  useCodePreview,
  useDropRequest,
  useFriendCode,
  useFriends,
  useLeaderboard,
  useMe,
  useRequests,
  useSendRequest,
} from '@/lib/queries'
import type { Friend, LeaderRow } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Your friend code, big enough to read out, with a QR code for someone next to you. */
function CodeCard({ first }: { first: boolean }) {
  const code = useFriendCode()
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState(false)

  const copy = async () => {
    if (!code.data) return
    try {
      await navigator.clipboard.writeText(code.data)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard access: the code is on screen to copy by hand.
    }
  }

  return (
    <SpotlightCard className="space-y-4 p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <UserPlus className="size-5" />
        </span>
        <div>
          <p className="font-bold">{first ? 'Add your first friend' : 'Your friend code'}</p>
          <p className="text-sm text-muted">
            Friends type it in, or scan it, to send you a request. You choose who to accept, then
            you see each other's top 10s, this week's minutes and how your tastes compare, and can
            battle each other.
          </p>
        </div>
      </div>
      {code.isError ? (
        <Problem error={code.error} onRetry={() => code.refetch()} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p
            className="glass rounded-2xl px-5 py-2 font-mono text-2xl font-extrabold tracking-widest tabular"
            aria-label={code.data ? `Your friend code: ${code.data.split('').join(' ')}` : undefined}
          >
            {code.data ?? '····-····'}
          </p>
          <Button onClick={copy} disabled={!code.data}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button variant="glass" onClick={() => setQr(!qr)} disabled={!code.data} aria-expanded={qr}>
            <QrCodeIcon className="size-4" />
            {qr ? 'Hide QR code' : 'Show QR code'}
          </Button>
        </div>
      )}
      {qr && code.data && (
        <div className="flex justify-center sm:justify-start">
          <QrCode code={code.data} />
        </div>
      )}
      <p className="text-xs text-faint">
        A code only lets someone ask. If it ends up somewhere public, get a new one in Settings.
      </p>
    </SpotlightCard>
  )
}

/** Type or scan a friend's code, see whose it is, then send them a request. */
function AddCard() {
  const [typed, setTyped] = useState('')
  const [scanning, setScanning] = useState(false)
  const preview = useCodePreview()
  const send = useSendRequest()
  const accept = useAcceptRequest()

  const find = (code: string) => {
    send.reset()
    accept.reset()
    if (code.trim()) preview.mutate(code.trim())
  }
  const scanned = useCallback(
    (code: string) => {
      setScanning(false)
      setTyped(code)
      send.reset()
      preview.mutate(code)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const who = preview.data
  const notFound = preview.error instanceof ApiError && preview.error.status === 404

  return (
    <SpotlightCard className="space-y-4 p-5">
      <p className="font-bold">Add a friend</p>
      {scanning ? (
        <Scanner onCode={scanned} onClose={() => setScanning(false)} />
      ) : (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault()
            find(typed)
          }}
        >
          <input
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value)
              preview.reset()
            }}
            placeholder="ABCD-2345"
            aria-label="Your friend's code"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={20}
            className="glass h-10 min-w-0 flex-1 rounded-full px-4 font-mono text-sm tracking-widest uppercase outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-accent/60"
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={!typed.trim() || preview.isPending} className="flex-1 sm:flex-none">
              <Search className="size-4" />
              {preview.isPending ? 'Finding…' : 'Find'}
            </Button>
            <Button type="button" variant="glass" onClick={() => setScanning(true)} className="flex-1 sm:flex-none">
              <ScanLine className="size-4" />
              Scan
            </Button>
          </div>
        </form>
      )}

      <div aria-live="polite">
        {notFound && (
          <p className="text-sm text-muted">No one has that code. Check it with your friend.</p>
        )}
        {preview.isError && !notFound && (
          <Problem error={preview.error} onRetry={() => find(typed)} />
        )}
        {who && !scanning && (
          <div className="glass flex flex-wrap items-center gap-3 rounded-2xl p-3">
            <Artwork name={who.display_name} round className="size-11 text-sm" />
            <p className="min-w-0 flex-1 truncate font-semibold">
              {who.is_you ? 'That’s your own code' : who.display_name}
            </p>
            {who.is_you ? null : who.already_friends || accept.isSuccess ? (
              <p className="text-sm font-semibold text-accent">You’re friends</p>
            ) : who.requested_you ? (
              <Button onClick={() => accept.mutate(who.user_id)} disabled={accept.isPending}>
                <Check className="size-4" />
                Accept their request
              </Button>
            ) : who.requested || send.isSuccess ? (
              <p className="text-sm font-semibold text-accent">Request sent</p>
            ) : (
              <Button onClick={() => send.mutate(typed)} disabled={send.isPending}>
                <UserPlus className="size-4" />
                {send.isPending ? 'Sending…' : 'Send request'}
              </Button>
            )}
          </div>
        )}
        {who && !scanning && !who.is_you && !who.already_friends && (
          <p className="pt-2 text-xs text-faint">
            Being friends means you can battle each other, which compares your listening histories.
          </p>
        )}
        {send.isError && <Problem error={send.error} onRetry={() => send.mutate(typed)} />}
      </div>
    </SpotlightCard>
  )
}

/** Requests waiting for you (accept or decline), and the ones you've sent (cancel). */
function RequestsSection() {
  const requests = useRequests()
  const accept = useAcceptRequest()
  const drop = useDropRequest()
  const incoming = requests.data?.incoming ?? []
  const outgoing = requests.data?.outgoing ?? []
  if (!incoming.length && !outgoing.length) return null
  const busy = accept.isPending || drop.isPending
  return (
    <Section title={incoming.length ? `Requests (${incoming.length})` : 'Requests'}>
      <SpotlightCard className="p-2">
        <ul>
          {incoming.map((r) => (
            <li key={r.user_id} className="flex flex-wrap items-center gap-3 rounded-xl p-2">
              <Artwork name={r.display_name} round className="size-10 text-xs" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.display_name}</span>
                <span className="block text-xs text-muted">Wants to be friends</span>
              </span>
              <Button onClick={() => accept.mutate(r.user_id)} disabled={busy}>
                <Check className="size-4" />
                Accept
              </Button>
              <Button variant="glass" onClick={() => drop.mutate(r.user_id)} disabled={busy}>
                Decline
              </Button>
            </li>
          ))}
          {outgoing.map((r) => (
            <li key={r.user_id} className="flex items-center gap-3 rounded-xl p-2 opacity-80">
              <Artwork name={r.display_name} round className="size-10 text-xs" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.display_name}</span>
                <span className="block text-xs text-muted">Waiting for them to accept</span>
              </span>
              <Button variant="glass" onClick={() => drop.mutate(r.user_id)} disabled={busy}>
                Cancel
              </Button>
            </li>
          ))}
        </ul>
        {incoming.length > 0 && (
          <p className="px-2 pb-2 text-xs text-faint">
            Being friends means you can battle each other, which compares your listening histories.
          </p>
        )}
        {(accept.isError || drop.isError) && (
          <p className="px-2 pb-2 text-xs text-red-400">
            That didn’t work. Refresh and try again.
          </p>
        )}
      </SpotlightCard>
    </Section>
  )
}

function Leaderboard() {
  const board = useLeaderboard()
  const openFriend = useOpenFriend()
  const me = useMe()
  return (
    <Section title="This week">
      <SpotlightCard className="p-2">
        {board.isError ? (
          <Problem error={board.error} onRetry={() => board.refetch()} />
        ) : !board.data ? (
          <Skeleton className="h-40" />
        ) : (
          <ol aria-label="Minutes listened this week">
            {board.data.map((row) => (
              <LeaderItem key={row.user_id} row={row} onOpen={() => openFriend(row.user_id)} />
            ))}
          </ol>
        )}
        {me.data && !me.data.share_with_friends && (
          <p className="px-3 pt-1 pb-2 text-xs text-faint">
            Sharing is off in Settings, so only you see yourself here.
          </p>
        )}
      </SpotlightCard>
    </Section>
  )
}

function LeaderItem({ row, onOpen }: { row: LeaderRow; onOpen: () => void }) {
  const body = (
    <>
      <span
        className={cn(
          'w-6 text-center text-sm font-bold tabular',
          row.rank === 1 ? 'text-accent' : 'text-faint',
        )}
      >
        {row.rank}
      </span>
      <Artwork name={row.display_name} round className="size-10 text-xs" />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
        {row.is_you ? 'You' : row.display_name}
      </span>
      <Minutes value={row.minutes} hours={false} className="text-sm font-semibold" />
    </>
  )
  const className = 'flex w-full items-center gap-3 rounded-xl p-2 text-left'
  return (
    <li>
      {row.is_you ? (
        <div className={cn(className, 'bg-accent/10 ring-1 ring-accent/25')}>{body}</div>
      ) : (
        <button
          type="button"
          onClick={onOpen}
          className={cn(className, 'transition-colors hover:bg-white/5')}
        >
          {body}
        </button>
      )}
    </li>
  )
}

function FriendItem({ friend }: { friend: Friend }) {
  const openFriend = useOpenFriend()
  const body = (
    <>
      <Artwork name={friend.display_name} round className="size-12 text-sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{friend.display_name}</span>
        <span className="block text-xs text-muted">
          {friend.sharing ? (
            <>
              <Minutes value={friend.minutes_this_week ?? 0} hours={false} /> this week
            </>
          ) : (
            "Isn't sharing their stats"
          )}
        </span>
      </span>
      {friend.sharing && <ChevronRight className="size-4 text-faint" />}
    </>
  )
  const className = 'flex w-full items-center gap-3 rounded-xl p-2 text-left'
  return (
    <li>
      {friend.sharing ? (
        <button
          type="button"
          onClick={() => openFriend(friend.user_id)}
          className={cn(className, 'transition-colors hover:bg-white/5')}
        >
          {body}
        </button>
      ) : (
        <div className={cn(className, 'opacity-70')}>{body}</div>
      )}
    </li>
  )
}

function BattleCard() {
  const openBattle = useOpenBattle()
  const battles = useBattles()
  const waiting = battles.data?.battles.filter((b) => b.outcome === 'your_turn' && !b.opponent.is_bot).length
  return (
    <SpotlightCard className="flex flex-wrap items-center gap-4 p-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
        <Swords className="size-5" />
      </span>
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-bold">Battles</p>
        <p className="text-sm text-muted">
          {waiting
            ? `${waiting} ${waiting === 1 ? 'battle is' : 'battles are'} waiting for you to play.`
            : "Your listening against a friend's, or Average Joe's. Guess who wins each round."}
        </p>
      </div>
      <Button onClick={() => openBattle({})}>Battle</Button>
    </SpotlightCard>
  )
}

export function Friends() {
  const friends = useFriends()
  const none = friends.data?.length === 0
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
        <BlurText text="Friends" delay={0} />
      </h1>
      <BattleCard />
      <div className="grid gap-4 lg:grid-cols-2">
        <CodeCard first={none} />
        <AddCard />
      </div>
      <RequestsSection />
      {friends.isError ? (
        <Problem error={friends.error} onRetry={() => friends.refetch()} />
      ) : !friends.data ? (
        <Skeleton className="h-48" />
      ) : (
        !none && (
          <div className="grid gap-8 lg:grid-cols-2">
            <Leaderboard />
            <Section title={`Your friends (${friends.data.length})`}>
              <SpotlightCard className="p-2">
                <ul>
                  {friends.data.map((f) => (
                    <FriendItem key={f.user_id} friend={f} />
                  ))}
                </ul>
              </SpotlightCard>
            </Section>
          </div>
        )
      )}
    </div>
  )
}
