import Ionicons from '@expo/vector-icons/Ionicons'
import type { ComponentProps } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'

import { colors } from '@/theme'

/** The big green button. */
export function Button({
  label,
  icon,
  onPress,
  disabled,
}: {
  label: string
  icon?: ComponentProps<typeof Ionicons>['name']
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dim]}
    >
      {icon && <Ionicons name={icon} size={18} color="#000" />}
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  dim: { opacity: 0.7 },
  label: { color: '#000', fontSize: 16, fontWeight: '700' },
})
