// Shapes of what the API returns (see api/src/stats_api/app.py and jobs/src/stats_jobs).

export interface Me {
  user_id: string
  display_name: string
  share_with_friends: boolean
}

export interface Track {
  id: string | null
  name: string | null
  artists: string[]
  album: string | null
  image: string | null
  duration_ms: number | null
  url: string | null
}

export interface NowPlaying {
  is_playing: boolean
  progress_ms: number | null
  track: Track | null
}

export interface Recent {
  items: { played_at: string; track: Track }[]
}

export interface Totals {
  streams: number
  hours: number
  artists: number
  tracks: number
  first_played: string
  last_played: string
}

export interface TopRow {
  track_id?: string | null
  name: string
  artist_name: string | null
  streams: number
  hours: number
  // From Spotify's catalogue; missing until the stats job has looked the row up.
  image?: string | null
  url?: string | null
  /** On artist and album pages: whether the song has its own page. */
  page?: boolean
}

export interface Period {
  start: string
  minutes: number
}

export interface ClockCell {
  weekday: number
  hour: number
  minutes: number
}

export interface Streak {
  days: number
  start: string | null
  end: string | null
}

export interface Streaks {
  current: Streak
  longest: Streak
}

export interface Skips {
  skip_rate: number | null
  most_skipped_artists: { name: string; plays: number; skip_rate: number }[]
}

export interface Discovery {
  track_id?: string | null
  artist_name: string
  first_played: string
  streams: number
  minutes: number
  image?: string | null
  url?: string | null
}

export interface Repeat {
  track_id?: string | null
  track_name: string
  artist_name: string
  day: string
  streams: number
  image?: string | null
  url?: string | null
}

export interface Gig {
  name: string
  date: string
  time: string | null
  venue: string | null
  city: string | null
  url: string
  image: string | null
  /** Ticketmaster's: onsale, offsale (sold out, or not on sale yet), rescheduled, postponed. */
  status?: string | null
  /** When general sale opens (UTC). */
  sale_start?: string | null
  presales?: { name: string | null; start: string | null; end: string | null }[]
}

/** One of your top artists' pages (jobs/src/stats_jobs/artists.py). */
export interface ArtistPage {
  track_id?: string | null
  name: string
  minutes: number
  streams: number
  tracks: number
  /** Share of everything you've played, 0 to 1. */
  share: number
  first_played: string
  first_track: string
  last_played: string
  /** Your rank in each range, null outside its top 100. */
  ranks: Record<RankWindow, number | null>
  minutes_by_month: Period[]
  top_tracks: TopRow[]
  /** Their albums you play most; `page` says whether it has its own album page. */
  top_albums?: AlbumRow[]
  image?: string | null
  url?: string | null
}

export interface AlbumRow {
  track_id?: string | null
  name: string
  streams: number
  hours: number
  page: boolean
  image?: string | null
  url?: string | null
}

export interface TracklistRow {
  number: number
  disc: number
  name: string
  hours: number
  streams: number
  url?: string | null
  /** Your hours on it in the shorter ranges; all time is `hours`. */
  hours_by_range?: Partial<Record<RankWindow, number>>
  /** Whether the song has its own page. */
  page?: boolean
}

export type RankWindow = '4_weeks' | '6_months' | '12_months' | 'all_time'

/** One of your top albums: the songs on it you play, since when, and when. */
export interface AlbumPage {
  track_id?: string | null
  name: string
  artist_name: string
  minutes: number
  streams: number
  share: number
  first_played: string
  first_track: string
  last_played: string
  ranks: Record<RankWindow, number | null>
  minutes_by_month: Period[]
  /** Your most-played songs on it. */
  top_tracks: TopRow[]
  /** Everything you've played by the album's artist, in minutes. */
  artist_minutes?: number
  /** The album's songs in order, with your plays (0 for unplayed). Missing until Spotify
   *  has been asked for it, usually by the next hourly run. */
  tracklist?: TracklistRow[]
  image?: string | null
  url?: string | null
}

