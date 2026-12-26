import Ionicons from '@expo/vector-icons/Ionicons'
import * as Clipboard from 'expo-clipboard'
import { router, useScrollToTop } from 'expo-router'
import { type ComponentProps, useRef, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Artwork } from '@/components/artwork'
import { Card, Section } from '@/components/card'
import { QrCode, Scanner } from '@/components/friend-code'
import { Problem, Skeleton } from '@/components/states'
import { ApiError } from '@/lib/api'
import { openBattles } from '@/lib/battles'
import { minutes } from '@/lib/format'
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
import { useRefresh } from '@/lib/refresh'
import { colors, space } from '@/theme'

// The web app's Friends tab (web/src/screens/Friends.tsx) on a phone: your friend code and
// its QR code, adding a friend by typing or scanning theirs, and requests to accept.

const openFriend = (userId: string) =>
  router.push({ pathname: '/friend/[id]', params: { id: userId } })

/** The way into battles, and how many are waiting for you. */
function BattleCard() {
  const battles = useBattles()
  const waiting = battles.data?.battles.filter(
    (b) => b.outcome === 'your_turn' && !b.opponent.is_bot,
  ).length
  return (
    <Card style={styles.battles}>
      <View style={styles.badge}>
        <Ionicons name="flash" size={20} color={colors.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.inviteTitle}>Battles</Text>
        <Text style={styles.small}>
          {waiting
            ? `${waiting} ${waiting === 1 ? 'battle is' : 'battles are'} waiting for you to play.`
            : "Your listening against a friend's, or Average Joe's. Guess who wins each round."}
        </Text>
      </View>
      <SmallButton label="Battle" onPress={() => openBattles()} />
    </Card>
  )
}

/** Your friend code, big enough to read out, with a QR code for someone next to you. */
function CodeCard({ first }: { first: boolean }) {
  const code = useFriendCode()
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState(false)
  const copy = async () => {
    if (!code.data) return
    await Clipboard.setStringAsync(code.data)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <Card style={styles.invite}>
      <View style={styles.inviteHead}>
        <View style={styles.badge}>
          <Ionicons name="person-add" size={18} color={colors.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.inviteTitle}>{first ? 'Add your first friend' : 'Your friend code'}</Text>
          <Text style={styles.small}>
            Friends type it in, or scan it, to send you a request. You choose who to accept, then
            you see each other’s top 10s, this week’s minutes and how your tastes compare, and can
            battle each other.
          </Text>
        </View>
      </View>
      {code.isError ? (
        <Problem error={code.error} onRetry={() => code.refetch()} />
      ) : (
        <>
          <Text
            style={styles.code}
            selectable
            accessibilityLabel={code.data ? `Your friend code: ${code.data.split('').join(' ')}` : undefined}
          >
            {code.data ?? '····-····'}
          </Text>
          <View style={styles.buttons}>
            <Pressable
              onPress={copy}
              disabled={!code.data}
              accessibilityRole="button"
              style={({ pressed }) => [styles.shareButton, styles.grow, pressed && styles.pressedButton]}
            >
              <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={18} color="#000" />
              <Text style={styles.shareLabel}>{copied ? 'Copied' : 'Copy'}</Text>
            </Pressable>
            <Pressable
              onPress={() => setQr(!qr)}
              disabled={!code.data}
              accessibilityRole="button"
              accessibilityState={{ expanded: qr }}
              style={({ pressed }) => [styles.glassButton, styles.grow, pressed && styles.pressed]}
            >
              <Ionicons name="qr-code-outline" size={18} color={colors.text} />
              <Text style={styles.glassLabel}>{qr ? 'Hide QR code' : 'Show QR code'}</Text>
            </Pressable>
          </View>
          {qr && code.data && <QrCode code={code.data} size={220} />}
        </>
      )}
      <Text style={styles.tiny}>
        A code only lets someone ask. If it ends up somewhere public, get a new one in Settings.
      </Text>
    </Card>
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
  const scanned = (code: string) => {
    setScanning(false)
    setTyped(code)
    find(code)
  }
  const who = preview.data
  const notFound = preview.error instanceof ApiError && preview.error.status === 404
  return (
    <Card style={styles.invite}>
      <Text style={styles.inviteTitle}>Add a friend</Text>
      <TextInput
        value={typed}
        onChangeText={(t) => {
          setTyped(t)
          preview.reset()
        }}
        onSubmitEditing={() => find(typed)}
        placeholder="ABCD-2345"
        placeholderTextColor={colors.faint}
        accessibilityLabel="Your friend's code"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="search"
        maxLength={20}
        style={styles.input}
      />
      <View style={styles.buttons}>
        <Pressable
          onPress={() => find(typed)}
          disabled={!typed.trim() || preview.isPending}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.shareButton,
            styles.grow,
            (pressed || !typed.trim()) && styles.pressedButton,
          ]}
        >
          <Ionicons name="search" size={18} color="#000" />
          <Text style={styles.shareLabel}>{preview.isPending ? 'Finding…' : 'Find'}</Text>
        </Pressable>
        <Pressable
          onPress={() => setScanning(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.glassButton, styles.grow, pressed && styles.pressed]}
        >
          <Ionicons name="scan-outline" size={18} color={colors.text} />
          <Text style={styles.glassLabel}>Scan</Text>
        </Pressable>
      </View>
      <Scanner visible={scanning} onCode={scanned} onClose={() => setScanning(false)} />

      {notFound && (
        <Text style={styles.small}>No one has that code. Check it with your friend.</Text>
      )}
      {preview.isError && !notFound && <Problem error={preview.error} onRetry={() => find(typed)} />}
      {who && (
        <View style={styles.found}>
          <Artwork name={who.display_name} size={44} round />
          <Text style={[styles.strong, styles.flex]} numberOfLines={1}>
            {who.is_you ? 'That’s your own code' : who.display_name}
          </Text>
          {who.is_you ? null : who.already_friends || accept.isSuccess ? (
            <Text style={styles.done}>You’re friends</Text>
          ) : who.requested_you ? (
            <SmallButton
              label="Accept"
              icon="checkmark"
              onPress={() => accept.mutate(who.user_id)}
              disabled={accept.isPending}
            />
          ) : who.requested || send.isSuccess ? (
            <Text style={styles.done}>Request sent</Text>
          ) : (
            <SmallButton
              label={send.isPending ? 'Sending…' : 'Send request'}
              icon="person-add-outline"
              onPress={() => send.mutate(typed)}
              disabled={send.isPending}
            />
          )}
        </View>
      )}
      {who && !who.is_you && !who.already_friends && (
        <Text style={styles.small}>
          Being friends means you can battle each other, which compares your listening histories.
        </Text>
      )}
      {send.isError && <Problem error={send.error} onRetry={() => send.mutate(typed)} />}
    </Card>
  )
}

