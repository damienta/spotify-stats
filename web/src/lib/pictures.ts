// Pictures for rows shown before the hourly job has looked them up (api: POST /me/pictures).
// Rows ask only once they're on screen; asks are batched, ten to a request and one request
// at a time, so a long list can't flood Spotify. Each answer is kept for the session.

import { type QueryClient, useQuery } from '@tanstack/react-query'

import { api } from './api'
import { isDemo } from './demo'

export type PictureKind = 'artist' | 'track' | 'album'

/** What the API needs to find a row's picture: the row's most-played track, and its name. */
export interface Find {
  kind: PictureKind
  trackId?: string | null
  name: string
}

interface Picture {
  image: string
  url?: string | null
}

interface Waiting {
  find: Find
  resolve: (picture: Picture | null) => void
}

const BATCH = 10
const queue: Waiting[] = []
let busy = false

async function drain() {
  if (busy) return
  busy = true
  try {
    while (queue.length) {
      const batch = queue.splice(0, BATCH)
      try {
        const { pictures } = await api<{ pictures: (Picture | null)[] }>('/me/pictures', {
          method: 'POST',
          body: {
            items: batch.map(({ find }) => ({
              kind: find.kind,
              track_id: find.trackId,
              name: find.name,
            })),
          },
        })
        batch.forEach((w, i) => w.resolve(pictures[i] ?? null))
      } catch {
        batch.forEach((w) => w.resolve(null))
      }
    }
  } finally {
    busy = false
  }
}

function load(find: Find): Promise<Picture | null> {
  return new Promise((resolve) => {
    queue.push({ find, resolve })
    // Wait a moment so rows appearing together share a request.
    setTimeout(drain, 50)
  })
}

const pictureQuery = (find: Find) => ({
  queryKey: ['picture', find.kind, find.trackId, find.name],
  queryFn: () => load(find),
  staleTime: Infinity,
  gcTime: Infinity,
  retry: false,
})

/** Look a picture up and download it, so it's there the moment it's needed. Never fails. */
export async function preloadPicture(client: QueryClient, find: Find | undefined) {
  if (!find?.trackId || isDemo()) return
  try {
    const picture = await client.fetchQuery(pictureQuery(find))
    if (!picture) return
    const image = new Image()
    image.src = picture.image
    await image.decode()
  } catch {
    // It shows initials instead.
  }
}

/** The picture for a row that has none, once `visible`; nothing when it has one already. */
export function usePicture(find: Find | undefined, have: string | null | undefined, visible: boolean) {
  const wanted = !have && !!find?.trackId && !isDemo()
  return useQuery({ ...pictureQuery(find ?? { kind: 'track', name: '' }), enabled: wanted && visible })
}
/** A row's `find`, from the fields the stat documents carry. */
export const findFor = (
  kind: PictureKind,
  row: { track_id?: string | null },
  name: string | null | undefined,
): Find | undefined => (row.track_id ? { kind, trackId: row.track_id, name: name ?? '' } : undefined)
