export type NowLiveResult =
    | { live: false }
    | { live: true; game: string; title: string; username: string }

let cachedToken: string | null = null
let tokenExpiresAt = 0

async function getAppToken(): Promise<string> {
    if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken

    const { TWITCH_CLIENT_ID: clientId, TWITCH_CLIENT_SECRET: clientSecret } = process.env
    if (!clientId || !clientSecret) throw new Error('Twitch credentials not configured')

    const res = await fetch(
        `https://id.twitch.tv/oauth2/token?client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials`,
        { method: 'POST' }
    )
    if (!res.ok) throw new Error(`Twitch token error: ${res.status}`)

    const data = await res.json() as { access_token: string; expires_in: number }
    cachedToken = data.access_token
    tokenExpiresAt = Date.now() + (data.expires_in - 60) * 1000 // refresh 60s early
    return cachedToken
}

export async function getNowLive(): Promise<NowLiveResult> {
    const { TWITCH_CLIENT_ID: clientId } = process.env
    if (!clientId) throw new Error('Twitch credentials not configured')

    const { getSettings } = await import('./settings.js')
    const settings = await getSettings()
    const username = settings.twitchUsername?.trim()
    if (!username) return { live: false }

    const token = await getAppToken()
    const res = await fetch(`https://api.twitch.tv/helix/streams?user_login=${encodeURIComponent(username)}`, {
        headers: {
            'Client-Id': clientId,
            'Authorization': `Bearer ${token}`,
        },
    })
    if (!res.ok) throw new Error(`Twitch API error: ${res.status}`)

    const data = await res.json() as { data: { game_name: string; title: string }[] }
    const stream = data.data[0]
    if (!stream) return { live: false }

    return {
        live: true,
        game: stream.game_name || 'something',
        title: stream.title,
        username,
    }
}
