import sharp from 'sharp'

// WoW Forever (US). The character lives in the `profile-forever-us` namespace and, unlike retail,
// has no realm in its URL: just "<first name>-<surname>".
const API_HOST = 'https://us.api.blizzard.com'
const NAMESPACE = 'profile-forever-us'

export interface WowPortrait {
  /** The full render: a transparent canvas with a small figure somewhere in it. */
  url: string
  /** A square region of that canvas showing the character's head and shoulders (source pixels). */
  crop: { x: number; y: number; size: number }
  /** Size of the full render, so a client can scale the crop. */
  width: number
  height: number
}

export interface WowCharacter {
  name: string
  surname: string
  level: number
  race: string
  className: string
  faction: string
  ruleset?: string
  guild?: string
  portrait?: WowPortrait
}

export type WowCharacterResult = { character: null } | { character: WowCharacter }

// ---- App-only token (client credentials), cached until shortly before it expires ----

let cachedToken = ''
let tokenExpiry = 0

async function getAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiry - 60_000) return cachedToken

  const { BLIZZARD_CLIENT_ID: id, BLIZZARD_CLIENT_SECRET: secret } = process.env
  if (!id || !secret) throw new Error('Blizzard credentials not configured')

  const res = await fetch('https://oauth.battle.net/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials' }),
  })
  if (!res.ok) throw new Error(`Blizzard token request failed: ${res.status}`)

  const data = await res.json()
  cachedToken = data.access_token
  tokenExpiry = Date.now() + data.expires_in * 1000
  return cachedToken
}

async function api(path: string): Promise<unknown> {
  const token = await getAccessToken()
  const url = `${API_HOST}${path}?namespace=${NAMESPACE}&locale=en_US`
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (res.status === 401) cachedToken = '' // token rejected; fetch a fresh one next time
  if (!res.ok) throw new Error(`Blizzard API error: ${res.status} for ${path}`)
  return res.json()
}

/**
 * "Vanesta Stormbreaker" (or an already-correct slug) -> "vanesta-stormbreaker". Returns '' when
 * nothing usable is left, which also keeps odd characters out of the request path.
 */
export function toCharacterSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

// ---- Portrait ----

// How much of the figure to show, as a fraction of its height (head, shoulders and chest).
const BUST_HEIGHT_RATIO = 0.4
const TOP_MARGIN = 8

/** Finds the figure inside the transparent render and returns a square head-and-shoulders crop. */
async function buildPortrait(url: string): Promise<WowPortrait | undefined> {
  const res = await fetch(url)
  if (!res.ok) return undefined
  const input = Buffer.from(await res.arrayBuffer())

  const { width = 0, height = 0 } = await sharp(input).metadata()
  if (!width || !height) return undefined

  // trim() removes the transparent border; the offsets tell us where the figure was.
  const { info } = await sharp(input).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true })
  const figureLeft = -(info.trimOffsetLeft ?? 0)
  const figureTop = -(info.trimOffsetTop ?? 0)
  const figureWidth = info.width
  const figureHeight = info.height

  const size = Math.min(
    Math.max(figureWidth, Math.round(figureHeight * BUST_HEIGHT_RATIO)) + TOP_MARGIN * 2,
    width,
    height,
  )
  const centreX = figureLeft + figureWidth / 2
  const x = Math.round(Math.min(Math.max(centreX - size / 2, 0), width - size))
  const y = Math.round(Math.min(Math.max(figureTop - TOP_MARGIN, 0), height - size))

  return { url, crop: { x, y, size }, width, height }
}

// ---- Character ----

interface NamedRef {
  name?: string
}

async function fetchCharacter(slug: string): Promise<WowCharacter> {
  const [summary, media] = await Promise.all([
    api(`/profile/wow/character/${encodeURIComponent(slug)}`) as Promise<Record<string, any>>,
    api(`/profile/wow/character/${encodeURIComponent(slug)}/character-media`) as Promise<{
      assets?: { key: string; value: string }[]
    }>,
  ])

  const renderUrl = media.assets?.find(a => a.key === 'main-raw')?.value
  let portrait: WowPortrait | undefined
  if (renderUrl) {
    try {
      portrait = await buildPortrait(renderUrl)
    } catch (err) {
      console.error('Blizzard portrait error:', err)
    }
  }

  const ref = (value: NamedRef | undefined) => value?.name || undefined

  return {
    name: summary.name,
    surname: summary.surname ?? '',
    level: summary.level,
    race: ref(summary.race) ?? '',
    className: ref(summary.character_class) ?? '',
    faction: ref(summary.faction) ?? '',
    ruleset: ref(summary.ruleset),
    guild: ref(summary.guild),
    portrait,
  }
}

// ---- Cache: the data only changes when the character logs out, so there is no point in asking often ----

const CACHE_MS = 15 * 60_000
const cache = new Map<string, { at: number; value: WowCharacter }>()
const inFlight = new Map<string, Promise<WowCharacter>>()

export async function getWowCharacter(rawSlug: string): Promise<WowCharacterResult> {
  const slug = toCharacterSlug(rawSlug)
  if (!slug) return { character: null }

  const hit = cache.get(slug)
  if (hit && Date.now() - hit.at < CACHE_MS) return { character: hit.value }

  let request = inFlight.get(slug)
  if (!request) {
    request = fetchCharacter(slug).finally(() => inFlight.delete(slug))
    inFlight.set(slug, request)
  }

  try {
    const value = await request
    cache.set(slug, { at: Date.now(), value })
    return { character: value }
  } catch (err) {
    // Blizzard is down or rate limiting us: keep showing the last good copy if there is one.
    if (hit) return { character: hit.value }
    throw err
  }
}
