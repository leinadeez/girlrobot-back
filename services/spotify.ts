export type NowPlayingResult =
  | { playing: false }
  | { playing: true; track: SpotifyTrack }

export interface SpotifyTrack {
  name: string
  artist: string
  album: string
  albumArt: string
  url: string
  progress: number  // ms
  duration: number  // ms
}

// In-memory token cache
let cachedToken = ''
let tokenExpiry = 0

async function getAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiry - 60_000) return cachedToken

  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = process.env
  if (!id || !secret || !refresh) throw new Error('Spotify credentials not configured')

  const creds = Buffer.from(`${id}:${secret}`).toString('base64')
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${creds}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }),
  })

  if (!res.ok) throw new Error(`Spotify token refresh failed: ${res.status}`)
  const data = await res.json()
  cachedToken = data.access_token
  tokenExpiry = Date.now() + data.expires_in * 1000
  return cachedToken
}

export async function getNowPlaying(): Promise<NowPlayingResult> {
  const token = await getAccessToken()
  const res = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (res.status === 204 || res.status === 404) return { playing: false }
  if (!res.ok) throw new Error(`Spotify API error: ${res.status}`)

  const data = await res.json()
  if (!data.is_playing || data.currently_playing_type !== 'track') return { playing: false }

  const item = data.item
  return {
    playing: true,
    track: {
      name: item.name,
      artist: item.artists.map((a: { name: string }) => a.name).join(', '),
      album: item.album.name,
      albumArt: item.album.images[0]?.url ?? '',
      url: item.external_urls.spotify ?? '',
      progress: data.progress_ms,
      duration: item.duration_ms,
    },
  }
}
