// Import your whole Spotify history on the phone, like the web app's Import page
// (web/src/screens/Import.tsx): ask Spotify for it, pick the zip, and it's added to your stats.

import Ionicons from '@expo/vector-icons/Ionicons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as DocumentPicker from 'expo-document-picker'
import { router } from 'expo-router'
import { type ReactNode, useEffect, useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Card } from '@/components/card'
import { count } from '@/lib/format'
import { type History, importStatus, readHistory, uploadHistory } from '@/lib/history'
import { colors, space } from '@/theme'

type Stage =
  | { name: 'waiting' }
  | { name: 'reading' }
  | { name: 'ready'; history: History }
  | { name: 'uploading'; history: History; progress: number }
  | { name: 'adding'; history: History }
  | { name: 'done'; history: History }
  | { name: 'failed'; message: string }

const PRIVACY_PAGE = 'https://www.spotify.com/account/privacy/'
const year = (iso: string | null) => iso?.slice(0, 4) ?? ''
const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'))

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: ReactNode }) {
  return (
    <View style={styles.step}>
      <View style={[styles.number, done && styles.numberDone]}>
        {done ? (
          <Ionicons name="checkmark" size={16} color="#000" />
        ) : (
          <Text style={styles.numberText}>{n}</Text>
        )}
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle} accessibilityRole="header">
          {title}
        </Text>
        {children}
      </View>
    </View>
  )
}

function Button({
  title,
  icon,
  onPress,
  disabled,
  glass,
}: {
  title: string
  icon: React.ComponentProps<typeof Ionicons>['name']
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
        styles.button,
        glass && styles.glass,
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={18} color={glass ? colors.text : '#000'} />
      <Text style={[styles.buttonText, glass && styles.glassText]}>{title}</Text>
    </Pressable>
  )
}

export default function Import() {
  const insets = useSafeAreaInsets()
  const client = useQueryClient()
  const [current, setStage] = useState<Stage>({ name: 'waiting' })

  // While the stats job adds it: check every 5 seconds until nothing is waiting.
  const status = useQuery({
    queryKey: ['import-status'],
    queryFn: importStatus,
    enabled: current.name === 'adding',
    refetchInterval: (query) => (query.state.data?.waiting === 0 ? false : 5000),
  })
  const added = current.name === 'adding' && status.data?.waiting === 0
  const stage: Stage = added ? { name: 'done', history: current.history } : current
  useEffect(() => {
    // Everything is about to be different: fetch it all again.
    if (added) void client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'import-status' })
  }, [added, client])

  const pick = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['application/zip', 'application/json', 'application/octet-stream'],
      multiple: true,
      copyToCacheDirectory: true,
    })
    if (picked.canceled || !picked.assets.length) return
    setStage({ name: 'reading' })
    try {
      const history = await readHistory(picked.assets.map((a) => ({ uri: a.uri, name: a.name })))
      setStage(
        history.plays.length
          ? { name: 'ready', history }
          : {
              name: 'failed',
              message: 'No plays found. Pick the zip Spotify sent you, or the Streaming_History_Audio files from it.',
            },
      )
    } catch {
      setStage({ name: 'failed', message: 'That file couldn’t be read. Is it the zip Spotify sent?' })
    }
  }

  const upload = async (history: History) => {
    setStage({ name: 'uploading', history, progress: 0 })
    try {
      await uploadHistory(history.plays, (progress) => setStage({ name: 'uploading', history, progress }))
      setStage({ name: 'adding', history })
    } catch {
      setStage({ name: 'failed', message: 'The upload stopped. Check your connection and try again.' })
    }
  }

  const history = 'history' in stage ? stage.history : null
  const picked = history !== null
  const sent = ['adding', 'done'].includes(stage.name)

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
    >
      <Pressable onPress={back} accessibilityRole="button" hitSlop={10} style={styles.back}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
        <Text style={styles.backLabel}>Back</Text>
      </Pressable>
      <Text style={styles.title} accessibilityRole="header">
        Import your history
      </Text>
      <Text style={styles.lead}>
        The app only sees what you’ve played since you joined. Your Spotify export goes back to
        your first play, so every year shows up in your stats.
      </Text>

      <Card style={styles.card}>
        <Step n={1} title="Ask Spotify for it" done={picked}>
          <Text style={styles.small}>
            On Spotify’s privacy page, tick “Extended streaming history” and request it. Spotify
            emails a zip, which can take a few days.
          </Text>
          <Button title="Open Spotify’s privacy page" icon="open-outline" glass onPress={() => Linking.openURL(PRIVACY_PAGE)} />
        </Step>

        <Step n={2} title="Pick the zip" done={picked}>
          <Text style={styles.small}>
            Save the zip from the email to your phone, then pick it here. Only the songs you
            played, when, and for how long are kept; nothing else leaves your phone.
          </Text>
          {stage.name === 'reading' ? (
            <Text style={styles.status} accessibilityLiveRegion="polite">
              Reading…
            </Text>
          ) : (
            <Button
              title={picked ? 'Pick a different file' : 'Pick the zip'}
              icon="document-attach-outline"
              glass={picked}
              onPress={pick}
              disabled={['uploading', 'adding'].includes(stage.name)}
            />
          )}
          {history && (
            <Text style={styles.found}>
              <Text style={styles.strong}>{count(history.plays.length)} plays</Text> found,{' '}
              {year(history.first)} to {year(history.last)}.
            </Text>
          )}
          {stage.name === 'failed' && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {stage.message}
            </Text>
          )}
        </Step>

        <Step n={3} title="Add it to your stats" done={stage.name === 'done'}>
          {stage.name === 'ready' && (
            <Button title="Upload" icon="cloud-upload-outline" onPress={() => upload(stage.history)} />
          )}
          {stage.name === 'uploading' && (
            <View style={styles.progress} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(stage.progress * 100) }}>
              <View style={[styles.bar, { width: `${Math.round(stage.progress * 100)}%` }]} />
            </View>
          )}
          {stage.name === 'adding' && (
            <Text style={styles.status} accessibilityLiveRegion="polite">
              Uploaded. Adding it to your stats; this takes a minute or two.
            </Text>
          )}
          {stage.name === 'done' && (
            <Text style={styles.status} accessibilityLiveRegion="polite">
              Done. Your stats now go back to {year(stage.history.first)}.
            </Text>
          )}
          {!sent && stage.name !== 'ready' && stage.name !== 'uploading' && (
            <Text style={styles.small}>Plays you already have aren’t counted twice.</Text>
          )}
        </Step>
      </Card>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.page, gap: 16, paddingBottom: 40 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backLabel: { color: colors.text, fontSize: 16 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800' },
  lead: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  card: { padding: 18, gap: 4 },
  step: { flexDirection: 'row', gap: 14, paddingVertical: 14 },
  number: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(29,185,84,0.15)',
  },
  numberDone: { backgroundColor: colors.accent },
  numberText: { color: colors.accent, fontWeight: '700' },
  stepBody: { flex: 1, gap: 10 },
  stepTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  small: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  found: { color: colors.text, fontSize: 14 },
  strong: { fontWeight: '700' },
  status: { color: colors.text, fontSize: 14 },
  error: { color: colors.danger, fontSize: 14 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.accent,
  },
  buttonText: { color: '#000', fontWeight: '700', fontSize: 15 },
  glass: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
  glassText: { color: colors.text },
  pressed: { opacity: 0.7 },
  progress: { height: 8, borderRadius: 4, backgroundColor: colors.card, overflow: 'hidden' },
  bar: { height: 8, backgroundColor: colors.accent },
})
