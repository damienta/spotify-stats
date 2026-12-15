// Friend codes as QR codes: showing yours, and scanning a friend's with the camera.
// The QR holds the code itself with a prefix (stats-friend:ABCD-2345), never a link, so a
// random QR code can't be mistaken for one and scanning never opens a web page.

import { X } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'

const PREFIX = 'stats-friend:'

/** The friend code in a scanned QR code, or null if it's some other QR code. */
export function codeFromQr(text: string): string | null {
  return text.startsWith(PREFIX) ? text.slice(PREFIX.length).trim() : null
}

/** Your code as a QR code: black on white, with a quiet border, so any camera reads it. */
export function QrCode({ code, size = 200 }: { code: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    QRCode.toDataURL(`${PREFIX}${code}`, { width: size * 2, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => live && setSrc(url))
      .catch(() => live && setSrc(null))
    return () => {
      live = false
    }
  }, [code, size])
  return (
    <div
      className="rounded-2xl bg-white p-2"
      style={{ width: size + 16, height: size + 16 }}
    >
      {src && <img src={src} width={size} height={size} alt={`QR code for friend code ${code}`} />}
    </div>
  )
}

/**
 * The camera, looking for a friend code. jsQR reads each frame (it works in every browser,
 * unlike BarcodeDetector) and is only downloaded when you open the scanner.
 */
export function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [other, setOther] = useState(false)

  useEffect(() => {
    let stream: MediaStream | null = null
    let frame = 0
    let stopped = false
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setProblem('This browser can’t use the camera. Type the code instead.')
        return
      }
      try {
        const [{ default: jsQR }, media] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
        ])
        stream = media
        if (stopped || !video.current) return
        video.current.srcObject = stream
        await video.current.play()
        const look = () => {
          const v = video.current
          if (stopped || !v || !context) return
          if (v.videoWidth) {
            canvas.width = v.videoWidth
            canvas.height = v.videoHeight
            context.drawImage(v, 0, 0)
            const image = context.getImageData(0, 0, canvas.width, canvas.height)
            const found = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })
            const code = found && codeFromQr(found.data)
            if (code) {
              onCode(code)
              return
            }
            if (found) setOther(true)
          }
          frame = requestAnimationFrame(look)
        }
        look()
      } catch {
        setProblem('No camera, or camera access was blocked. Type the code instead.')
      }
    }
    start()
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [onCode])

  return (
    <div className="space-y-3">
      {problem ? (
        <p className="text-sm text-muted">{problem}</p>
      ) : (
        <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-2xl bg-black">
          <video ref={video} muted playsInline className="size-full object-cover" />
          {/* A square to aim at. */}
          <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-accent/80" />
        </div>
      )}
      {!problem && (
        <p className="text-center text-xs text-faint" aria-live="polite">
          {other ? 'That QR code isn’t a friend code.' : 'Point the camera at their friend code.'}
        </p>
      )}
      <div className="flex justify-center">
        <Button variant="glass" onClick={onClose}>
          <X className="size-4" />
          Close camera
        </Button>
      </div>
    </div>
  )
}
