// Your Spotify listening history, read in the browser and uploaded for the stats job to add
// (api: POST /me/import; job: stats_jobs.job.import_uploads).

import { gzipSync, strToU8, unzipSync } from 'fflate'

import { api } from './api'
import { isDemo } from './demo'

// The files in Spotify's "Extended streaming history" export that hold plays, the same as
// stats_ingest.export.HISTORY_FILE.
const HISTORY_FILE = /(?:^|\/)Streaming_History_(?:Audio|Video)_[^/]*\.json$/

// Everything a listen needs, and nothing else: no IP address, country or other details leave
// your computer. These include every field the backend uses to tell plays apart, so the same
// play uploaded twice is still one play.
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

export const isHistoryFile = (name: string) => HISTORY_FILE.test(name)

/** Reads the export zip, or the JSON files from it, keeping only songs (not podcasts). */
export async function readHistory(files: File[]): Promise<History> {
  const texts: string[] = []
  const decoder = new TextDecoder()
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (file.name.toLowerCase().endsWith('.zip')) {
      const found = unzipSync(bytes, { filter: (entry) => isHistoryFile(entry.name) })
      texts.push(...Object.values(found).map((data) => decoder.decode(data)))
    } else if (isHistoryFile(file.name)) {
      texts.push(decoder.decode(bytes))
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

/** Gzips the plays and posts them straight to storage. `onProgress` gets 0 to 1. */
export async function uploadHistory(plays: Play[], onProgress: (share: number) => void) {
  const body = gzipSync(strToU8(JSON.stringify(plays)))
  if (isDemo()) {
    // The demo pretends: no account to add it to.
    for (let i = 1; i <= 10; i++) {
      await new Promise((r) => setTimeout(r, 120))
      onProgress(i / 10)
    }
    return
  }
  const form = await api<UploadForm>('/me/import', { method: 'POST' })
  const data = new FormData()
  for (const [k, v] of Object.entries(form.fields)) data.append(k, v)
  data.append('file', new Blob([body as Uint8Array<ArrayBuffer>], { type: 'application/gzip' }))
  // XMLHttpRequest rather than fetch, because only it reports upload progress.
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', form.url)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`upload failed (${xhr.status})`)))
    xhr.onerror = () => reject(new Error('upload failed'))
    xhr.send(data)
  })
  await api('/me/import/process', { method: 'POST' })
}

/** How many uploads are still waiting for the stats job. */
export const importStatus = () =>
  isDemo() ? Promise.resolve({ waiting: 0 }) : api<{ waiting: number }>('/me/import')
