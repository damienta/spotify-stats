import { Check, ChevronRight, Swords } from 'lucide-react'
import { useState } from 'react'

import { BattleError } from '@/components/BattleError'
import BlurText from '@/components/BlurText'
import { Fighter } from '@/components/Fighter'
import { Section } from '@/components/Section'
import { Segmented } from '@/components/Segmented'
import SpotlightCard from '@/components/SpotlightCard'
import { Problem, Skeleton } from '@/components/States'
import { Button } from '@/components/ui/button'
import { battleDate, useOpenBattle } from '@/lib/battles'
import { useBattles, useFriends, useMe, useStartBattle } from '@/lib/queries'
import type { BattleLength, BattleResult, Battles as BattlesData, Opponent } from '@/lib/types'
import { cn } from '@/lib/utils'

const JOE: Opponent = { user_id: null, display_name: 'Average Joe', is_bot: true }

function recordLine(who: Opponent, records: BattlesData['records'] | undefined) {
  const r = records?.find((x) => x.user_id === who.user_id)
  if (!r) return who.is_bot ? '' : 'No battles yet'
  return `You ${r.won} – ${r.lost} ${who.display_name}${r.drawn ? `, ${r.drawn} drawn` : ''}`
}

function OpponentItem({
  who,
  record,
  picked,
  onPick,
}: {
  who: Opponent
  record: string
  picked: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      className={cn(
        'glass flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-white/5',
        picked && 'bg-accent/10 ring-1 ring-accent',
      )}
    >
      <Fighter who={who} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{who.display_name}</span>
        <span className="block text-xs text-muted">
          {[who.is_bot && 'Bot · made-up listener', record].filter(Boolean).join(' · ')}
        </span>
      </span>
      {picked && <Check className="size-5 text-accent" />}
    </button>
  )
}

function PastItem({ battle }: { battle: BattleResult }) {
  const open = useOpenBattle()
  const { opponent, outcome, you_guessed: mine, they_guessed: theirs, length } = battle
  const score = opponent.is_bot ? `${mine} of ${length}` : `${mine} – ${theirs}`
  const result = {
    your_turn: 'Your turn',
    waiting: 'Waiting',
    won: `Won ${score}`,
    lost: `Lost ${score}`,
    drawn: `Draw ${score}`,
  }[outcome]
  return (
    <li>
      <button
        type="button"
        onClick={() => open({ id: battle.id })}
        className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/5"
      >
        <Fighter who={opponent} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{opponent.display_name}</span>
          <span className="block text-xs text-muted">{battleDate(battle.id)}</span>
        </span>
        <span
          className={cn(
            'text-sm font-bold tabular',
            outcome === 'won' && 'text-accent',
            outcome === 'waiting' && 'text-muted',
            outcome === 'your_turn' && 'rounded-full bg-accent px-3 py-1 text-black',
          )}
        >
          {result}
        </span>
        <ChevronRight className="size-4 text-faint" />
      </button>
    </li>
  )
}

/** Pick who and how many rounds, start a battle, or look back at old ones. */
export function Battles({ with: opponent }: { with?: string }) {
  const me = useMe()
  const friends = useFriends()
  const past = useBattles()
  const start = useStartBattle()
  const open = useOpenBattle()
  const [picked, setPicked] = useState<string | null>(opponent ?? null)
  const [length, setLength] = useState<BattleLength>(10)

  const sharing = me.data?.share_with_friends ?? true
  const people: Opponent[] = [
    ...(sharing ? (friends.data ?? []) : [])
      .filter((f) => f.sharing)
      .map((f) => ({ user_id: f.user_id, display_name: f.display_name, is_bot: false })),
    JOE,
  ]
  // The friend picked may have gone (removed, or stopped sharing).
  const chosen = people.find((p) => p.user_id === picked) ?? JOE
  const loading = friends.isPending || me.isPending

  return (
    <div className="space-y-8 pt-12 md:pt-0">
      <div className="space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          <BlurText text="Battles" delay={0} />
        </h1>
        <p className="text-sm text-muted">
          Guess whose listening wins each round. Real numbers, unkind comments.
        </p>
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="New battle">
          <SpotlightCard className="space-y-5 p-5">
            <div className="space-y-2">
              <p id="opponent" className="text-sm text-muted">
                Who are you up against?
              </p>
              {friends.isError ? (
                <Problem error={friends.error} onRetry={() => friends.refetch()} />
              ) : loading ? (
                <Skeleton className="h-32" />
              ) : (
                <div role="group" aria-labelledby="opponent" className="space-y-2">
                  {people.map((p) => (
                    <OpponentItem
                      key={p.user_id ?? 'bot'}
                      who={p}
                      record={recordLine(p, past.data?.records)}
                      picked={p === chosen}
                      onPick={() => setPicked(p.user_id)}
                    />
                  ))}
                </div>
              )}
              {!sharing && (
                <p className="text-xs text-faint">
                  Sharing is off in Settings, so you can only battle Average Joe.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-sm text-muted">How many rounds?</p>
              <Segmented<'5' | '10' | '15'>
                value={`${length}`}
                onChange={(v) => setLength(Number(v) as BattleLength)}
                options={[
                  { value: '5', label: '5' },
                  { value: '10', label: '10' },
                  { value: '15', label: '15' },
                ]}
              />
            </div>
            <Button
              size="lg"
              className="w-full"
              disabled={start.isPending || loading}
              onClick={() =>
                start.mutate(
                  { friendId: chosen.user_id, rounds: length },
                  { onSuccess: (b) => open({ id: b.id }) },
                )
              }
            >
              <Swords className="size-5" />
              {start.isPending ? 'Digging through your plays…' : 'Start battle'}
            </Button>
            {start.isError && <BattleError error={start.error} />}
          </SpotlightCard>
        </Section>

        <Section title="Past battles">
          <SpotlightCard className="p-2">
            {past.isError ? (
              <Problem error={past.error} onRetry={() => past.refetch()} />
            ) : !past.data ? (
              <Skeleton className="h-40" />
            ) : past.data.battles.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                None yet. Average Joe is free whenever you are.
              </p>
            ) : (
              <ul>
                {past.data.battles.map((b) => (
                  <PastItem key={b.id} battle={b} />
                ))}
              </ul>
            )}
          </SpotlightCard>
        </Section>
      </div>
    </div>
  )
}
