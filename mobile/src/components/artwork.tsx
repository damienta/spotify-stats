import { Image } from 'expo-image'
import { StyleSheet, Text, View } from 'react-native'

import { type Find, usePicture } from '@/lib/pictures'
import { colors, radius } from '@/theme'

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')

/**
 * A cover or artist photo from Spotify's image servers, cached on the phone by expo-image.
 * Without a picture (demo mode, or not looked up yet) it shows initials, like the web app.
 * With `find`, a row the hourly job hasn't pictured yet asks for its picture (lib/pictures).
 */
export function Artwork({
  src,
  name,
  size,
  round,
  find,
  blur,
}: {
  src?: string | null
  name: string
  size: number
  round?: boolean
  find?: Find
  /** Blurred, but a fan should still recognise them: a battle's mystery artist. */
  blur?: boolean
}) {
  const found = usePicture(find, src, true)
  src = src || found.data?.image
  const shape = { width: size, height: size, borderRadius: round ? size / 2 : radius.art }
  if (src) {
    return <Image source={src} style={shape} contentFit="cover" blurRadius={blur ? 16 : 0} transition={200} accessible={false} />
  }
  return (
    <View style={[styles.fallback, shape]}>
      <Text style={[styles.initials, { fontSize: Math.max(11, size / 3.2) }]}>{initials(name)}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  fallback: { backgroundColor: '#1f3a29', alignItems: 'center', justifyContent: 'center' },
  initials: { color: colors.accentBright, fontWeight: '700' },
})
