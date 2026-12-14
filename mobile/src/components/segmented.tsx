import { Pressable, StyleSheet, Text, View } from 'react-native'

import { colors } from '@/theme'

/** The web app's pill switch: one option picked, filled green. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <View style={styles.track} role="tablist">
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            role="tab"
            aria-selected={on}
            style={[styles.option, on && styles.on]}
          >
            <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    padding: 4,
    gap: 2,
  },
  option: { flex: 1, borderRadius: 999, paddingVertical: 8, alignItems: 'center' },
  on: { backgroundColor: colors.accent },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  labelOn: { color: '#000000' },
})
