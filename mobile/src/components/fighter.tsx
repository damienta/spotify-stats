import Ionicons from '@expo/vector-icons/Ionicons'
import { StyleSheet, Text, View } from 'react-native'

import { ApiError } from '@/lib/api'
import type { Opponent } from '@/lib/types'
import { colors } from '@/theme'

import { Artwork, initials } from './artwork'
import { Problem } from './states'

/** Someone's initials, or a robot for Average Joe, so he's never mistaken for a person. */
export function Fighter({
  who,
  size,
  rival,
}: {
  who: Pick<Opponent, 'display_name' | 'is_bot'>
  size: number
  /** On their half of a battle: orange like the half, not the app's green. */
  rival?: boolean
}) {
  if (!who.is_bot && !rival) return <Artwork name={who.display_name} size={size} round />
  return (
    <View style={[styles.bot, { width: size, height: size, borderRadius: size / 2 }]}>
      {who.is_bot ? (
        <Ionicons name="hardware-chip-outline" size={size / 2} color={colors.orange} />
      ) : (
        <Text style={[styles.initials, { fontSize: size / 3.2 }]}>{initials(who.display_name)}</Text>
      )}
    </View>
  )
}

/** Why a battle couldn't start. A 409 says so itself (stats still building, too few plays). */
export function BattleError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const said = error instanceof ApiError && error.status === 409 ? error.message : undefined
  return (
    <Problem
      error={error}
      message={said && `${said.charAt(0).toUpperCase()}${said.slice(1)}.`}
      onRetry={onRetry}
    />
  )
}

const styles = StyleSheet.create({
  initials: { color: colors.orange, fontWeight: '700' },
  bot: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(251,146,60,0.15)',
    borderColor: 'rgba(251,146,60,0.25)',
    borderWidth: 1,
  },
})
