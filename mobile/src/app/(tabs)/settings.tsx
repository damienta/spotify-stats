import { router, useScrollToTop } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { type ComponentProps, type ReactNode, useRef, useState } from 'react'
import {
  Linking,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Card, Section } from '@/components/card'
import { Segmented } from '@/components/segmented'
import { deleteAccount } from '@/lib/api'
import { SITE_URL } from '@/lib/config'
import { useMe, useResetCode, useSetSharing } from '@/lib/queries'
import { logout, useSession } from '@/lib/session'
import {
  CITIES,
  type Contrast,
  setContrast,
  type TimeUnit,
  updateSettings,
  useSettings,
} from '@/lib/settings'
import { colors, space } from '@/theme'

// The web app's Settings (web/src/screens/Settings.tsx), less what the phone does itself:
// text size follows the phone's own setting, and reduced motion follows the phone's too.

type IconName = ComponentProps<typeof Ionicons>['name']

/** A setting: its name and a line about it, with the control underneath. */
function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View>
        <Text style={styles.label}>{label}</Text>
        {hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
      {children}
    </View>
  )
}

function Button({
  title,
  icon,
  onPress,
  danger,
  disabled,
}: {
  title: string
  icon?: IconName
  onPress: () => void
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.pressed]}
      hitSlop={6}
    >
      {icon && <Ionicons name={icon} size={16} color={danger ? colors.danger : colors.text} />}
      <Text style={[styles.buttonText, danger && styles.danger]}>{title}</Text>
    </Pressable>
  )
}

const openSite = (path: string) => () => Linking.openURL(`${SITE_URL}${path}`)

function FriendsSettings() {
  const me = useMe()
  const sharing = useSetSharing()
  const reset = useResetCode()
  // Show the change straight away; it goes back if saving fails.
  const share = sharing.isPending ? sharing.variables : (me.data?.share_with_friends ?? true)
  return (
    <Section title="Friends">
      <Card style={styles.card}>
        <Row
          label="Share my listening with friends"
          hint={
            sharing.isError
              ? "That didn't save. Try again."
              : 'Your top 10s, minutes this week, streak and battles. Off hides all of it from friends, and you from their leaderboards.'
          }
        >
          <Segmented<'on' | 'off'>
            value={share ? 'on' : 'off'}
            onChange={(v) => sharing.mutate(v === 'on')}
            options={[
              { value: 'on', label: 'On' },
              { value: 'off', label: 'Off' },
            ]}
          />
        </Row>
        <Row label="Friend code" hint="Gives you a new code. Your old one stops working.">
          {reset.isSuccess ? (
            <Text style={styles.done}>New code: {reset.data.code}</Text>
          ) : (
            <Button
              title={reset.isPending ? 'Resetting…' : 'New code'}
              icon="refresh"
              onPress={() => reset.mutate()}
              disabled={reset.isPending}
            />
          )}
        </Row>
      </Card>
    </Section>
  )
}

