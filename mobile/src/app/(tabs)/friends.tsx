import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Artwork } from '@/components/artwork'
import { Card, Section } from '@/components/card'
import { Problem, Skeleton } from '@/components/states'
import { SITE_URL } from '@/lib/config'
import { minutes } from '@/lib/format'
import { useFriends, useInvite, useLeaderboard, useMe } from '@/lib/queries'
import type { Friend, LeaderRow } from '@/lib/types'
import { colors, space } from '@/theme'

// The web app's Friends tab (web/src/screens/Friends.tsx) on a phone. The invite goes out
// through the phone's share sheet; the link opens the web app, so friends don't need this app.

const openFriend = (userId: string) =>
  router.push({ pathname: '/friend/[id]', params: { id: userId } })

/** Your invite link, to send with the share sheet. Having the link is the approval. */
function InviteCard({ first }: { first: boolean }) {
  const invite = useInvite()
  const link = invite.data ? `${SITE_URL}/add/${invite.data}` : null
  const share = () => {
    if (link) Share.share({ message: `Be my friend on Stats: ${link}`, url: link }).catch(() => {})
  }
  return (
    <Card style={styles.invite}>
      <View style={styles.inviteHead}>
        <View style={styles.badge}>
          <Ionicons name="person-add" size={18} color={colors.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.inviteTitle}>{first ? 'Add your first friend' : 'Invite a friend'}</Text>
          <Text style={styles.small}>
            Send them your link. When they open it and tap Add, you’re friends: you’ll see each
            other’s top 10s and this week’s minutes, and how your tastes compare.
          </Text>
        </View>
      </View>
      {invite.isError ? (
        <Problem error={invite.error} onRetry={() => invite.refetch()} />
      ) : (
        <>
          <Text style={styles.link} selectable numberOfLines={1}>
            {link ?? 'Making your link…'}
          </Text>
          <Pressable
            onPress={share}
            disabled={!link}
            accessibilityRole="button"
            style={({ pressed }) => [styles.shareButton, pressed && styles.pressedButton]}
          >
            <Ionicons name="share-outline" size={18} color="#000" />
            <Text style={styles.shareLabel}>Share invite link</Text>
          </Pressable>
        </>
      )}
      <Text style={styles.tiny}>
        Links last 14 days. Anyone with yours can add you, so reset it in Settings if it ends up
        somewhere public.
      </Text>
    </Card>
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
  const insets = useSafeAreaInsets()
  const friends = useFriends()
  const none = friends.data?.length === 0
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
    >
      <Text style={styles.title} accessibilityRole="header">
        Friends
      </Text>
      <InviteCard first={none} />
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
  link: {
    color: colors.muted,
    fontSize: 13,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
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
})