function SmallButton({
  label,
  icon,
  onPress,
  disabled,
  glass,
}: {
  label: string
  icon?: ComponentProps<typeof Ionicons>['name']
  onPress: () => void
  disabled?: boolean
  glass?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.smallButton,
        glass ? styles.smallGlass : styles.smallGreen,
        (pressed || disabled) && styles.pressedButton,
      ]}
    >
      {icon && <Ionicons name={icon} size={15} color={glass ? colors.text : '#000'} />}
      <Text style={glass ? styles.smallGlassText : styles.smallGreenText}>{label}</Text>
    </Pressable>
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
      <Card style={styles.list}>
        {incoming.map((r) => (
          <View key={r.user_id} style={styles.row}>
            <Artwork name={r.display_name} size={40} round />
            <View style={styles.flex}>
              <Text style={styles.strong} numberOfLines={1}>
                {r.display_name}
              </Text>
              <Text style={styles.small}>Wants to be friends</Text>
            </View>
            <SmallButton label="Accept" icon="checkmark" onPress={() => accept.mutate(r.user_id)} disabled={busy} />
            <SmallButton label="Decline" glass onPress={() => drop.mutate(r.user_id)} disabled={busy} />
          </View>
        ))}
        {outgoing.map((r) => (
          <View key={r.user_id} style={[styles.row, styles.dim]}>
            <Artwork name={r.display_name} size={40} round />
            <View style={styles.flex}>
              <Text style={styles.strong} numberOfLines={1}>
                {r.display_name}
              </Text>
              <Text style={styles.small}>Waiting for them to accept</Text>
            </View>
            <SmallButton label="Cancel" glass onPress={() => drop.mutate(r.user_id)} disabled={busy} />
          </View>
        ))}
        {incoming.length > 0 && (
          <Text style={styles.small}>
            Being friends means you can battle each other, which compares your listening histories.
          </Text>
        )}
        {(accept.isError || drop.isError) && (
          <Text style={styles.error}>That didn’t work. Pull down and try again.</Text>
        )}
      </Card>
    </Section>
  )
}

