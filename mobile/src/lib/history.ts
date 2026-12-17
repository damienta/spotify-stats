// Your Spotify listening history, read on the phone and uploaded for the stats job to add,
// the same as the web app's web/src/lib/history.ts (api: POST /me/import; job:
// stats_jobs.job.import_uploads). Only the fields a listen needs leave the phone.

import { File, Paths } from 'expo-file-system'
import { gzipSync, strFromU8, strToU8, unzipSync } from 'fflate'

import { api } from './api'
import { getSession } from './session'

// The files in Spotify's "Extended streaming history" export that hold plays, the same as
// stats_ingest.export.HISTORY_FILE.
const HISTORY_FILE = /(?:^|\/)Streaming_History_(?:Audio|Video)_[^/]*\.json$/

// Everything a listen needs, and nothing else: no IP address, country or other details. These
// include every field the backend uses to tell plays apart, so the same play uploaded twice is
// still one play.
const KEEP = [
  'ts',
  'spotify_track_uri',
  'ms_played',
  'master_metadata_track_name',
  'master_metadata_album_artist_name',
  'master_metadata_album_album_name',
  'reason_start',
  'reason_end',
  'platform',
  'shuffle',
  'skipped',
  'offline',
  'offline_timestamp',
  'incognito_mode',
] as const

type Play = Partial<Record<(typeof KEEP)[number], unknown>>

export interface History {
  plays: Play[]
  /** How many history files were found. */
  files: number
  /** The first and last play, as ISO timestamps. */
  first: string | null
  last: string | null
}

export interface Picked {
  uri: string
  name: string
}

export const isHistoryFile = (name: string) => HISTORY_FILE.test(name)

/** Reads the export zip, or JSON files from it, keeping only songs (not podcasts). */
export async function readHistory(picked: Picked[]): Promise<History> {
  const texts: string[] = []
  for (const file of picked) {
    const bytes = await new File(file.uri).bytes()
    if (file.name.toLowerCase().endsWith('.zip')) {
      const found = unzipSync(bytes, { filter: (entry) => isHistoryFile(entry.name) })
      texts.push(...Object.values(found).map((data) => strFromU8(data)))
    } else if (isHistoryFile(file.name)) {
      texts.push(strFromU8(bytes))
    }
  }
  const plays: Play[] = []
  for (const text of texts) {
    const records: unknown = JSON.parse(text)
    if (!Array.isArray(records)) continue
    for (const raw of records as Record<string, unknown>[]) {
      if (!raw?.spotify_track_uri || typeof raw.ts !== 'string') continue
      plays.push(Object.fromEntries(KEEP.map((k) => [k, raw[k] ?? null])))
    }
  }
  const times = plays.map((p) => p.ts as string).sort()
  return { plays, files: texts.length, first: times[0] ?? null, last: times.at(-1) ?? null }
}

interface UploadForm {
  url: string
  fields: Record<string, string>
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Gzips the plays and posts them straight to storage. `onProgress` gets 0 to 1. */
export async function uploadHistory(plays: Play[], onProgress: (share: number) => void) {
  if (getSession().status === 'demo') {
    // The demo pretends: no account to add it to.
    for (let i = 1; i <= 10; i++) {
      await pause(120)
      onProgress(i / 10)
    }
    return
  }
  // A file to send, because React Native's FormData sends files by address, not bytes.
  const gz = new File(Paths.cache, 'history.json.gz')
  gz.create({ overwrite: true })
  await gz.write(gzipSync(strToU8(JSON.stringify(plays))))
  try {
    const form = await api<UploadForm>('/me/import', { method: 'POST' })
    const data = new FormData()
    for (const [k, v] of Object.entries(form.fields)) data.append(k, v)
    // The file must come last: storage ignores any field after it.
    data.append('file', { uri: gz.uri, name: 'history.json.gz', type: 'application/gzip' } as never)
    // XMLHttpRequest rather than fetch, because only it reports upload progress.
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', form.url)
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
      xhr.onload = () =>
        xhr.status < 300 ? resolve() : reject(new Error(`upload failed (${xhr.status})`))
      xhr.onerror = () => reject(new Error('upload failed'))
      xhr.send(data)
    })
    await api('/me/import/process', { method: 'POST' })
  } finally {
    gz.delete()
  }
}

/** How many uploads are still waiting for the stats job. */
export const importStatus = () =>
  getSession().status === 'demo'
    ? Promise.resolve({ waiting: 0 })
    : api<{ waiting: number }>('/me/import')