function DeleteAccount() {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const remove = async () => {
    setDeleting(true)
    setError(null)
    try {
      await deleteAccount()
    } catch {
      setError("Your data couldn't be deleted. Try again in a minute.")
      setDeleting(false)
    }
  }
  if (!confirming) {
    return (
      <Button
        title="Delete my data"
        icon="trash-outline"
        onPress={() => setConfirming(true)}
        danger
      />
    )
  }
  return (
    <View style={styles.confirm} accessibilityRole="alert">
      <Text style={styles.label}>Delete everything?</Text>
      <Text style={styles.hint}>
        This removes your account, every play we’ve stored, all your stats and your friendships.
        It can’t be undone. You can log in again later, but your history starts from scratch.
      </Text>
      {error && <Text style={styles.danger}>{error}</Text>}
      <View style={styles.buttons}>
        <Pressable
          onPress={remove}
          disabled={deleting}
          accessibilityRole="button"
          style={styles.dangerButton}
        >
          <Text style={styles.dangerButtonText}>
            {deleting ? 'Deleting…' : 'Delete everything'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setConfirming(false)}
          disabled={deleting}
          accessibilityRole="button"
          style={styles.cancel}
        >
          <Text style={styles.buttonText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  )
}

export default function Settings() {
  // Tapping this tab again while you're on it scrolls back to the top.
  const scroller = useRef<ScrollViewInstance>(null)
  useScrollToTop(scroller)
  const insets = useSafeAreaInsets()
  const settings = useSettings()
  const session = useSession()
  const me = useMe()
  const demo = session.status === 'demo'

  return (
    <ScrollView
      ref={scroller}
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
    >
      <Text style={styles.title} accessibilityRole="header">
        Settings
      </Text>

      <Section title="Display">
        <Card style={styles.card}>
          <Row label="Show time in" hint="Minutes, like Spotify Wrapped, or hours and minutes.">
            <Segmented<TimeUnit>
              value={settings.time}
              onChange={(time) => updateSettings({ time })}
              options={[
                { value: 'minutes', label: 'Minutes' },
                { value: 'hours', label: 'Hours' },
              ]}
            />
          </Row>
          <Row label="Home city" hint="Gigs shows dates here first.">
            <View style={styles.chips}>
              {CITIES.map((c) => {
                const on = settings.city === c
                return (
                  <Pressable
                    key={c}
                    onPress={() => updateSettings({ city: c })}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{c}</Text>
                  </Pressable>
                )
              })}
            </View>
          </Row>
          <Row
            label="High contrast"
            hint="Brighter grey text and borders. The app reloads to apply it."
          >
            <Segmented<Contrast>
              value={settings.contrast}
              onChange={(contrast) => setContrast(contrast)}
              options={[
                { value: 'normal', label: 'Off' },
                { value: 'high', label: 'On' },
              ]}
            />
          </Row>
          <Text style={styles.hint}>
            Text size and reduced motion follow your phone’s own settings.
          </Text>
        </Card>
      </Section>

      <FriendsSettings />

      <Section title="Listening history">
        <Card style={styles.card}>
          <Row
            label="Import your history"
            hint="Add every year from your Spotify export, not only what the app has seen."
          >
            <Button title="Import" icon="cloud-upload-outline" onPress={() => router.push('/import')} />
          </Row>
        </Card>
      </Section>

      <Section title="Account">
        <Card style={styles.card}>
          <Row
            label={demo ? 'Demo' : 'Logged in as'}
            hint={demo ? 'Made-up listening, nothing real.' : (me.data?.display_name ?? '…')}
          >
            <Button
              title={demo ? 'Leave demo' : 'Log out'}
              icon="log-out-outline"
              onPress={logout}
            />
          </Row>
          {!demo && (
            <Row label="Spotify access" hint="Stop this app reading your Spotify, on Spotify's site.">
              <Button
                title="Manage apps"
                icon="open-outline"
                onPress={() => Linking.openURL('https://www.spotify.com/account/apps/')}
              />
            </Row>
          )}
          <Row label="Privacy and terms" hint="What we keep about you, and the rules.">
            <View style={styles.buttons}>
              <Button title="Privacy" onPress={openSite('/privacy')} />
              <Button title="Terms" onPress={openSite('/terms')} />
            </View>
          </Row>
          {!demo && (
            <Row
              label="Delete my data"
              hint="Your account, plays and stats, from everywhere we store them."
            >
              <DeleteAccount />
            </Row>
          )}
        </Card>
      </Section>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: space.section, paddingBottom: 48 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800' },
  card: { gap: 22, padding: 18 },
  row: { gap: 10 },
  label: { color: colors.text, fontSize: 15, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 13, marginTop: 2 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  pressed: { opacity: 0.6 },
  buttonText: { color: colors.text, fontWeight: '700' },
  danger: { color: colors.danger, fontWeight: '700' },
  done: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  buttons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  confirm: {
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.4)',
    backgroundColor: 'rgba(239,68,68,0.1)',
    padding: 16,
  },
  dangerButton: {
    backgroundColor: '#ef4444',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  dangerButtonText: { color: '#fff', fontWeight: '700' },
  cancel: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: '#000' },
})