function LeaderItem({ row }: { row: LeaderRow }) {
  const body = (
    <>
      <Text style={[styles.rank, row.rank === 1 && styles.rankFirst]}>{row.rank}</Text>
      <Artwork name={row.display_name} size={40} round />
      <Text style={[styles.strong, styles.flex]} numberOfLines={1}>
        {row.is_you ? 'You' : row.display_name}
      </Text>
      <Text style={styles.minutes}>{minutes(row.minutes)}</Text>
    </>
  )
  if (row.is_you) return <View style={[styles.row, styles.you]}>{body}</View>
  return (
    <Pressable
      onPress={() => openFriend(row.user_id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  )
}

function Leaderboard() {
  const board = useLeaderboard()
  const me = useMe()
  return (
    <Section title="This week">
      <Card style={styles.list}>
        {board.isError ? (
          <Problem error={board.error} onRetry={() => board.refetch()} />
        ) : !board.data ? (
          <Skeleton height={160} />
        ) : (
          board.data.map((row) => <LeaderItem key={row.user_id} row={row} />)
        )}
        {me.data && !me.data.share_with_friends && (
          <Text style={[styles.tiny, styles.note]}>
            Sharing is off in Settings, so only you see yourself here.
          </Text>
        )}
      </Card>
    </Section>
  )
}

function FriendItem({ friend }: { friend: Friend }) {
  const body = (
    <>
      <Artwork name={friend.display_name} size={48} round />
      <View style={styles.flex}>
        <Text style={styles.strong} numberOfLines={1}>
          {friend.display_name}
        </Text>
        <Text style={styles.small}>
          {friend.sharing
            ? `${minutes(friend.minutes_this_week ?? 0)} this week`
            : "Isn't sharing their stats"}
        </Text>
      </View>
      {friend.sharing && <Ionicons name="chevron-forward" size={16} color={colors.faint} />}
    </>
  )
  if (!friend.sharing) return <View style={[styles.row, styles.dim]}>{body}</View>
  return (
    <Pressable
      onPress={() => openFriend(friend.user_id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  )
}

export default function Friends() {
  // Tapping this tab again while you're on it scrolls back to the top.
  const scroller = useRef<ScrollViewInstance>(null)
  useScrollToTop(scroller)
  const { refreshing, refresh } = useRefresh()
  const insets = useSafeAreaInsets()
  const friends = useFriends()
  const none = friends.data?.length === 0
  return (
    <ScrollView
      ref={scroller}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />
      }
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
    >
      <Text style={styles.title} accessibilityRole="header">
        Friends
      </Text>
      <BattleCard />
      <CodeCard first={none} />
      <AddCard />
      <RequestsSection />
      {friends.isError ? (
        <Problem error={friends.error} onRetry={() => friends.refetch()} />
      ) : !friends.data ? (
        <Skeleton height={200} />
      ) : (
        !none && (
          <>
            <Leaderboard />
            <Section title={`Your friends (${friends.data.length})`}>
              <Card style={styles.list}>
                {friends.data.map((f) => (
                  <FriendItem key={f.user_id} friend={f} />
                ))}
              </Card>
            </Section>
          </>
        )
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: space.section, paddingBottom: 40 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800' },
  invite: { gap: 14, padding: 18 },
  battles: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18 },
  inviteHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(29,185,84,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingVertical: 12,
  },
  pressedButton: { opacity: 0.8 },
  shareLabel: { color: '#000', fontSize: 15, fontWeight: '700' },
  list: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 12 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.05)' },
  you: {
    backgroundColor: 'rgba(29,185,84,0.1)',
    borderColor: 'rgba(29,185,84,0.25)',
    borderWidth: 1,
  },
  dim: { opacity: 0.7 },
  rank: {
    width: 22,
    textAlign: 'center',
    color: colors.faint,
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rankFirst: { color: colors.accent },
  minutes: { color: colors.text, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  flex: { flex: 1, minWidth: 0 },
  strong: { color: colors.text, fontSize: 15, fontWeight: '700' },
  small: { color: colors.muted, fontSize: 13 },
  tiny: { color: colors.faint, fontSize: 12 },
  note: { paddingHorizontal: 10, paddingVertical: 6 },
  code: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: 4,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  buttons: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  glassButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
    paddingVertical: 12,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  glassLabel: { color: colors.text, fontSize: 15, fontWeight: '700' },
  input: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 3,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  found: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
  },
  done: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  smallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  smallGreen: { backgroundColor: colors.accent },
  smallGreenText: { color: '#000', fontSize: 13, fontWeight: '700' },
  smallGlass: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
  smallGlassText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 12, padding: 8 },
})
