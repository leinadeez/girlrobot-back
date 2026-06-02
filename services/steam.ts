export type NowGamingResult =
  | { gaming: false }
  | { gaming: true; game: SteamGame }

export interface SteamGame {
  name: string
  appId: string
  headerArt: string
}

export async function getNowGaming(): Promise<NowGamingResult> {
  const { STEAM_API_KEY: key } = process.env
  if (!key) throw new Error('Steam API key not configured')

  const { getSettings } = await import('./settings.js')
  const settings = await getSettings()
  const steamId = settings.steamId?.trim()
  if (!steamId) throw new Error('Steam ID not configured')

  const url = `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${key}&steamids=${steamId}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Steam API error: ${res.status}`)

  const data = await res.json()
  const player = data.response?.players?.[0]
  if (!player?.gameid) return { gaming: false }

  return {
    gaming: true,
    game: {
      name: player.gameextrainfo ?? 'Unknown Game',
      appId: String(player.gameid),
      headerArt: `https://cdn.cloudflare.steamstatic.com/steam/apps/${player.gameid}/header.jpg`,
    },
  }
}
