// Friend codes as QR codes on the phone, like the web app's (web/src/components/FriendCode.tsx):
// showing yours, and scanning a friend's with the camera. The QR holds the code with a prefix
// (stats-friend:ABCD-2345), never a link, so other QR codes are ignored.

import Ionicons from '@expo/vector-icons/Ionicons'
import { CameraView, useCameraPermissions } from 'expo-camera'
import QRCode from 'qrcode'
import { useRef, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path, Rect } from 'react-native-svg'

import { colors } from '@/theme'

const PREFIX = 'stats-friend:'

/** The friend code in a scanned QR code, or null if it's some other QR code. */
export function codeFromQr(text: string): string | null {
  return text.startsWith(PREFIX) ? text.slice(PREFIX.length).trim() : null
}

/** Your code as a QR code, black on white with a quiet border, drawn as one SVG path. */
export function QrCode({ code, size = 200 }: { code: string; size?: number }) {
  const qr = QRCode.create(`${PREFIX}${code}`, { errorCorrectionLevel: 'M' })
  const count = qr.modules.size
  const margin = 2
  const total = count + margin * 2
  let path = ''
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (qr.modules.get(x, y)) path += `M${x + margin} ${y + margin}h1v1h-1z`
    }
  }
  return (
    <View
      style={styles.qrBox}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`QR code for friend code ${code}`}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
        <Rect width={total} height={total} fill="#fff" />
        <Path d={path} fill="#000" />
      </Svg>
    </View>
  )
}

/**
 * The camera, full screen, looking for a friend code. Asks for camera access the first time;
 * if it's refused, says so and you type the code instead.
 */
export function Scanner({
  visible,
  onCode,
  onClose,
}: {
  visible: boolean
  onCode: (code: string) => void
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()
  const [permission, requestPermission] = useCameraPermissions()
  const [other, setOther] = useState(false)
  // The camera reports the same code many times a second: act on the first only.
  const done = useRef(false)

  const scanned = ({ data }: { data: string }) => {
    if (done.current) return
    const code = codeFromQr(data)
    if (!code) {
      setOther(true)
      return
    }
    done.current = true
    onCode(code)
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onShow={() => {
        done.current = false
        setOther(false)
        if (permission && !permission.granted && permission.canAskAgain) requestPermission()
      }}
      onRequestClose={onClose}
    >
      <View style={[styles.scanner, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.scannerHead}>
          <Text style={styles.scannerTitle}>Scan a friend code</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
            <Ionicons name="close" size={28} color={colors.text} />
          </Pressable>
        </View>
        {!permission ? null : permission.granted ? (
          <View style={styles.cameraBox}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={visible ? scanned : undefined}
            />
            <View pointerEvents="none" style={styles.aim} />
          </View>
        ) : (
          <View style={styles.noCamera}>
            <Text style={styles.small}>
              Stats needs the camera to scan a QR code. You can type the code instead.
            </Text>
            {permission.canAskAgain && (
              <Pressable onPress={requestPermission} style={styles.allow} accessibilityRole="button">
                <Text style={styles.allowText}>Allow camera</Text>
              </Pressable>
            )}
          </View>
        )}
        <Text style={styles.hint} accessibilityLiveRegion="polite">
          {other ? 'That QR code isn’t a friend code.' : 'Point the camera at their friend code.'}
        </Text>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  qrBox: { backgroundColor: '#fff', borderRadius: 16, padding: 8, alignSelf: 'center' },
  scanner: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, gap: 16 },
  scannerHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scannerTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  cameraBox: {
    flex: 1,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aim: {
    width: '70%',
    aspectRatio: 1,
    borderWidth: 3,
    borderColor: colors.accent,
    borderRadius: 20,
  },
  noCamera: { flex: 1, justifyContent: 'center', gap: 16 },
  small: { color: colors.muted, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  allow: {
    alignSelf: 'center',
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  allowText: { color: '#000', fontWeight: '700', fontSize: 15 },
  hint: { color: colors.faint, fontSize: 13, textAlign: 'center' },
})