/** One of your top songs: how much, since when, and your records with it. */
export interface TrackPage {
  track_id?: string | null
  name: string
  artist_name: string
  album_name: string | null
  minutes: number
  streams: number
  artist_minutes: number
  /** Its place among the artist's songs you play: 1 is your favourite. */
  artist_rank: number
  first_played: string
  last_played: string
  ranks: Record<RankWindow, number | null>
  minutes_by_month: Period[]
  most_in_a_day: number
  most_in_a_day_on: string | null
  longest_streak: number
  /** Plays stopped before 30 seconds, out of every play: 0 to 1. */
  skip_rate: number
  image?: string | null
  url?: string | null
}

/** One of your top artists with UK dates announced, from Ticketmaster. */
export interface Touring {
  artist: string
  rank: number
  image?: string | null
  url?: string | null
  events: Gig[]
}

// Friends (api/src/stats_api/app.py, /friends routes).

export interface Friend {
  user_id: string
  display_name: string
  since: string
  sharing: boolean
  minutes_this_week: number | null
}

export interface LeaderRow {
  rank: number
  user_id: string
  display_name: string
  minutes: number
  is_you: boolean
}

/** Whose friend code it is (POST /friends/code/preview). */
export interface CodePreview {
  user_id: string
  display_name: string
  is_you: boolean
  already_friends: boolean
  /** You've already asked them. */
  requested: boolean
  /** They've asked you: sending makes you friends straight away. */
  requested_you: boolean
}

export interface FriendRequest {
  user_id: string
  display_name: string
  sent: string
}

export interface Requests {
  incoming: FriendRequest[]
  outgoing: FriendRequest[]
}

/** A top-list row as a friend sees it: what it is, never how much it was played. */
export interface PublicRow {
  name: string
  artist_name: string | null
  image: string | null
  url: string | null
}

export interface FriendSummary {
  user_id: string
  display_name: string
  ready: boolean
  top_artists: PublicRow[]
  top_tracks: PublicRow[]
  minutes_this_week: number
  streak_days: number
}

export interface Compare {
  user_id: string
  display_name: string
  taste_match: number | null
  both_love: (PublicRow & { your_rank: number; their_rank: number })[]
  new_to_you: PublicRow[]
}

// Battles (api/src/stats_api/app.py, /battles routes).

export type Side = 'a' | 'b'
export type BattleLength = 5 | 10 | 15

export interface Opponent {
  /** null for the bot. */
  user_id: string | null
  display_name: string
  is_bot: boolean
}

/** Most points wins; against the bot, reaching `target` does. */
export type Outcome = 'your_turn' | 'waiting' | 'won' | 'lost' | 'drawn'

/** A battle, as listed. `winner` and `score` are whose listening won, not who guessed best. */
export interface BattleResult {
  id: string
  opponent: Opponent
  /** Which side you are. */
  you: Side
  /** null: a draw. */
  winner: Side | null
  score: Record<Side, number>
  /** How many rounds. */
  length: number
  /** All the points there are: one a round, and two for the double. */
  points: number
  /** Points won by guessing right; null until played. */
  you_guessed: number | null
  they_guessed: number | null
  /** Against the bot: how many points win. */
  target: number | null
  outcome: Outcome
}

/** A bit of music, to find a picture for. */
export interface BattleExample {
  kind: 'artist' | 'track' | 'album'
  name: string
  track_id: string | null
}

export interface BattleScore {
  shown: string
  detail: string
  /** Shown while guessing: some music, and what it is. Never the answer. */
  hint: string
  examples: BattleExample[]
}

export interface BattleRound {
  id: string
  title: string
  question: string
  a: BattleScore
  b: BattleScore
  winner: Side
  roast: string
  /** Battles from before twists have none of these. */
  points?: number
  /** 'mystery' hides the artist; 'blind' shows both numbers and asks which is yours. */
  special?: 'mystery' | 'blind' | null
  /** Blind: side b's number comes first. */
  flip?: boolean
}

export interface Battle extends BattleResult {
  from: string
  to: string
  rounds: BattleRound[]
  taste_match: number | null
  awards: Record<Side, { title: string; because: string }>
  verdict: string
}

export interface Battles {
  battles: BattleResult[]
  records: (Opponent & { won: number; lost: number; drawn: number })[]
}
